SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE countries (
    code varchar(2) PRIMARY KEY,
    name varchar(120) NOT NULL,
    CONSTRAINT countries_code_valid CHECK (code ~ '^[A-Z]{2}$')
);
COMMENT ON TABLE countries IS 'Quốc gia dùng mã ISO 3166-1 alpha-2.';

CREATE TABLE regions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    country_code varchar(2) NOT NULL,
    parent_region_id bigint,
    kind varchar(20) NOT NULL,
    code varchar(40) NOT NULL,
    name varchar(150) NOT NULL,
    time_zone varchar(64) NOT NULL,
    map_key varchar(100),
    is_active boolean NOT NULL DEFAULT true,
    UNIQUE (country_code, code),
    UNIQUE (id, country_code),
    UNIQUE (country_code, map_key),
    FOREIGN KEY (country_code) REFERENCES countries (code) ON DELETE RESTRICT,
    FOREIGN KEY (parent_region_id, country_code) REFERENCES regions (id, country_code) ON DELETE RESTRICT,
    CONSTRAINT regions_parent_valid CHECK (parent_region_id IS NULL OR parent_region_id <> id),
    CONSTRAINT regions_kind_valid CHECK (kind IN ('PROVINCE', 'DISTRICT', 'LOCALITY', 'OTHER'))
);
COMMENT ON TABLE regions IS 'Khu vực hành chính, hỗ trợ cây nhiều cấp trong một quốc gia.';
CREATE INDEX regions_parent_idx ON regions (parent_region_id, country_code);

CREATE TABLE place_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind varchar(14) NOT NULL,
    code varchar(40) NOT NULL,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    UNIQUE (kind, code),
    UNIQUE (id, kind),
    CONSTRAINT place_categories_kind_valid CHECK (kind IN ('ATTRACTION', 'HOTEL', 'RESTAURANT'))
);
COMMENT ON TABLE place_categories IS 'Danh mục địa điểm theo loại và phân nhóm chính.';

CREATE TABLE places (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    region_id bigint NOT NULL,
    category_id bigint NOT NULL,
    kind varchar(14) NOT NULL,
    slug varchar(160) NOT NULL UNIQUE,
    name varchar(180) NOT NULL,
    description text,
    address text,
    latitude numeric(9,6),
    longitude numeric(9,6),
    time_zone varchar(64),
    price_from numeric(19,4),
    price_to numeric(19,4),
    currency_code varchar(3),
    price_unit varchar(14),
    visit_minutes smallint,
    hotel_stars smallint,
    popularity_score integer NOT NULL DEFAULT 0,
    status varchar(12) NOT NULL DEFAULT 'DRAFT',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (region_id) REFERENCES regions (id) ON DELETE RESTRICT,
    FOREIGN KEY (category_id, kind) REFERENCES place_categories (id, kind) ON DELETE RESTRICT,
    CONSTRAINT places_kind_valid CHECK (kind IN ('ATTRACTION', 'HOTEL', 'RESTAURANT')),
    CONSTRAINT places_coordinates_valid CHECK ((latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)),
    CONSTRAINT places_price_valid CHECK ((price_from IS NULL AND price_to IS NULL AND currency_code IS NULL AND price_unit IS NULL) OR (price_from IS NOT NULL AND price_from >= 0 AND (price_to IS NULL OR price_to >= price_from) AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$' AND price_unit IS NOT NULL AND price_unit IN ('PER_PERSON', 'PER_NIGHT', 'PER_MEAL', 'PER_ENTRY'))),
    CONSTRAINT places_visit_minutes_valid CHECK (visit_minutes > 0),
    CONSTRAINT places_hotel_stars_valid CHECK (hotel_stars IS NULL OR (kind = 'HOTEL' AND hotel_stars BETWEEN 1 AND 5)),
    CONSTRAINT places_popularity_valid CHECK (popularity_score >= 0),
    CONSTRAINT places_status_valid CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT places_finite_amounts CHECK (price_from <> 'NaN'::numeric AND price_to <> 'NaN'::numeric)
);
COMMENT ON TABLE places IS 'Danh mục chung cho điểm tham quan, khách sạn và nhà hàng.';
CREATE INDEX places_region_kind_status_idx ON places (region_id, kind, status);
CREATE INDEX places_category_kind_idx ON places (category_id, kind);
CREATE INDEX places_public_rank_idx ON places (popularity_score DESC, id) WHERE status = 'PUBLISHED';

CREATE TABLE place_images (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    place_id uuid NOT NULL,
    url text NOT NULL,
    alt_text varchar(180),
    position smallint NOT NULL,
    UNIQUE (place_id, position),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    CONSTRAINT place_images_position_valid CHECK (position > 0)
);
COMMENT ON TABLE place_images IS 'Ảnh địa điểm theo thứ tự hiển thị.';

CREATE TABLE place_opening_hours (
    place_id uuid NOT NULL,
    weekday smallint NOT NULL,
    opens_at time NOT NULL,
    closes_at time NOT NULL,
    closes_next_day boolean NOT NULL DEFAULT false,
    PRIMARY KEY (place_id, weekday, opens_at),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    CONSTRAINT place_opening_hours_weekday_valid CHECK (weekday BETWEEN 1 AND 7),
    CONSTRAINT place_opening_hours_interval_valid CHECK (opens_at < TIME '24:00' AND closes_at < TIME '24:00' AND ((NOT closes_next_day AND closes_at > opens_at) OR (closes_next_day AND closes_at <= opens_at)))
);
COMMENT ON TABLE place_opening_hours IS 'Các khoảng giờ mở cửa thường kỳ trong tuần.';

GRANT SELECT ON countries, regions, place_categories, places, place_images, place_opening_hours
    TO tripmind_user_api, tripmind_admin_api;
