SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE trips (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL,
    source_template_id uuid,
    title varchar(180) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    party_size smallint NOT NULL DEFAULT 1,
    travel_style varchar(16),
    transport_mode varchar(16),
    status varchar(12) NOT NULL DEFAULT 'DRAFT',
    currency_code varchar(3) NOT NULL DEFAULT 'VND',
    budget_amount numeric(19,4),
    version bigint NOT NULL DEFAULT 0,
    completed_at timestamptz,
    archived_at timestamptz,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT trips_template_module_pending CHECK (source_template_id IS NULL),
    CONSTRAINT trips_dates_valid CHECK (
        CASE WHEN isfinite(start_date) AND isfinite(end_date)
             THEN end_date - start_date BETWEEN 0 AND 89 ELSE false END
    ),
    CONSTRAINT trips_party_size_valid CHECK (party_size BETWEEN 1 AND 100),
    CONSTRAINT trips_style_valid CHECK (travel_style IN ('RELAXED', 'BALANCED', 'PACKED')),
    CONSTRAINT trips_transport_valid CHECK (transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')),
    CONSTRAINT trips_status_valid CHECK (status IN ('DRAFT', 'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT trips_completion_valid CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL)),
    CONSTRAINT trips_budget_valid CHECK (budget_amount >= 0),
    CONSTRAINT trips_currency_valid CHECK (currency_code ~ '^[A-Z]{3}$'),
    CONSTRAINT trips_version_valid CHECK (version >= 0),
    CONSTRAINT trips_finite_amounts CHECK (budget_amount <> 'NaN'::numeric)
);
COMMENT ON TABLE trips IS 'Chuyến đi riêng tư và dữ liệu chung của lịch trình.';
CREATE INDEX trips_owner_list_idx ON trips (owner_id, updated_at DESC, id);
CREATE INDEX trips_source_template_idx ON trips (source_template_id);

CREATE TABLE trip_destinations (
    trip_id uuid NOT NULL,
    region_id bigint NOT NULL,
    position smallint NOT NULL,
    PRIMARY KEY (trip_id, region_id),
    UNIQUE (trip_id, position) DEFERRABLE INITIALLY IMMEDIATE,
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (region_id) REFERENCES regions (id) ON DELETE RESTRICT,
    CONSTRAINT trip_destinations_position_valid CHECK (position > 0)
);
COMMENT ON TABLE trip_destinations IS 'Danh sách khu vực được chọn theo thứ tự hành trình.';
CREATE INDEX trip_destinations_region_idx ON trip_destinations (region_id);

CREATE TABLE trip_interests (
    trip_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (trip_id, interest_id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE trip_interests IS 'Sở thích của một chuyến đi, độc lập với sở thích hồ sơ.';
CREATE INDEX trip_interests_interest_idx ON trip_interests (interest_id);

CREATE TABLE trip_days (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    region_id bigint NOT NULL,
    travel_date date NOT NULL,
    time_zone varchar(64) NOT NULL,
    title varchar(180),
    UNIQUE (trip_id, travel_date),
    UNIQUE (trip_id, id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (trip_id, region_id) REFERENCES trip_destinations (trip_id, region_id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
COMMENT ON TABLE trip_days IS 'Ngày trong chuyến đi, neo giờ theo timezone IANA của ngày.';
CREATE INDEX trip_days_destination_idx ON trip_days (trip_id, region_id);

CREATE TABLE itinerary_activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    trip_day_id uuid NOT NULL,
    place_id uuid,
    ai_request_id uuid,
    source varchar(10) NOT NULL DEFAULT 'MANUAL',
    title varchar(180) NOT NULL,
    position smallint NOT NULL,
    starts_at time,
    ends_at time,
    travel_minutes smallint,
    transport_mode varchar(16),
    estimated_cost numeric(19,4),
    currency_code varchar(3),
    notes text,
    status varchar(10) NOT NULL DEFAULT 'PLANNED',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (trip_day_id, position) DEFERRABLE INITIALLY IMMEDIATE,
    FOREIGN KEY (trip_id, trip_day_id) REFERENCES trip_days (trip_id, id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT,
    CONSTRAINT itinerary_activities_ai_module_pending CHECK (ai_request_id IS NULL),
    CONSTRAINT itinerary_activities_source_valid CHECK (source IN ('MANUAL', 'AI', 'TEMPLATE') AND (ai_request_id IS NULL OR source = 'AI')),
    CONSTRAINT itinerary_activities_position_valid CHECK (position > 0),
    CONSTRAINT itinerary_activities_time_valid CHECK ((starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND ends_at < TIME '24:00')),
    CONSTRAINT itinerary_activities_travel_valid CHECK (travel_minutes >= 0),
    CONSTRAINT itinerary_activities_transport_valid CHECK (transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')),
    CONSTRAINT itinerary_activities_cost_valid CHECK ((estimated_cost IS NULL AND currency_code IS NULL) OR (estimated_cost IS NOT NULL AND estimated_cost >= 0 AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$')),
    CONSTRAINT itinerary_activities_status_valid CHECK (status IN ('PLANNED', 'DONE', 'SKIPPED')),
    CONSTRAINT itinerary_activities_finite_amounts CHECK (estimated_cost <> 'NaN'::numeric)
);
COMMENT ON TABLE itinerary_activities IS 'Hoạt động thủ công, sao chép từ mẫu hoặc do AI tạo trong lịch trình cá nhân.';
CREATE INDEX itinerary_activities_day_idx ON itinerary_activities (trip_id, trip_day_id);
CREATE INDEX itinerary_activities_place_idx ON itinerary_activities (place_id);
CREATE INDEX itinerary_activities_ai_idx ON itinerary_activities (trip_id, ai_request_id) WHERE ai_request_id IS NOT NULL;
