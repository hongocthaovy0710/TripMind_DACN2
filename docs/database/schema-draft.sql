-- TripMind · Schema dự thảo 0.1.0-draft · PostgreSQL 17
-- Dùng để review và kiểm tra trong môi trường cục bộ biệt lập.
-- Các nhóm CORE / EXTENSION / OPTIONAL được tách thành migration sau khi duyệt.
BEGIN;

CREATE SCHEMA tripmind;
SET LOCAL search_path TO tripmind, pg_catalog;

-- Tài khoản
-- CORE
CREATE TABLE accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email varchar(254) NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role varchar(12) NOT NULL DEFAULT 'USER',
    status varchar(14) NOT NULL DEFAULT 'ACTIVE',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT accounts_email_normalized CHECK (email = lower(btrim(email)) AND email <> ''),
    CONSTRAINT accounts_role_valid CHECK (role IN ('USER', 'ADMIN')),
    CONSTRAINT accounts_status_valid CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED'))
);
COMMENT ON TABLE accounts IS 'Danh tính dùng chung cho User và Admin, chứa thông tin xác thực và trạng thái.';

-- CORE
CREATE TABLE user_profiles (
    account_id uuid PRIMARY KEY,
    display_name varchar(100) NOT NULL,
    avatar_url text,
    bio varchar(500),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
);
COMMENT ON TABLE user_profiles IS 'Hồ sơ cá nhân của tài khoản User.';

-- CORE
CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL,
    refresh_token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    CONSTRAINT auth_sessions_hash_size CHECK (octet_length(refresh_token_hash) = 32),
    CONSTRAINT auth_sessions_expiry_valid CHECK (expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at))
);
COMMENT ON TABLE auth_sessions IS 'Phiên đăng nhập có refresh token xoay vòng.';
CREATE INDEX auth_sessions_account_idx ON auth_sessions (account_id);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions (expires_at);

-- CORE
CREATE TABLE password_reset_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    CONSTRAINT password_reset_tokens_hash_size CHECK (octet_length(token_hash) = 32),
    CONSTRAINT password_reset_tokens_expiry_valid CHECK (expires_at > created_at AND (used_at IS NULL OR used_at >= created_at))
);
COMMENT ON TABLE password_reset_tokens IS 'Digest mã đặt lại mật khẩu một lần.';
CREATE INDEX password_reset_tokens_account_idx ON password_reset_tokens (account_id);
CREATE INDEX password_reset_tokens_expiry_idx ON password_reset_tokens (expires_at);

-- CORE
CREATE TABLE travel_interests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE travel_interests IS 'Danh mục sở thích dùng cho hồ sơ, chuyến đi và xếp hạng gợi ý.';

-- CORE
CREATE TABLE user_interests (
    account_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (account_id, interest_id),
    FOREIGN KEY (account_id) REFERENCES user_profiles (account_id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE user_interests IS 'Gán sở thích cho hồ sơ.';
CREATE INDEX user_interests_interest_idx ON user_interests (interest_id);

-- Địa lý và danh mục
-- CORE
CREATE TABLE countries (
    code varchar(2) PRIMARY KEY,
    name varchar(120) NOT NULL,
    CONSTRAINT countries_code_valid CHECK (code ~ '^[A-Z]{2}$')
);
COMMENT ON TABLE countries IS 'Quốc gia dùng mã ISO 3166-1 alpha-2.';

-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
CREATE TABLE place_interests (
    place_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (place_id, interest_id),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE place_interests IS 'Gắn sở thích cho địa điểm để cá nhân hóa gợi ý.';
CREATE INDEX place_interests_interest_idx ON place_interests (interest_id, place_id);

-- CORE
CREATE TABLE place_external_listings (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    place_id uuid NOT NULL,
    provider_code varchar(40) NOT NULL,
    external_id varchar(200),
    booking_url text,
    external_rating numeric(4,2),
    fetched_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz,
    is_active boolean NOT NULL DEFAULT true,
    UNIQUE (place_id, provider_code),
    UNIQUE (provider_code, external_id),
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE,
    CONSTRAINT place_external_listings_ref_valid CHECK (external_id IS NOT NULL OR booking_url IS NOT NULL),
    CONSTRAINT place_external_listings_rating_valid CHECK (external_rating BETWEEN 0 AND 5),
    CONSTRAINT place_external_listings_expiry_valid CHECK (expires_at > fetched_at)
);
COMMENT ON TABLE place_external_listings IS 'Liên kết nguồn và đặt dịch vụ bên ngoài theo quyền lưu trữ.';
CREATE INDEX place_external_listings_expiry_idx ON place_external_listings (expires_at) WHERE expires_at IS NOT NULL;

-- Mẫu và trang chủ
-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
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

-- Chuyến đi và lịch trình
-- CORE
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
    FOREIGN KEY (source_template_id) REFERENCES itinerary_templates (id) ON DELETE SET NULL,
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

-- CORE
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

-- CORE
CREATE TABLE trip_interests (
    trip_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (trip_id, interest_id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE trip_interests IS 'Sở thích của một chuyến đi, độc lập với sở thích hồ sơ.';
CREATE INDEX trip_interests_interest_idx ON trip_interests (interest_id);

-- EXTENSION
CREATE TABLE trip_members (
    trip_id uuid NOT NULL,
    account_id uuid NOT NULL,
    access_role varchar(8) NOT NULL DEFAULT 'VIEWER',
    status varchar(10) NOT NULL DEFAULT 'INVITED',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (trip_id, account_id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT trip_members_role_valid CHECK (access_role IN ('VIEWER', 'EDITOR')),
    CONSTRAINT trip_members_status_valid CHECK (status IN ('INVITED', 'ACCEPTED', 'DECLINED', 'REMOVED'))
);
COMMENT ON TABLE trip_members IS 'Mời hoặc chia sẻ chuyến đi với User đã có tài khoản.';
CREATE INDEX trip_members_account_idx ON trip_members (account_id, status, trip_id);

-- CORE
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

-- CORE
CREATE TABLE ai_plan_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    client_request_id uuid NOT NULL,
    base_version bigint NOT NULL,
    input_snapshot jsonb NOT NULL,
    status varchar(12) NOT NULL DEFAULT 'QUEUED',
    provider_code varchar(40),
    error_code varchar(60),
    attempt_count smallint NOT NULL DEFAULT 0,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at timestamptz,
    applied_at timestamptz,
    UNIQUE (trip_id, requested_by, client_request_id),
    UNIQUE (trip_id, id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT ai_plan_requests_status_valid CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
    CONSTRAINT ai_plan_requests_input_object CHECK (jsonb_typeof(input_snapshot) = 'object'),
    CONSTRAINT ai_plan_requests_version_valid CHECK (base_version >= 0 AND attempt_count >= 0),
    CONSTRAINT ai_plan_requests_lease_valid CHECK ((status = 'RUNNING') = (lease_until IS NOT NULL)),
    CONSTRAINT ai_plan_requests_finish_valid CHECK (
        (status IN ('SUCCEEDED', 'FAILED', 'CANCELLED')) = (finished_at IS NOT NULL)
        AND (finished_at IS NULL OR finished_at >= created_at)
    ),
    CONSTRAINT ai_plan_requests_error_valid CHECK ((status = 'FAILED') = (error_code IS NOT NULL)),
    CONSTRAINT ai_plan_requests_apply_valid CHECK (applied_at IS NULL OR (status = 'SUCCEEDED' AND applied_at >= finished_at))
);
COMMENT ON TABLE ai_plan_requests IS 'Yêu cầu AI bất đồng bộ, có snapshot đầu vào tối thiểu và vòng đời rõ ràng.';
CREATE INDEX ai_plan_requests_queue_idx ON ai_plan_requests (created_at, id) WHERE status = 'QUEUED';
CREATE INDEX ai_plan_requests_recovery_idx ON ai_plan_requests (lease_until) WHERE status = 'RUNNING';
CREATE INDEX ai_plan_requests_requester_idx ON ai_plan_requests (requested_by);
CREATE UNIQUE INDEX ai_plan_requests_one_active_idx ON ai_plan_requests (trip_id) WHERE status IN ('QUEUED', 'RUNNING');

-- CORE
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
    FOREIGN KEY (trip_id, ai_request_id) REFERENCES ai_plan_requests (trip_id, id) ON DELETE SET NULL (ai_request_id),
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

-- CORE
CREATE TABLE ai_plan_results (
    request_id uuid PRIMARY KEY,
    proposal jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    FOREIGN KEY (request_id) REFERENCES ai_plan_requests (id) ON DELETE CASCADE,
    CONSTRAINT ai_plan_results_proposal_object CHECK (jsonb_typeof(proposal) = 'object'),
    CONSTRAINT ai_plan_results_expiry_valid CHECK (expires_at > created_at)
);
COMMENT ON TABLE ai_plan_results IS 'Bản đề xuất AI đã chuẩn hóa, dùng tạm trước khi áp dụng.';
CREATE INDEX ai_plan_results_expiry_idx ON ai_plan_results (expires_at);

-- CORE
CREATE TABLE trip_saved_places (
    trip_id uuid NOT NULL,
    place_id uuid NOT NULL,
    notes varchar(500),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (trip_id, place_id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT
);
COMMENT ON TABLE trip_saved_places IS 'Khách sạn, nhà hàng hoặc điểm ghé lưu vào một chuyến cụ thể.';
CREATE INDEX trip_saved_places_place_idx ON trip_saved_places (place_id);

-- OPTIONAL
CREATE TABLE trip_bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    place_id uuid,
    service_name varchar(180) NOT NULL,
    source varchar(12) NOT NULL DEFAULT 'MANUAL',
    provider_code varchar(40),
    external_reference varchar(180),
    status varchar(12) NOT NULL DEFAULT 'PENDING',
    service_start_date date,
    service_end_date date,
    notes varchar(500),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE SET NULL,
    CONSTRAINT trip_bookings_source_valid CHECK (source IN ('MANUAL', 'PROVIDER') AND (source <> 'PROVIDER' OR (provider_code IS NOT NULL AND external_reference IS NOT NULL))),
    CONSTRAINT trip_bookings_status_valid CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT trip_bookings_dates_valid CHECK (service_end_date IS NULL OR (service_start_date IS NOT NULL AND service_end_date >= service_start_date))
);
COMMENT ON TABLE trip_bookings IS 'Theo dõi lượt đặt bên ngoài do User nhập hoặc đồng bộ hợp lệ.';
CREATE INDEX trip_bookings_trip_idx ON trip_bookings (trip_id, service_start_date, id);
CREATE INDEX trip_bookings_place_idx ON trip_bookings (place_id);
CREATE UNIQUE INDEX trip_bookings_reference_idx ON trip_bookings (trip_id, provider_code, external_reference) WHERE provider_code IS NOT NULL AND external_reference IS NOT NULL;

-- Checklist và ngân sách
-- CORE
CREATE TABLE packing_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE packing_categories IS 'Danh mục đồ dùng dùng chung cho mẫu và chuyến đi.';

-- CORE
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

-- CORE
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

-- CORE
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

-- CORE
CREATE TABLE expense_categories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE expense_categories IS 'Danh mục chi gồm lưu trú, ăn uống, di chuyển, tham quan, mua sắm và chi khác.';

-- CORE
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

-- Tương tác, lịch sử và vận hành
-- CORE
CREATE TABLE favorite_places (
    account_id uuid NOT NULL,
    place_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, place_id),
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE CASCADE
);
COMMENT ON TABLE favorite_places IS 'Địa điểm yêu thích, gồm điểm tham quan, khách sạn và nhà hàng.';
CREATE INDEX favorite_places_account_date_idx ON favorite_places (account_id, created_at DESC, place_id);
CREATE INDEX favorite_places_place_idx ON favorite_places (place_id);

-- CORE
CREATE TABLE favorite_templates (
    account_id uuid NOT NULL,
    template_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, template_id),
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    FOREIGN KEY (template_id) REFERENCES itinerary_templates (id) ON DELETE CASCADE
);
COMMENT ON TABLE favorite_templates IS 'Lịch trình mẫu yêu thích.';
CREATE INDEX favorite_templates_account_date_idx ON favorite_templates (account_id, created_at DESC, template_id);
CREATE INDEX favorite_templates_template_idx ON favorite_templates (template_id);

-- CORE
CREATE TABLE reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL,
    place_id uuid,
    template_id uuid,
    rating smallint NOT NULL,
    body varchar(2000),
    status varchar(12) NOT NULL DEFAULT 'PENDING',
    moderated_by uuid,
    moderated_at timestamptz,
    moderation_reason varchar(300),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (account_id, place_id),
    UNIQUE (account_id, template_id),
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT,
    FOREIGN KEY (template_id) REFERENCES itinerary_templates (id) ON DELETE RESTRICT,
    FOREIGN KEY (moderated_by) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT reviews_target_valid CHECK (num_nonnulls(place_id, template_id) = 1),
    CONSTRAINT reviews_rating_valid CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT reviews_status_valid CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
    CONSTRAINT reviews_moderation_valid CHECK (((status IN ('APPROVED', 'REJECTED')) = (moderated_by IS NOT NULL)) AND ((moderated_by IS NULL) = (moderated_at IS NULL)) AND (moderation_reason IS NULL OR moderated_by IS NOT NULL))
);
COMMENT ON TABLE reviews IS 'Đánh giá có FK thật đến đúng một địa điểm hoặc một lịch trình mẫu.';
CREATE INDEX reviews_place_idx ON reviews (place_id, status, created_at DESC, id) WHERE place_id IS NOT NULL;
CREATE INDEX reviews_template_idx ON reviews (template_id, status, created_at DESC, id) WHERE template_id IS NOT NULL;
CREATE INDEX reviews_moderation_queue_idx ON reviews (created_at, id) WHERE status = 'PENDING';
CREATE INDEX reviews_moderator_idx ON reviews (moderated_by) WHERE moderated_by IS NOT NULL;

-- OPTIONAL
CREATE TABLE review_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id uuid NOT NULL,
    reported_by uuid NOT NULL,
    reason_code varchar(16) NOT NULL,
    details varchar(500),
    status varchar(10) NOT NULL DEFAULT 'OPEN',
    resolved_by uuid,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (review_id, reported_by),
    FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE,
    FOREIGN KEY (reported_by) REFERENCES accounts (id) ON DELETE RESTRICT,
    FOREIGN KEY (resolved_by) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT review_reports_reason_valid CHECK (reason_code IN ('SPAM', 'ABUSE', 'MISINFORMATION', 'OTHER')),
    CONSTRAINT review_reports_status_valid CHECK (status IN ('OPEN', 'RESOLVED', 'DISMISSED')),
    CONSTRAINT review_reports_resolution_valid CHECK (((status = 'OPEN') = (resolved_by IS NULL)) AND ((resolved_by IS NULL) = (resolved_at IS NULL)))
);
COMMENT ON TABLE review_reports IS 'Báo cáo đánh giá công khai và kết quả xử lý.';
CREATE INDEX review_reports_reporter_idx ON review_reports (reported_by);
CREATE INDEX review_reports_resolver_idx ON review_reports (resolved_by) WHERE resolved_by IS NOT NULL;
CREATE INDEX review_reports_queue_idx ON review_reports (created_at, id) WHERE status = 'OPEN';

-- CORE
CREATE TABLE place_visits (
    account_id uuid NOT NULL,
    trip_id uuid NOT NULL,
    place_id uuid NOT NULL,
    visited_on date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, trip_id, place_id, visited_on),
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE RESTRICT,
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places (id) ON DELETE RESTRICT
);
COMMENT ON TABLE place_visits IS 'Xác nhận cá nhân đã ghé một địa điểm trong chuyến đi.';
CREATE INDEX place_visits_trip_idx ON place_visits (trip_id);
CREATE INDEX place_visits_place_idx ON place_visits (place_id);
CREATE INDEX place_visits_account_date_idx ON place_visits (account_id, visited_on DESC, trip_id, place_id);

-- CORE
CREATE TABLE admin_audit_logs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL,
    action varchar(60) NOT NULL,
    target_type varchar(40) NOT NULL,
    target_key varchar(120) NOT NULL,
    request_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (actor_id) REFERENCES accounts (id) ON DELETE RESTRICT
);
COMMENT ON TABLE admin_audit_logs IS 'Nhật ký nối thêm cho hành động thay đổi dữ liệu của Admin.';
CREATE INDEX admin_audit_logs_actor_idx ON admin_audit_logs (actor_id, created_at DESC, id);
CREATE INDEX admin_audit_logs_target_idx ON admin_audit_logs (target_type, target_key, created_at DESC, id);
CREATE INDEX admin_audit_logs_date_idx ON admin_audit_logs (created_at DESC, id);

CREATE VIEW place_review_stats AS
SELECT r.place_id, avg(r.rating)::numeric(4,2) AS rating_average, count(*) AS review_count
FROM tripmind.reviews r
JOIN tripmind.places p ON p.id = r.place_id AND p.status = 'PUBLISHED'
WHERE r.status = 'APPROVED'
GROUP BY r.place_id;

CREATE VIEW template_review_stats AS
SELECT r.template_id, avg(r.rating)::numeric(4,2) AS rating_average, count(*) AS review_count
FROM tripmind.reviews r
JOIN tripmind.itinerary_templates t ON t.id = r.template_id AND t.status = 'PUBLISHED'
WHERE r.status = 'APPROVED'
GROUP BY r.template_id;

CREATE VIEW admin_user_directory AS
SELECT a.id, p.display_name, a.status, a.created_at
FROM tripmind.accounts a
LEFT JOIN tripmind.user_profiles p ON p.account_id = a.id
WHERE a.role = 'USER';

COMMIT;
