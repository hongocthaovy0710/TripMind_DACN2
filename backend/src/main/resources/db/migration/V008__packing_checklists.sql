SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE packing_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE packing_categories IS 'Danh mục đồ dùng dùng chung cho mẫu và chuyến đi.';

CREATE TABLE packing_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title varchar(180) NOT NULL,
    description text,
    status varchar(12) NOT NULL DEFAULT 'DRAFT',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT packing_templates_status_valid CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
);
COMMENT ON TABLE packing_templates IS 'Checklist mẫu do Admin biên tập.';
CREATE INDEX packing_templates_status_idx ON packing_templates (status, id);

CREATE TABLE packing_template_items (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    template_id uuid NOT NULL,
    category_id bigint NOT NULL,
    name varchar(140) NOT NULL,
    quantity smallint NOT NULL DEFAULT 1,
    notes varchar(500),
    UNIQUE (template_id, category_id, name),
    FOREIGN KEY (template_id) REFERENCES packing_templates (id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES packing_categories (id) ON DELETE RESTRICT,
    CONSTRAINT packing_template_items_quantity_valid CHECK (quantity > 0)
);
COMMENT ON TABLE packing_template_items IS 'Đồ dùng và số lượng gợi ý trong checklist mẫu.';
CREATE INDEX packing_template_items_category_idx ON packing_template_items (category_id);

CREATE TABLE trip_packing_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    category_id bigint NOT NULL,
    source_template_item_id bigint,
    source varchar(10) NOT NULL DEFAULT 'MANUAL',
    name varchar(140) NOT NULL,
    quantity smallint NOT NULL DEFAULT 1,
    is_packed boolean NOT NULL DEFAULT false,
    notes varchar(500),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (trip_id, category_id, name),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES packing_categories (id) ON DELETE RESTRICT,
    FOREIGN KEY (source_template_item_id) REFERENCES packing_template_items (id) ON DELETE SET NULL,
    CONSTRAINT trip_packing_items_source_valid CHECK (source IN ('MANUAL', 'TEMPLATE', 'AI') AND (source_template_item_id IS NULL OR source = 'TEMPLATE')),
    CONSTRAINT trip_packing_items_quantity_valid CHECK (quantity > 0)
);
COMMENT ON TABLE trip_packing_items IS 'Checklist riêng của chuyến đi, cho phép nhập tay, sao chép mẫu hoặc nhận AI gợi ý.';
CREATE INDEX trip_packing_items_category_idx ON trip_packing_items (category_id);
CREATE INDEX trip_packing_items_template_idx ON trip_packing_items (source_template_item_id);

INSERT INTO packing_categories (code, name)
VALUES ('DOCUMENTS', 'Giấy tờ'), ('CLOTHING', 'Quần áo'), ('TOILETRIES', 'Vệ sinh cá nhân'),
       ('ELECTRONICS', 'Thiết bị điện tử'), ('HEALTH', 'Sức khỏe'), ('OTHER', 'Khác');

GRANT SELECT ON packing_categories, packing_templates, packing_template_items
    TO tripmind_user_api, tripmind_admin_api;
