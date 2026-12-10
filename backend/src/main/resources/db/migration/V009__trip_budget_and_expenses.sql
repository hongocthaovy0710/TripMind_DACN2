SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE expense_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE expense_categories IS 'Danh mục chi gồm lưu trú, ăn uống, di chuyển, tham quan, mua sắm và chi khác.';

CREATE TABLE trip_expenses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    category_id bigint NOT NULL,
    description varchar(180) NOT NULL,
    amount numeric(19,4) NOT NULL,
    spent_on date NOT NULL,
    notes varchar(500),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES expense_categories (id) ON DELETE RESTRICT,
    CONSTRAINT trip_expenses_amount_valid CHECK (amount > 0),
    CONSTRAINT trip_expenses_finite_amounts CHECK (amount <> 'NaN'::numeric)
);
COMMENT ON TABLE trip_expenses IS 'Chi phí thực tế nhập theo tiền tệ thống nhất của chuyến đi.';
CREATE INDEX trip_expenses_trip_date_idx ON trip_expenses (trip_id, spent_on DESC, id);
CREATE INDEX trip_expenses_category_idx ON trip_expenses (category_id);

INSERT INTO expense_categories (code, name)
VALUES ('LODGING', 'Lưu trú'), ('FOOD', 'Ăn uống'), ('TRANSPORT', 'Di chuyển'),
       ('ATTRACTION', 'Tham quan'), ('SHOPPING', 'Mua sắm'), ('OTHER', 'Khác');

GRANT SELECT ON expense_categories TO tripmind_user_api, tripmind_admin_api;
