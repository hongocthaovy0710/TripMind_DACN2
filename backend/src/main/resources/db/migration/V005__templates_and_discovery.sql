SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE place_seasons (
    place_id uuid NOT NULL,
    month smallint NOT NULL,
    note varchar(300),
    PRIMARY KEY (place_id, month),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    CONSTRAINT place_seasons_month_valid CHECK (month BETWEEN 1 AND 12)
);
COMMENT ON TABLE place_seasons IS 'Tháng được đề xuất ghé một địa điểm.';
CREATE INDEX place_seasons_month_idx ON place_seasons (month, place_id);

CREATE TABLE place_interests (
    place_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (place_id, interest_id),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE place_interests IS 'Gắn sở thích cho địa điểm để cá nhân hóa gợi ý.';
CREATE INDEX place_interests_interest_idx ON place_interests (interest_id, place_id);

CREATE TABLE itinerary_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    primary_region_id bigint NOT NULL,
    slug varchar(160) NOT NULL UNIQUE,
    title varchar(180) NOT NULL,
    description text,
    cover_url text,
    status varchar(12) NOT NULL DEFAULT 'DRAFT',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at timestamptz,
    FOREIGN KEY (primary_region_id) REFERENCES regions (id) ON DELETE RESTRICT,
    CONSTRAINT itinerary_templates_status_valid CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT itinerary_templates_publish_time CHECK (status <> 'PUBLISHED' OR published_at IS NOT NULL)
);
COMMENT ON TABLE itinerary_templates IS 'Lịch trình mẫu công khai do Admin biên tập.';
CREATE INDEX itinerary_templates_region_status_idx ON itinerary_templates (primary_region_id, status);
CREATE INDEX itinerary_templates_public_date_idx ON itinerary_templates (published_at DESC, id) WHERE status = 'PUBLISHED';

CREATE TABLE template_days (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id uuid NOT NULL,
    region_id bigint NOT NULL,
    day_number smallint NOT NULL,
    time_zone varchar(64) NOT NULL,
    title varchar(180),
    UNIQUE (template_id, day_number),
    FOREIGN KEY (template_id) REFERENCES itinerary_templates (id) ON DELETE CASCADE,
    FOREIGN KEY (region_id) REFERENCES regions (id) ON DELETE RESTRICT,
    CONSTRAINT template_days_number_valid CHECK (day_number BETWEEN 1 AND 90)
);
COMMENT ON TABLE template_days IS 'Ngày tương đối của mẫu có khu vực và timezone riêng.';
CREATE INDEX template_days_region_idx ON template_days (region_id);

CREATE TABLE template_activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    template_day_id uuid NOT NULL,
    place_id uuid,
    title varchar(180) NOT NULL,
    position smallint NOT NULL,
    starts_at time,
    ends_at time,
    travel_minutes smallint,
    transport_mode varchar(16),
    estimated_cost numeric(19,4),
    currency_code varchar(3),
    notes text,
    UNIQUE (template_day_id, position) DEFERRABLE INITIALLY IMMEDIATE,
    FOREIGN KEY (template_day_id) REFERENCES template_days (id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT,
    CONSTRAINT template_activities_position_valid CHECK (position > 0),
    CONSTRAINT template_activities_time_valid CHECK ((starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND ends_at < TIME '24:00')),
    CONSTRAINT template_activities_travel_valid CHECK (travel_minutes >= 0),
    CONSTRAINT template_activities_transport_valid CHECK (transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')),
    CONSTRAINT template_activities_cost_valid CHECK ((estimated_cost IS NULL AND currency_code IS NULL) OR (estimated_cost IS NOT NULL AND estimated_cost >= 0 AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$')),
    CONSTRAINT template_activities_finite_amounts CHECK (estimated_cost <> 'NaN'::numeric)
);
COMMENT ON TABLE template_activities IS 'Hoạt động được sao chép từ ngày mẫu sang lịch cá nhân.';
CREATE INDEX template_activities_place_idx ON template_activities (place_id);

CREATE TABLE home_features (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    place_id uuid,
    template_id uuid,
    slot varchar(24) NOT NULL,
    title_override varchar(180),
    position smallint NOT NULL,
    starts_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ends_at timestamptz,
    is_active boolean NOT NULL DEFAULT true,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT,
    FOREIGN KEY (template_id) REFERENCES itinerary_templates (id) ON DELETE RESTRICT,
    CONSTRAINT home_features_target_valid CHECK (num_nonnulls(place_id, template_id) = 1),
    CONSTRAINT home_features_slot_valid CHECK (slot IN ('HERO', 'FEATURED_PLACE', 'FEATURED_TEMPLATE') AND (slot <> 'FEATURED_PLACE' OR place_id IS NOT NULL) AND (slot <> 'FEATURED_TEMPLATE' OR template_id IS NOT NULL)),
    CONSTRAINT home_features_window_valid CHECK (position > 0 AND (ends_at IS NULL OR ends_at > starts_at))
);
COMMENT ON TABLE home_features IS 'Nội dung nổi bật của trang chủ trỏ đến đúng một địa điểm hoặc mẫu.';
CREATE INDEX home_features_slot_idx ON home_features (slot, position, id) WHERE is_active;
CREATE INDEX home_features_place_idx ON home_features (place_id);
CREATE INDEX home_features_template_idx ON home_features (template_id);

ALTER TABLE trips
    DROP CONSTRAINT trips_template_module_pending,
    ADD CONSTRAINT trips_source_template_id_fkey
        FOREIGN KEY (source_template_id) REFERENCES itinerary_templates (id) ON DELETE SET NULL;

GRANT SELECT ON place_seasons, place_interests, itinerary_templates, template_days, template_activities, home_features
    TO tripmind_user_api, tripmind_admin_api;

GRANT INSERT, UPDATE ON regions, place_categories, places, place_images, place_seasons, place_interests,
    itinerary_templates, template_days, template_activities, home_features TO tripmind_admin_api;
GRANT DELETE ON place_images, place_seasons, place_interests, template_days, template_activities, home_features
    TO tripmind_admin_api;
GRANT USAGE, SELECT ON SEQUENCE regions_id_seq, place_categories_id_seq, place_images_id_seq
    TO tripmind_admin_api;
