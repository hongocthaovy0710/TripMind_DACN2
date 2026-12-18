--
-- PostgreSQL database dump
--

\restrict 554IhkxDs6XwmmRQyEaqrKzymYFhYvv8pERSBcUPnJ24k5VdpQ3igP1h0B1Pzcr

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: tripmind; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA tripmind;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: accounts; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email character varying(254) NOT NULL,
    password_hash text NOT NULL,
    role character varying(12) DEFAULT 'USER'::character varying NOT NULL,
    status character varying(14) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT accounts_email_normalized CHECK ((((email)::text = lower(btrim((email)::text))) AND ((email)::text <> ''::text))),
    CONSTRAINT accounts_role_valid CHECK (((role)::text = ANY ((ARRAY['USER'::character varying, 'ADMIN'::character varying])::text[]))),
    CONSTRAINT accounts_status_valid CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'SUSPENDED'::character varying, 'CLOSED'::character varying])::text[])))
);


--
-- Name: TABLE accounts; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.accounts IS 'Danh tính dùng chung cho User và Admin, chứa thông tin xác thực và trạng thái.';


--
-- Name: admin_audit_logs; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.admin_audit_logs (
    id bigint NOT NULL,
    actor_id uuid NOT NULL,
    action character varying(60) NOT NULL,
    target_type character varying(40) NOT NULL,
    target_key character varying(120) NOT NULL,
    request_id uuid,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE admin_audit_logs; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.admin_audit_logs IS 'Nhật ký nối thêm cho hành động thay đổi dữ liệu của Admin.';


--
-- Name: admin_audit_logs_id_seq; Type: SEQUENCE; Schema: tripmind; Owner: -
--

ALTER TABLE tripmind.admin_audit_logs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tripmind.admin_audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: user_profiles; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.user_profiles (
    account_id uuid NOT NULL,
    display_name character varying(100) NOT NULL,
    avatar_url text,
    bio character varying(500),
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TABLE user_profiles; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.user_profiles IS 'Hồ sơ cá nhân của tài khoản User.';


--
-- Name: admin_user_directory; Type: VIEW; Schema: tripmind; Owner: -
--

CREATE VIEW tripmind.admin_user_directory AS
 SELECT a.id,
    p.display_name,
    a.status,
    a.created_at
   FROM (tripmind.accounts a
     LEFT JOIN tripmind.user_profiles p ON ((p.account_id = a.id)))
  WHERE ((a.role)::text = 'USER'::text);


--
-- Name: auth_sessions; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.auth_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    account_id uuid NOT NULL,
    refresh_token_hash bytea NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    CONSTRAINT auth_sessions_expiry_valid CHECK (((expires_at > created_at) AND ((revoked_at IS NULL) OR (revoked_at >= created_at)))),
    CONSTRAINT auth_sessions_hash_size CHECK ((octet_length(refresh_token_hash) = 32))
);


--
-- Name: TABLE auth_sessions; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.auth_sessions IS 'Phiên đăng nhập có refresh token xoay vòng.';


--
-- Name: countries; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.countries (
    code character varying(2) NOT NULL,
    name character varying(120) NOT NULL,
    CONSTRAINT countries_code_valid CHECK (((code)::text ~ '^[A-Z]{2}$'::text))
);


--
-- Name: TABLE countries; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.countries IS 'Quốc gia dùng mã ISO 3166-1 alpha-2.';


--
-- Name: flyway_schema_history; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.flyway_schema_history (
    installed_rank integer NOT NULL,
    version character varying(50),
    description character varying(200) NOT NULL,
    type character varying(20) NOT NULL,
    script character varying(1000) NOT NULL,
    checksum integer,
    installed_by character varying(100) NOT NULL,
    installed_on timestamp without time zone DEFAULT now() NOT NULL,
    execution_time integer NOT NULL,
    success boolean NOT NULL
);


--
-- Name: home_features; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.home_features (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    place_id uuid,
    template_id uuid,
    slot character varying(24) NOT NULL,
    title_override character varying(180),
    "position" smallint NOT NULL,
    starts_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    ends_at timestamp with time zone,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT home_features_slot_valid CHECK ((((slot)::text = ANY ((ARRAY['HERO'::character varying, 'FEATURED_PLACE'::character varying, 'FEATURED_TEMPLATE'::character varying])::text[])) AND (((slot)::text <> 'FEATURED_PLACE'::text) OR (place_id IS NOT NULL)) AND (((slot)::text <> 'FEATURED_TEMPLATE'::text) OR (template_id IS NOT NULL)))),
    CONSTRAINT home_features_target_valid CHECK ((num_nonnulls(place_id, template_id) = 1)),
    CONSTRAINT home_features_window_valid CHECK ((("position" > 0) AND ((ends_at IS NULL) OR (ends_at > starts_at))))
);


--
-- Name: TABLE home_features; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.home_features IS 'Nội dung nổi bật của trang chủ trỏ đến đúng một địa điểm hoặc mẫu.';


--
-- Name: itinerary_activities; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.itinerary_activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    trip_id uuid NOT NULL,
    trip_day_id uuid NOT NULL,
    place_id uuid,
    ai_request_id uuid,
    source character varying(10) DEFAULT 'MANUAL'::character varying NOT NULL,
    title character varying(180) NOT NULL,
    "position" smallint NOT NULL,
    starts_at time without time zone,
    ends_at time without time zone,
    travel_minutes smallint,
    transport_mode character varying(16),
    estimated_cost numeric(19,4),
    currency_code character varying(3),
    notes text,
    status character varying(10) DEFAULT 'PLANNED'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    external_place_id uuid,
    duration_minutes smallint,
    CONSTRAINT itinerary_activities_ai_module_pending CHECK ((ai_request_id IS NULL)),
    CONSTRAINT itinerary_activities_cost_valid CHECK ((((estimated_cost IS NULL) AND (currency_code IS NULL)) OR ((estimated_cost IS NOT NULL) AND (estimated_cost >= (0)::numeric) AND (currency_code IS NOT NULL) AND ((currency_code)::text ~ '^[A-Z]{3}$'::text)))),
    CONSTRAINT itinerary_activities_duration_minutes_check CHECK (((duration_minutes >= 1) AND (duration_minutes <= 1440))),
    CONSTRAINT itinerary_activities_finite_amounts CHECK ((estimated_cost <> 'NaN'::numeric)),
    CONSTRAINT itinerary_activities_position_valid CHECK (("position" > 0)),
    CONSTRAINT itinerary_activities_single_place CHECK (((place_id IS NULL) OR (external_place_id IS NULL))),
    CONSTRAINT itinerary_activities_source_valid CHECK ((((source)::text = ANY ((ARRAY['MANUAL'::character varying, 'AI'::character varying, 'TEMPLATE'::character varying])::text[])) AND ((ai_request_id IS NULL) OR ((source)::text = 'AI'::text)))),
    CONSTRAINT itinerary_activities_status_valid CHECK (((status)::text = ANY ((ARRAY['PLANNED'::character varying, 'DONE'::character varying, 'SKIPPED'::character varying])::text[]))),
    CONSTRAINT itinerary_activities_time_valid CHECK ((((starts_at IS NULL) AND (ends_at IS NULL)) OR ((starts_at IS NOT NULL) AND (ends_at IS NOT NULL) AND (ends_at > starts_at) AND (ends_at < '24:00:00'::time without time zone)))),
    CONSTRAINT itinerary_activities_transport_valid CHECK (((transport_mode)::text = ANY ((ARRAY['WALK'::character varying, 'BIKE'::character varying, 'CAR'::character varying, 'MOTORBIKE'::character varying, 'PUBLIC_TRANSIT'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT itinerary_activities_travel_valid CHECK ((travel_minutes >= 0))
);


--
-- Name: TABLE itinerary_activities; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.itinerary_activities IS 'Hoạt động thủ công, sao chép từ mẫu hoặc do AI tạo trong lịch trình cá nhân.';


--
-- Name: itinerary_templates; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.itinerary_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    primary_region_id bigint NOT NULL,
    slug character varying(160) NOT NULL,
    title character varying(180) NOT NULL,
    description text,
    cover_url text,
    status character varying(12) DEFAULT 'DRAFT'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    published_at timestamp with time zone,
    CONSTRAINT itinerary_templates_publish_time CHECK ((((status)::text <> 'PUBLISHED'::text) OR (published_at IS NOT NULL))),
    CONSTRAINT itinerary_templates_status_valid CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PUBLISHED'::character varying, 'ARCHIVED'::character varying])::text[])))
);


--
-- Name: TABLE itinerary_templates; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.itinerary_templates IS 'Lịch trình mẫu công khai do Admin biên tập.';


--
-- Name: password_reset_tokens; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.password_reset_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    account_id uuid NOT NULL,
    token_hash bytea NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    CONSTRAINT password_reset_tokens_expiry_valid CHECK (((expires_at > created_at) AND ((used_at IS NULL) OR (used_at >= created_at)))),
    CONSTRAINT password_reset_tokens_hash_size CHECK ((octet_length(token_hash) = 32))
);


--
-- Name: TABLE password_reset_tokens; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.password_reset_tokens IS 'Digest mã đặt lại mật khẩu một lần.';


--
-- Name: place_categories; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.place_categories (
    id bigint NOT NULL,
    kind character varying(14) NOT NULL,
    code character varying(40) NOT NULL,
    name character varying(100) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT place_categories_kind_valid CHECK (((kind)::text = ANY ((ARRAY['ATTRACTION'::character varying, 'HOTEL'::character varying, 'RESTAURANT'::character varying])::text[])))
);


--
-- Name: TABLE place_categories; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.place_categories IS 'Danh mục địa điểm theo loại và phân nhóm chính.';


--
-- Name: place_categories_id_seq; Type: SEQUENCE; Schema: tripmind; Owner: -
--

ALTER TABLE tripmind.place_categories ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tripmind.place_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: place_images; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.place_images (
    id bigint NOT NULL,
    place_id uuid NOT NULL,
    url text NOT NULL,
    alt_text character varying(180),
    "position" smallint NOT NULL,
    CONSTRAINT place_images_position_valid CHECK (("position" > 0))
);


--
-- Name: TABLE place_images; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.place_images IS 'Ảnh địa điểm theo thứ tự hiển thị.';


--
-- Name: place_images_id_seq; Type: SEQUENCE; Schema: tripmind; Owner: -
--

ALTER TABLE tripmind.place_images ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tripmind.place_images_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: place_interests; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.place_interests (
    place_id uuid NOT NULL,
    interest_id bigint NOT NULL
);


--
-- Name: TABLE place_interests; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.place_interests IS 'Gắn sở thích cho địa điểm để cá nhân hóa gợi ý.';


--
-- Name: place_opening_hours; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.place_opening_hours (
    place_id uuid NOT NULL,
    weekday smallint NOT NULL,
    opens_at time without time zone NOT NULL,
    closes_at time without time zone NOT NULL,
    closes_next_day boolean DEFAULT false NOT NULL,
    CONSTRAINT place_opening_hours_interval_valid CHECK (((opens_at < '24:00:00'::time without time zone) AND (closes_at < '24:00:00'::time without time zone) AND (((NOT closes_next_day) AND (closes_at > opens_at)) OR (closes_next_day AND (closes_at <= opens_at))))),
    CONSTRAINT place_opening_hours_weekday_valid CHECK (((weekday >= 1) AND (weekday <= 7)))
);


--
-- Name: TABLE place_opening_hours; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.place_opening_hours IS 'Các khoảng giờ mở cửa thường kỳ trong tuần.';


--
-- Name: place_seasons; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.place_seasons (
    place_id uuid NOT NULL,
    month smallint NOT NULL,
    note character varying(300),
    CONSTRAINT place_seasons_month_valid CHECK (((month >= 1) AND (month <= 12)))
);


--
-- Name: TABLE place_seasons; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.place_seasons IS 'Tháng được đề xuất ghé một địa điểm.';


--
-- Name: places; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.places (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    region_id bigint NOT NULL,
    category_id bigint NOT NULL,
    kind character varying(14) NOT NULL,
    slug character varying(160) NOT NULL,
    name character varying(180) NOT NULL,
    description text,
    address text,
    latitude numeric(9,6),
    longitude numeric(9,6),
    time_zone character varying(64),
    price_from numeric(19,4),
    price_to numeric(19,4),
    currency_code character varying(3),
    price_unit character varying(14),
    visit_minutes smallint,
    hotel_stars smallint,
    popularity_score integer DEFAULT 0 NOT NULL,
    status character varying(12) DEFAULT 'DRAFT'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT places_coordinates_valid CHECK ((((latitude IS NULL) AND (longitude IS NULL)) OR ((latitude IS NOT NULL) AND (longitude IS NOT NULL) AND ((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric)) AND ((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric))))),
    CONSTRAINT places_finite_amounts CHECK (((price_from <> 'NaN'::numeric) AND (price_to <> 'NaN'::numeric))),
    CONSTRAINT places_hotel_stars_valid CHECK (((hotel_stars IS NULL) OR (((kind)::text = 'HOTEL'::text) AND ((hotel_stars >= 1) AND (hotel_stars <= 5))))),
    CONSTRAINT places_kind_valid CHECK (((kind)::text = ANY ((ARRAY['ATTRACTION'::character varying, 'HOTEL'::character varying, 'RESTAURANT'::character varying])::text[]))),
    CONSTRAINT places_popularity_valid CHECK ((popularity_score >= 0)),
    CONSTRAINT places_price_valid CHECK ((((price_from IS NULL) AND (price_to IS NULL) AND (currency_code IS NULL) AND (price_unit IS NULL)) OR ((price_from IS NOT NULL) AND (price_from >= (0)::numeric) AND ((price_to IS NULL) OR (price_to >= price_from)) AND (currency_code IS NOT NULL) AND ((currency_code)::text ~ '^[A-Z]{3}$'::text) AND (price_unit IS NOT NULL) AND ((price_unit)::text = ANY ((ARRAY['PER_PERSON'::character varying, 'PER_NIGHT'::character varying, 'PER_MEAL'::character varying, 'PER_ENTRY'::character varying])::text[]))))),
    CONSTRAINT places_status_valid CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PUBLISHED'::character varying, 'ARCHIVED'::character varying])::text[]))),
    CONSTRAINT places_visit_minutes_valid CHECK ((visit_minutes > 0))
);


--
-- Name: TABLE places; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.places IS 'Danh mục chung cho điểm tham quan, khách sạn và nhà hàng.';


--
-- Name: regions; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.regions (
    id bigint NOT NULL,
    country_code character varying(2) NOT NULL,
    parent_region_id bigint,
    kind character varying(20) NOT NULL,
    code character varying(40) NOT NULL,
    name character varying(150) NOT NULL,
    time_zone character varying(64) NOT NULL,
    map_key character varying(100),
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT regions_kind_valid CHECK (((kind)::text = ANY ((ARRAY['PROVINCE'::character varying, 'DISTRICT'::character varying, 'LOCALITY'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT regions_parent_valid CHECK (((parent_region_id IS NULL) OR (parent_region_id <> id)))
);


--
-- Name: TABLE regions; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.regions IS 'Khu vực hành chính, hỗ trợ cây nhiều cấp trong một quốc gia.';


--
-- Name: regions_id_seq; Type: SEQUENCE; Schema: tripmind; Owner: -
--

ALTER TABLE tripmind.regions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tripmind.regions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: template_activities; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.template_activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_day_id uuid NOT NULL,
    place_id uuid,
    title character varying(180) NOT NULL,
    "position" smallint NOT NULL,
    starts_at time without time zone,
    ends_at time without time zone,
    travel_minutes smallint,
    transport_mode character varying(16),
    estimated_cost numeric(19,4),
    currency_code character varying(3),
    notes text,
    CONSTRAINT template_activities_cost_valid CHECK ((((estimated_cost IS NULL) AND (currency_code IS NULL)) OR ((estimated_cost IS NOT NULL) AND (estimated_cost >= (0)::numeric) AND (currency_code IS NOT NULL) AND ((currency_code)::text ~ '^[A-Z]{3}$'::text)))),
    CONSTRAINT template_activities_finite_amounts CHECK ((estimated_cost <> 'NaN'::numeric)),
    CONSTRAINT template_activities_position_valid CHECK (("position" > 0)),
    CONSTRAINT template_activities_time_valid CHECK ((((starts_at IS NULL) AND (ends_at IS NULL)) OR ((starts_at IS NOT NULL) AND (ends_at IS NOT NULL) AND (ends_at > starts_at) AND (ends_at < '24:00:00'::time without time zone)))),
    CONSTRAINT template_activities_transport_valid CHECK (((transport_mode)::text = ANY ((ARRAY['WALK'::character varying, 'BIKE'::character varying, 'CAR'::character varying, 'MOTORBIKE'::character varying, 'PUBLIC_TRANSIT'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT template_activities_travel_valid CHECK ((travel_minutes >= 0))
);


--
-- Name: TABLE template_activities; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.template_activities IS 'Hoạt động được sao chép từ ngày mẫu sang lịch cá nhân.';


--
-- Name: template_days; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.template_days (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_id uuid NOT NULL,
    region_id bigint NOT NULL,
    day_number smallint NOT NULL,
    time_zone character varying(64) NOT NULL,
    title character varying(180),
    CONSTRAINT template_days_number_valid CHECK (((day_number >= 1) AND (day_number <= 90)))
);


--
-- Name: TABLE template_days; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.template_days IS 'Ngày tương đối của mẫu có khu vực và timezone riêng.';


--
-- Name: travel_interests; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.travel_interests (
    id bigint NOT NULL,
    code character varying(40) NOT NULL,
    name character varying(100) NOT NULL,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: TABLE travel_interests; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.travel_interests IS 'Danh mục sở thích dùng cho hồ sơ, chuyến đi và xếp hạng gợi ý.';


--
-- Name: travel_interests_id_seq; Type: SEQUENCE; Schema: tripmind; Owner: -
--

ALTER TABLE tripmind.travel_interests ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME tripmind.travel_interests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: trip_companions; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_companions (
    trip_id uuid NOT NULL,
    "position" smallint NOT NULL,
    name character varying(100) NOT NULL,
    CONSTRAINT trip_companions_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT trip_companions_position_check CHECK ((("position" >= 1) AND ("position" <= 99)))
);


--
-- Name: trip_days; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_days (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    trip_id uuid NOT NULL,
    region_id bigint NOT NULL,
    travel_date date NOT NULL,
    time_zone character varying(64) NOT NULL,
    title character varying(180)
);


--
-- Name: TABLE trip_days; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.trip_days IS 'Ngày trong chuyến đi, neo giờ theo timezone IANA của ngày.';


--
-- Name: trip_destinations; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_destinations (
    trip_id uuid NOT NULL,
    region_id bigint NOT NULL,
    "position" smallint NOT NULL,
    CONSTRAINT trip_destinations_position_valid CHECK (("position" > 0))
);


--
-- Name: TABLE trip_destinations; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.trip_destinations IS 'Danh sách khu vực được chọn theo thứ tự hành trình.';


--
-- Name: trip_external_places; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_external_places (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    trip_id uuid NOT NULL,
    provider character varying(20) NOT NULL,
    external_id character varying(512) NOT NULL,
    name text NOT NULL,
    address text,
    region text,
    latitude double precision,
    longitude double precision,
    attribution text,
    attribution_url text,
    is_saved boolean DEFAULT false NOT NULL,
    CONSTRAINT trip_external_places_check CHECK ((((latitude IS NULL) AND (longitude IS NULL)) OR ((latitude IS NOT NULL) AND (longitude IS NOT NULL) AND ((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision)) AND ((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision))))),
    CONSTRAINT trip_external_places_external_id_check CHECK (((length((external_id)::text) >= 16) AND ((external_id)::text ~ '^[0-9a-f]+$'::text))),
    CONSTRAINT trip_external_places_name_check CHECK ((length(TRIM(BOTH FROM name)) > 0)),
    CONSTRAINT trip_external_places_provider_check CHECK (((provider)::text = 'geoapify'::text))
);


--
-- Name: trip_interests; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_interests (
    trip_id uuid NOT NULL,
    interest_id bigint NOT NULL
);


--
-- Name: TABLE trip_interests; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.trip_interests IS 'Sở thích của một chuyến đi, độc lập với sở thích hồ sơ.';


--
-- Name: trip_saved_places; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trip_saved_places (
    trip_id uuid NOT NULL,
    place_id uuid NOT NULL,
    notes character varying(500),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: trips; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.trips (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    source_template_id uuid,
    title character varying(180) NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    party_size smallint DEFAULT 1 NOT NULL,
    travel_style character varying(16),
    transport_mode character varying(16),
    status character varying(12) DEFAULT 'DRAFT'::character varying NOT NULL,
    currency_code character varying(3) DEFAULT 'VND'::character varying NOT NULL,
    budget_amount numeric(19,4),
    version bigint DEFAULT 0 NOT NULL,
    completed_at timestamp with time zone,
    archived_at timestamp with time zone,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notes character varying(4000),
    party_type character varying(12),
    client_request_id uuid,
    request_hash character varying(64),
    CONSTRAINT trips_budget_valid CHECK ((budget_amount >= (0)::numeric)),
    CONSTRAINT trips_completion_valid CHECK ((((status)::text = 'COMPLETED'::text) = (completed_at IS NOT NULL))),
    CONSTRAINT trips_create_key_pair CHECK (((client_request_id IS NULL) = (request_hash IS NULL))),
    CONSTRAINT trips_currency_valid CHECK (((currency_code)::text ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT trips_dates_valid CHECK (
CASE
    WHEN (isfinite(start_date) AND isfinite(end_date)) THEN (((end_date - start_date) >= 0) AND ((end_date - start_date) <= 89))
    ELSE false
END),
    CONSTRAINT trips_finite_amounts CHECK ((budget_amount <> 'NaN'::numeric)),
    CONSTRAINT trips_party_size_valid CHECK (((party_size >= 1) AND (party_size <= 100))),
    CONSTRAINT trips_party_type_check CHECK (((party_type)::text = ANY ((ARRAY['SOLO'::character varying, 'COUPLE'::character varying, 'FRIENDS'::character varying, 'FAMILY'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT trips_status_valid CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PLANNED'::character varying, 'IN_PROGRESS'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[]))),
    CONSTRAINT trips_style_valid CHECK (((travel_style)::text = ANY ((ARRAY['RELAXED'::character varying, 'BALANCED'::character varying, 'PACKED'::character varying])::text[]))),
    CONSTRAINT trips_transport_valid CHECK (((transport_mode)::text = ANY ((ARRAY['WALK'::character varying, 'BIKE'::character varying, 'CAR'::character varying, 'MOTORBIKE'::character varying, 'PUBLIC_TRANSIT'::character varying, 'OTHER'::character varying])::text[]))),
    CONSTRAINT trips_version_valid CHECK ((version >= 0))
);


--
-- Name: TABLE trips; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.trips IS 'Chuyến đi riêng tư và dữ liệu chung của lịch trình.';


--
-- Name: user_interests; Type: TABLE; Schema: tripmind; Owner: -
--

CREATE TABLE tripmind.user_interests (
    account_id uuid NOT NULL,
    interest_id bigint NOT NULL
);


--
-- Name: TABLE user_interests; Type: COMMENT; Schema: tripmind; Owner: -
--

COMMENT ON TABLE tripmind.user_interests IS 'Gán sở thích cho hồ sơ.';


--
-- Data for Name: accounts; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.accounts (id, email, password_hash, role, status, created_at, updated_at) FROM stdin;
10000000-0000-4000-8000-000000000001	khach.demo@example.invalid	DEMO_LOGIN_DISABLED	USER	CLOSED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: admin_audit_logs; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.admin_audit_logs (id, actor_id, action, target_type, target_key, request_id, created_at) FROM stdin;
\.


--
-- Data for Name: auth_sessions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.auth_sessions (id, account_id, refresh_token_hash, created_at, expires_at, revoked_at) FROM stdin;
\.


--
-- Data for Name: countries; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.countries (code, name) FROM stdin;
VN	Việt Nam
\.


--
-- Data for Name: flyway_schema_history; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, installed_on, execution_time, success) FROM stdin;
0	\N	<< Flyway Schema Creation >>	SCHEMA	"tripmind"	\N	submission_owner	2026-12-15 09:35:34.317743	0	t
1	001	accounts and profiles	SQL	V001__accounts_and_profiles.sql	1119815127	submission_owner	2026-12-15 09:35:34.391199	123	t
2	002	place catalog	SQL	V002__place_catalog.sql	1659831443	submission_owner	2026-12-15 09:35:34.574806	80	t
3	003	trips and manual itinerary	SQL	V003__trips_and_manual_itinerary.sql	1646453874	submission_owner	2026-12-15 09:35:34.693229	72	t
4	004	base reference data	SQL	V004__base_reference_data.sql	864561132	submission_owner	2026-12-15 09:35:34.797171	16	t
5	005	templates and discovery	SQL	V005__templates_and_discovery.sql	1740119727	submission_owner	2026-12-15 09:35:34.824873	90	t
6	005.1	personal trip management	SQL	V005.1__personal_trip_management.sql	1161156755	submission_owner	2026-12-15 09:35:34.936128	49	t
7	005.2	global planner destinations	SQL	V005.2__global_planner_destinations.sql	-692092333	submission_owner	2026-12-15 09:35:34.9961	6	t
\.


--
-- Data for Name: home_features; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.home_features (id, place_id, template_id, slot, title_override, "position", starts_at, ends_at, is_active) FROM stdin;
b955479b-c53b-44fe-973b-2e35aa20ff06	20000000-0000-4000-8000-000000000001	\N	FEATURED_PLACE	\N	1	2026-11-30 17:00:00+00	\N	t
0d46486f-a00f-4c96-af76-13bc6d24111c	\N	30000000-0000-4000-8000-000000000001	FEATURED_TEMPLATE	\N	1	2026-11-30 17:00:00+00	\N	t
\.


--
-- Data for Name: itinerary_activities; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.itinerary_activities (id, trip_id, trip_day_id, place_id, ai_request_id, source, title, "position", starts_at, ends_at, travel_minutes, transport_mode, estimated_cost, currency_code, notes, status, created_at, updated_at, external_place_id, duration_minutes) FROM stdin;
aee42908-2555-4595-b6d2-f8ab26091ab2	40000000-0000-4000-8000-000000000001	41000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000001	\N	MANUAL	Dạo Vườn Mây	1	09:00:00	11:00:00	\N	\N	\N	\N	\N	PLANNED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	\N	120
114d5599-f2ef-47c2-bddf-dfa1139ae131	40000000-0000-4000-8000-000000000001	41000000-0000-4000-8000-000000000001	\N	\N	MANUAL	Nghỉ tại điểm Demo	2	13:00:00	14:00:00	\N	\N	\N	\N	\N	PLANNED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	42000000-0000-4000-8000-000000000001	60
\.


--
-- Data for Name: itinerary_templates; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.itinerary_templates (id, primary_region_id, slug, title, description, cover_url, status, created_at, updated_at, published_at) FROM stdin;
30000000-0000-4000-8000-000000000001	1	mot-ngay-demo	Một ngày khám phá Demo	Mẫu lịch trình hư cấu một ngày.	\N	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	2026-12-01 01:00:00+00
\.


--
-- Data for Name: password_reset_tokens; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.password_reset_tokens (id, account_id, token_hash, created_at, expires_at, used_at) FROM stdin;
\.


--
-- Data for Name: place_categories; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_categories (id, kind, code, name, is_active) FROM stdin;
1	ATTRACTION	CULTURE	Văn hóa và di sản	t
2	ATTRACTION	NATURE	Thiên nhiên	t
3	ATTRACTION	ENTERTAINMENT	Giải trí	t
4	ATTRACTION	OTHER	Điểm tham quan khác	t
5	HOTEL	HOTEL	Khách sạn	t
6	HOTEL	RESORT	Khu nghỉ dưỡng	t
7	HOTEL	OTHER	Lưu trú khác	t
8	RESTAURANT	RESTAURANT	Nhà hàng	t
9	RESTAURANT	CAFE	Quán cà phê	t
10	RESTAURANT	OTHER	Ăn uống khác	t
\.


--
-- Data for Name: place_images; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_images (id, place_id, url, alt_text, "position") FROM stdin;
1	20000000-0000-4000-8000-000000000001	https://example.invalid/tripmind/demo-garden.jpg	Ảnh minh họa demo	1
\.


--
-- Data for Name: place_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_interests (place_id, interest_id) FROM stdin;
20000000-0000-4000-8000-000000000001	2
\.


--
-- Data for Name: place_opening_hours; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_opening_hours (place_id, weekday, opens_at, closes_at, closes_next_day) FROM stdin;
20000000-0000-4000-8000-000000000001	6	08:00:00	17:00:00	f
\.


--
-- Data for Name: place_seasons; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_seasons (place_id, month, note) FROM stdin;
20000000-0000-4000-8000-000000000001	12	Gợi ý tham quan trong bộ dữ liệu demo.
\.


--
-- Data for Name: places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.places (id, region_id, category_id, kind, slug, name, description, address, latitude, longitude, time_zone, price_from, price_to, currency_code, price_unit, visit_minutes, hotel_stars, popularity_score, status, created_at, updated_at) FROM stdin;
20000000-0000-4000-8000-000000000001	1	2	ATTRACTION	vuon-may-demo	Vườn Mây Demo	Điểm tham quan hư cấu dùng để minh họa dữ liệu.	\N	21.040000	105.840000	\N	\N	\N	\N	\N	\N	\N	12	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
20000000-0000-4000-8000-000000000002	1	9	RESTAURANT	quan-gio-demo	Quán Gió Demo	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: regions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.regions (id, country_code, parent_region_id, kind, code, name, time_zone, map_key, is_active) FROM stdin;
1	VN	\N	PROVINCE	VN-DEMO	Vùng Demo TripMind	Asia/Ho_Chi_Minh	tripmind-demo	t
2	VN	1	LOCALITY	VN-DEMO-CENTER	Trung tâm Demo	Asia/Ho_Chi_Minh	\N	t
\.


--
-- Data for Name: template_activities; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.template_activities (id, template_day_id, place_id, title, "position", starts_at, ends_at, travel_minutes, transport_mode, estimated_cost, currency_code, notes) FROM stdin;
22156810-946a-4830-b8f2-a835547a847a	31000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000001	Tham quan vườn	1	09:00:00	11:00:00	\N	\N	\N	\N	\N
\.


--
-- Data for Name: template_days; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.template_days (id, template_id, region_id, day_number, time_zone, title) FROM stdin;
31000000-0000-4000-8000-000000000001	30000000-0000-4000-8000-000000000001	1	1	Asia/Ho_Chi_Minh	Ngày khám phá Vườn Mây
\.


--
-- Data for Name: travel_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.travel_interests (id, code, name, is_active) FROM stdin;
1	CULTURE	Văn hóa	t
2	NATURE	Thiên nhiên	t
3	FOOD	Ẩm thực	t
4	ADVENTURE	Phiêu lưu	t
5	RELAXATION	Nghỉ dưỡng	t
\.


--
-- Data for Name: trip_companions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_companions (trip_id, "position", name) FROM stdin;
40000000-0000-4000-8000-000000000001	1	Bạn đồng hành Demo
\.


--
-- Data for Name: trip_days; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_days (id, trip_id, region_id, travel_date, time_zone, title) FROM stdin;
41000000-0000-4000-8000-000000000001	40000000-0000-4000-8000-000000000001	1	2027-01-16	Asia/Ho_Chi_Minh	Khám phá và nghỉ ngơi
\.


--
-- Data for Name: trip_destinations; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_destinations (trip_id, region_id, "position") FROM stdin;
40000000-0000-4000-8000-000000000001	1	1
\.


--
-- Data for Name: trip_external_places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_external_places (id, trip_id, provider, external_id, name, address, region, latitude, longitude, attribution, attribution_url, is_saved) FROM stdin;
42000000-0000-4000-8000-000000000001	40000000-0000-4000-8000-000000000001	geoapify	0123456789abcdef	Điểm ngoài hư cấu Demo	\N	\N	\N	\N	\N	\N	t
\.


--
-- Data for Name: trip_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_interests (trip_id, interest_id) FROM stdin;
40000000-0000-4000-8000-000000000001	2
\.


--
-- Data for Name: trip_saved_places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_saved_places (trip_id, place_id, notes, created_at) FROM stdin;
40000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000002	Điểm dừng minh họa.	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: trips; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trips (id, owner_id, source_template_id, title, start_date, end_date, party_size, travel_style, transport_mode, status, currency_code, budget_amount, version, completed_at, archived_at, deleted_at, created_at, updated_at, notes, party_type, client_request_id, request_hash) FROM stdin;
40000000-0000-4000-8000-000000000001	10000000-0000-4000-8000-000000000001	30000000-0000-4000-8000-000000000001	Chuyến đi cuối tuần Demo	2027-01-16	2027-01-16	2	BALANCED	WALK	PLANNED	VND	500000.0000	0	\N	\N	\N	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	Ghi chú hư cấu.	FRIENDS	\N	\N
\.


--
-- Data for Name: user_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.user_interests (account_id, interest_id) FROM stdin;
10000000-0000-4000-8000-000000000001	2
\.


--
-- Data for Name: user_profiles; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.user_profiles (account_id, display_name, avatar_url, bio, updated_at) FROM stdin;
10000000-0000-4000-8000-000000000001	Khách Demo	\N	Hồ sơ hư cấu để minh họa lịch trình.	2026-12-15 02:35:35.34105+00
\.


--
-- Name: admin_audit_logs_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.admin_audit_logs_id_seq', 1, false);


--
-- Name: place_categories_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.place_categories_id_seq', 10, true);


--
-- Name: place_images_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.place_images_id_seq', 1, true);


--
-- Name: regions_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.regions_id_seq', 2, true);


--
-- Name: travel_interests_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.travel_interests_id_seq', 5, true);


--
-- Name: accounts accounts_email_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.accounts
    ADD CONSTRAINT accounts_email_key UNIQUE (email);


--
-- Name: accounts accounts_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);


--
-- Name: admin_audit_logs admin_audit_logs_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: auth_sessions auth_sessions_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.auth_sessions
    ADD CONSTRAINT auth_sessions_pkey PRIMARY KEY (id);


--
-- Name: auth_sessions auth_sessions_refresh_token_hash_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.auth_sessions
    ADD CONSTRAINT auth_sessions_refresh_token_hash_key UNIQUE (refresh_token_hash);


--
-- Name: countries countries_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.countries
    ADD CONSTRAINT countries_pkey PRIMARY KEY (code);


--
-- Name: flyway_schema_history flyway_schema_history_pk; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.flyway_schema_history
    ADD CONSTRAINT flyway_schema_history_pk PRIMARY KEY (installed_rank);


--
-- Name: home_features home_features_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.home_features
    ADD CONSTRAINT home_features_pkey PRIMARY KEY (id);


--
-- Name: itinerary_activities itinerary_activities_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_activities
    ADD CONSTRAINT itinerary_activities_pkey PRIMARY KEY (id);


--
-- Name: itinerary_activities itinerary_activities_trip_day_id_position_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_activities
    ADD CONSTRAINT itinerary_activities_trip_day_id_position_key UNIQUE (trip_day_id, "position") DEFERRABLE;


--
-- Name: itinerary_templates itinerary_templates_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_templates
    ADD CONSTRAINT itinerary_templates_pkey PRIMARY KEY (id);


--
-- Name: itinerary_templates itinerary_templates_slug_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_templates
    ADD CONSTRAINT itinerary_templates_slug_key UNIQUE (slug);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_token_hash_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: place_categories place_categories_id_kind_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_categories
    ADD CONSTRAINT place_categories_id_kind_key UNIQUE (id, kind);


--
-- Name: place_categories place_categories_kind_code_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_categories
    ADD CONSTRAINT place_categories_kind_code_key UNIQUE (kind, code);


--
-- Name: place_categories place_categories_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_categories
    ADD CONSTRAINT place_categories_pkey PRIMARY KEY (id);


--
-- Name: place_images place_images_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_images
    ADD CONSTRAINT place_images_pkey PRIMARY KEY (id);


--
-- Name: place_images place_images_place_id_position_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_images
    ADD CONSTRAINT place_images_place_id_position_key UNIQUE (place_id, "position");


--
-- Name: place_interests place_interests_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_interests
    ADD CONSTRAINT place_interests_pkey PRIMARY KEY (place_id, interest_id);


--
-- Name: place_opening_hours place_opening_hours_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_opening_hours
    ADD CONSTRAINT place_opening_hours_pkey PRIMARY KEY (place_id, weekday, opens_at);


--
-- Name: place_seasons place_seasons_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_seasons
    ADD CONSTRAINT place_seasons_pkey PRIMARY KEY (place_id, month);


--
-- Name: places places_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.places
    ADD CONSTRAINT places_pkey PRIMARY KEY (id);


--
-- Name: places places_slug_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.places
    ADD CONSTRAINT places_slug_key UNIQUE (slug);


--
-- Name: regions regions_country_code_code_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_country_code_code_key UNIQUE (country_code, code);


--
-- Name: regions regions_country_code_map_key_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_country_code_map_key_key UNIQUE (country_code, map_key);


--
-- Name: regions regions_id_country_code_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_id_country_code_key UNIQUE (id, country_code);


--
-- Name: regions regions_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_pkey PRIMARY KEY (id);


--
-- Name: template_activities template_activities_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_activities
    ADD CONSTRAINT template_activities_pkey PRIMARY KEY (id);


--
-- Name: template_activities template_activities_template_day_id_position_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_activities
    ADD CONSTRAINT template_activities_template_day_id_position_key UNIQUE (template_day_id, "position") DEFERRABLE;


--
-- Name: template_days template_days_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_days
    ADD CONSTRAINT template_days_pkey PRIMARY KEY (id);


--
-- Name: template_days template_days_template_id_day_number_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_days
    ADD CONSTRAINT template_days_template_id_day_number_key UNIQUE (template_id, day_number);


--
-- Name: travel_interests travel_interests_code_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.travel_interests
    ADD CONSTRAINT travel_interests_code_key UNIQUE (code);


--
-- Name: travel_interests travel_interests_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.travel_interests
    ADD CONSTRAINT travel_interests_pkey PRIMARY KEY (id);


--
-- Name: trip_companions trip_companions_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_companions
    ADD CONSTRAINT trip_companions_pkey PRIMARY KEY (trip_id, "position");


--
-- Name: trip_days trip_days_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_days
    ADD CONSTRAINT trip_days_pkey PRIMARY KEY (id);


--
-- Name: trip_days trip_days_trip_id_id_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_days
    ADD CONSTRAINT trip_days_trip_id_id_key UNIQUE (trip_id, id);


--
-- Name: trip_days trip_days_trip_id_travel_date_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_days
    ADD CONSTRAINT trip_days_trip_id_travel_date_key UNIQUE (trip_id, travel_date);


--
-- Name: trip_destinations trip_destinations_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_destinations
    ADD CONSTRAINT trip_destinations_pkey PRIMARY KEY (trip_id, region_id);


--
-- Name: trip_destinations trip_destinations_trip_id_position_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_destinations
    ADD CONSTRAINT trip_destinations_trip_id_position_key UNIQUE (trip_id, "position") DEFERRABLE;


--
-- Name: trip_external_places trip_external_places_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_external_places
    ADD CONSTRAINT trip_external_places_pkey PRIMARY KEY (id);


--
-- Name: trip_external_places trip_external_places_trip_id_id_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_external_places
    ADD CONSTRAINT trip_external_places_trip_id_id_key UNIQUE (trip_id, id);


--
-- Name: trip_external_places trip_external_places_trip_id_provider_external_id_key; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_external_places
    ADD CONSTRAINT trip_external_places_trip_id_provider_external_id_key UNIQUE (trip_id, provider, external_id);


--
-- Name: trip_interests trip_interests_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_interests
    ADD CONSTRAINT trip_interests_pkey PRIMARY KEY (trip_id, interest_id);


--
-- Name: trip_saved_places trip_saved_places_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_saved_places
    ADD CONSTRAINT trip_saved_places_pkey PRIMARY KEY (trip_id, place_id);


--
-- Name: trips trips_create_key_unique; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trips
    ADD CONSTRAINT trips_create_key_unique UNIQUE (owner_id, client_request_id);


--
-- Name: trips trips_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trips
    ADD CONSTRAINT trips_pkey PRIMARY KEY (id);


--
-- Name: user_interests user_interests_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.user_interests
    ADD CONSTRAINT user_interests_pkey PRIMARY KEY (account_id, interest_id);


--
-- Name: user_profiles user_profiles_pkey; Type: CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.user_profiles
    ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (account_id);


--
-- Name: admin_audit_logs_actor_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX admin_audit_logs_actor_idx ON tripmind.admin_audit_logs USING btree (actor_id, created_at DESC, id);


--
-- Name: admin_audit_logs_date_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX admin_audit_logs_date_idx ON tripmind.admin_audit_logs USING btree (created_at DESC, id);


--
-- Name: admin_audit_logs_target_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX admin_audit_logs_target_idx ON tripmind.admin_audit_logs USING btree (target_type, target_key, created_at DESC, id);


--
-- Name: auth_sessions_account_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX auth_sessions_account_idx ON tripmind.auth_sessions USING btree (account_id);


--
-- Name: auth_sessions_expiry_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX auth_sessions_expiry_idx ON tripmind.auth_sessions USING btree (expires_at);


--
-- Name: flyway_schema_history_s_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX flyway_schema_history_s_idx ON tripmind.flyway_schema_history USING btree (success);


--
-- Name: home_features_place_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX home_features_place_idx ON tripmind.home_features USING btree (place_id);


--
-- Name: home_features_slot_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX home_features_slot_idx ON tripmind.home_features USING btree (slot, "position", id) WHERE is_active;


--
-- Name: home_features_template_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX home_features_template_idx ON tripmind.home_features USING btree (template_id);


--
-- Name: itinerary_activities_ai_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_activities_ai_idx ON tripmind.itinerary_activities USING btree (trip_id, ai_request_id) WHERE (ai_request_id IS NOT NULL);


--
-- Name: itinerary_activities_day_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_activities_day_idx ON tripmind.itinerary_activities USING btree (trip_id, trip_day_id);


--
-- Name: itinerary_activities_external_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_activities_external_idx ON tripmind.itinerary_activities USING btree (trip_id, external_place_id) WHERE (external_place_id IS NOT NULL);


--
-- Name: itinerary_activities_place_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_activities_place_idx ON tripmind.itinerary_activities USING btree (place_id);


--
-- Name: itinerary_templates_public_date_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_templates_public_date_idx ON tripmind.itinerary_templates USING btree (published_at DESC, id) WHERE ((status)::text = 'PUBLISHED'::text);


--
-- Name: itinerary_templates_region_status_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX itinerary_templates_region_status_idx ON tripmind.itinerary_templates USING btree (primary_region_id, status);


--
-- Name: password_reset_tokens_account_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX password_reset_tokens_account_idx ON tripmind.password_reset_tokens USING btree (account_id);


--
-- Name: password_reset_tokens_expiry_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX password_reset_tokens_expiry_idx ON tripmind.password_reset_tokens USING btree (expires_at);


--
-- Name: place_interests_interest_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX place_interests_interest_idx ON tripmind.place_interests USING btree (interest_id, place_id);


--
-- Name: place_seasons_month_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX place_seasons_month_idx ON tripmind.place_seasons USING btree (month, place_id);


--
-- Name: places_category_kind_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX places_category_kind_idx ON tripmind.places USING btree (category_id, kind);


--
-- Name: places_public_rank_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX places_public_rank_idx ON tripmind.places USING btree (popularity_score DESC, id) WHERE ((status)::text = 'PUBLISHED'::text);


--
-- Name: places_region_kind_status_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX places_region_kind_status_idx ON tripmind.places USING btree (region_id, kind, status);


--
-- Name: regions_parent_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX regions_parent_idx ON tripmind.regions USING btree (parent_region_id, country_code);


--
-- Name: template_activities_place_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX template_activities_place_idx ON tripmind.template_activities USING btree (place_id);


--
-- Name: template_days_region_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX template_days_region_idx ON tripmind.template_days USING btree (region_id);


--
-- Name: trip_days_destination_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trip_days_destination_idx ON tripmind.trip_days USING btree (trip_id, region_id);


--
-- Name: trip_destinations_region_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trip_destinations_region_idx ON tripmind.trip_destinations USING btree (region_id);


--
-- Name: trip_interests_interest_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trip_interests_interest_idx ON tripmind.trip_interests USING btree (interest_id);


--
-- Name: trip_saved_places_place_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trip_saved_places_place_idx ON tripmind.trip_saved_places USING btree (place_id);


--
-- Name: trips_owner_list_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trips_owner_list_idx ON tripmind.trips USING btree (owner_id, updated_at DESC, id);


--
-- Name: trips_source_template_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX trips_source_template_idx ON tripmind.trips USING btree (source_template_id);


--
-- Name: user_interests_interest_idx; Type: INDEX; Schema: tripmind; Owner: -
--

CREATE INDEX user_interests_interest_idx ON tripmind.user_interests USING btree (interest_id);


--
-- Name: admin_audit_logs admin_audit_logs_actor_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES tripmind.accounts(id) ON DELETE RESTRICT;


--
-- Name: auth_sessions auth_sessions_account_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.auth_sessions
    ADD CONSTRAINT auth_sessions_account_id_fkey FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE;


--
-- Name: home_features home_features_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.home_features
    ADD CONSTRAINT home_features_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT;


--
-- Name: home_features home_features_template_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.home_features
    ADD CONSTRAINT home_features_template_id_fkey FOREIGN KEY (template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE RESTRICT;


--
-- Name: itinerary_activities itinerary_activities_external_same_trip; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_activities
    ADD CONSTRAINT itinerary_activities_external_same_trip FOREIGN KEY (trip_id, external_place_id) REFERENCES tripmind.trip_external_places(trip_id, id);


--
-- Name: itinerary_activities itinerary_activities_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_activities
    ADD CONSTRAINT itinerary_activities_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT;


--
-- Name: itinerary_activities itinerary_activities_trip_id_trip_day_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_activities
    ADD CONSTRAINT itinerary_activities_trip_id_trip_day_id_fkey FOREIGN KEY (trip_id, trip_day_id) REFERENCES tripmind.trip_days(trip_id, id) ON DELETE CASCADE;


--
-- Name: itinerary_templates itinerary_templates_primary_region_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.itinerary_templates
    ADD CONSTRAINT itinerary_templates_primary_region_id_fkey FOREIGN KEY (primary_region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT;


--
-- Name: password_reset_tokens password_reset_tokens_account_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_account_id_fkey FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE;


--
-- Name: place_images place_images_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_images
    ADD CONSTRAINT place_images_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE;


--
-- Name: place_interests place_interests_interest_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_interests
    ADD CONSTRAINT place_interests_interest_id_fkey FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT;


--
-- Name: place_interests place_interests_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_interests
    ADD CONSTRAINT place_interests_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE;


--
-- Name: place_opening_hours place_opening_hours_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_opening_hours
    ADD CONSTRAINT place_opening_hours_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE;


--
-- Name: place_seasons place_seasons_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.place_seasons
    ADD CONSTRAINT place_seasons_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE;


--
-- Name: places places_category_id_kind_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.places
    ADD CONSTRAINT places_category_id_kind_fkey FOREIGN KEY (category_id, kind) REFERENCES tripmind.place_categories(id, kind) ON DELETE RESTRICT;


--
-- Name: places places_region_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.places
    ADD CONSTRAINT places_region_id_fkey FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT;


--
-- Name: regions regions_country_code_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_country_code_fkey FOREIGN KEY (country_code) REFERENCES tripmind.countries(code) ON DELETE RESTRICT;


--
-- Name: regions regions_parent_region_id_country_code_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.regions
    ADD CONSTRAINT regions_parent_region_id_country_code_fkey FOREIGN KEY (parent_region_id, country_code) REFERENCES tripmind.regions(id, country_code) ON DELETE RESTRICT;


--
-- Name: template_activities template_activities_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_activities
    ADD CONSTRAINT template_activities_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT;


--
-- Name: template_activities template_activities_template_day_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_activities
    ADD CONSTRAINT template_activities_template_day_id_fkey FOREIGN KEY (template_day_id) REFERENCES tripmind.template_days(id) ON DELETE CASCADE;


--
-- Name: template_days template_days_region_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_days
    ADD CONSTRAINT template_days_region_id_fkey FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT;


--
-- Name: template_days template_days_template_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.template_days
    ADD CONSTRAINT template_days_template_id_fkey FOREIGN KEY (template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE CASCADE;


--
-- Name: trip_companions trip_companions_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_companions
    ADD CONSTRAINT trip_companions_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trip_days trip_days_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_days
    ADD CONSTRAINT trip_days_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trip_days trip_days_trip_id_region_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_days
    ADD CONSTRAINT trip_days_trip_id_region_id_fkey FOREIGN KEY (trip_id, region_id) REFERENCES tripmind.trip_destinations(trip_id, region_id) DEFERRABLE INITIALLY DEFERRED;


--
-- Name: trip_destinations trip_destinations_region_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_destinations
    ADD CONSTRAINT trip_destinations_region_id_fkey FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT;


--
-- Name: trip_destinations trip_destinations_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_destinations
    ADD CONSTRAINT trip_destinations_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trip_external_places trip_external_places_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_external_places
    ADD CONSTRAINT trip_external_places_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trip_interests trip_interests_interest_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_interests
    ADD CONSTRAINT trip_interests_interest_id_fkey FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT;


--
-- Name: trip_interests trip_interests_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_interests
    ADD CONSTRAINT trip_interests_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trip_saved_places trip_saved_places_place_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_saved_places
    ADD CONSTRAINT trip_saved_places_place_id_fkey FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT;


--
-- Name: trip_saved_places trip_saved_places_trip_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trip_saved_places
    ADD CONSTRAINT trip_saved_places_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE;


--
-- Name: trips trips_owner_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trips
    ADD CONSTRAINT trips_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES tripmind.accounts(id) ON DELETE RESTRICT;


--
-- Name: trips trips_source_template_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.trips
    ADD CONSTRAINT trips_source_template_id_fkey FOREIGN KEY (source_template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE SET NULL;


--
-- Name: user_interests user_interests_account_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.user_interests
    ADD CONSTRAINT user_interests_account_id_fkey FOREIGN KEY (account_id) REFERENCES tripmind.user_profiles(account_id) ON DELETE CASCADE;


--
-- Name: user_interests user_interests_interest_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.user_interests
    ADD CONSTRAINT user_interests_interest_id_fkey FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT;


--
-- Name: user_profiles user_profiles_account_id_fkey; Type: FK CONSTRAINT; Schema: tripmind; Owner: -
--

ALTER TABLE ONLY tripmind.user_profiles
    ADD CONSTRAINT user_profiles_account_id_fkey FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE;


--
-- Name: SCHEMA tripmind; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA tripmind TO tripmind_user_api;
GRANT USAGE ON SCHEMA tripmind TO tripmind_admin_api;


--
-- Name: TABLE accounts; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.accounts TO tripmind_user_api;


--
-- Name: COLUMN accounts.email; Type: ACL; Schema: tripmind; Owner: -
--

GRANT INSERT(email) ON TABLE tripmind.accounts TO tripmind_user_api;


--
-- Name: COLUMN accounts.password_hash; Type: ACL; Schema: tripmind; Owner: -
--

GRANT INSERT(password_hash),UPDATE(password_hash) ON TABLE tripmind.accounts TO tripmind_user_api;


--
-- Name: COLUMN accounts.updated_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(updated_at) ON TABLE tripmind.accounts TO tripmind_user_api;


--
-- Name: TABLE user_profiles; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT ON TABLE tripmind.user_profiles TO tripmind_user_api;


--
-- Name: COLUMN user_profiles.display_name; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(display_name) ON TABLE tripmind.user_profiles TO tripmind_user_api;


--
-- Name: COLUMN user_profiles.avatar_url; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(avatar_url) ON TABLE tripmind.user_profiles TO tripmind_user_api;


--
-- Name: COLUMN user_profiles.bio; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(bio) ON TABLE tripmind.user_profiles TO tripmind_user_api;


--
-- Name: COLUMN user_profiles.updated_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(updated_at) ON TABLE tripmind.user_profiles TO tripmind_user_api;


--
-- Name: TABLE admin_user_directory; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.admin_user_directory TO tripmind_admin_api;


--
-- Name: TABLE auth_sessions; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.auth_sessions TO tripmind_user_api;


--
-- Name: TABLE countries; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT ON TABLE tripmind.countries TO tripmind_user_api;
GRANT SELECT ON TABLE tripmind.countries TO tripmind_admin_api;


--
-- Name: TABLE home_features; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.home_features TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.home_features TO tripmind_admin_api;


--
-- Name: TABLE itinerary_activities; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.itinerary_activities TO tripmind_user_api;


--
-- Name: TABLE itinerary_templates; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.itinerary_templates TO tripmind_user_api;
GRANT SELECT,INSERT,UPDATE ON TABLE tripmind.itinerary_templates TO tripmind_admin_api;


--
-- Name: TABLE password_reset_tokens; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.password_reset_tokens TO tripmind_user_api;


--
-- Name: TABLE place_categories; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.place_categories TO tripmind_user_api;
GRANT SELECT,INSERT,UPDATE ON TABLE tripmind.place_categories TO tripmind_admin_api;


--
-- Name: SEQUENCE place_categories_id_seq; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE tripmind.place_categories_id_seq TO tripmind_admin_api;


--
-- Name: TABLE place_images; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.place_images TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.place_images TO tripmind_admin_api;


--
-- Name: SEQUENCE place_images_id_seq; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE tripmind.place_images_id_seq TO tripmind_admin_api;


--
-- Name: TABLE place_interests; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.place_interests TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.place_interests TO tripmind_admin_api;


--
-- Name: TABLE place_opening_hours; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.place_opening_hours TO tripmind_user_api;
GRANT SELECT ON TABLE tripmind.place_opening_hours TO tripmind_admin_api;


--
-- Name: TABLE place_seasons; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.place_seasons TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.place_seasons TO tripmind_admin_api;


--
-- Name: TABLE places; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.places TO tripmind_user_api;
GRANT SELECT,INSERT,UPDATE ON TABLE tripmind.places TO tripmind_admin_api;


--
-- Name: TABLE regions; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT ON TABLE tripmind.regions TO tripmind_user_api;
GRANT SELECT,INSERT,UPDATE ON TABLE tripmind.regions TO tripmind_admin_api;


--
-- Name: SEQUENCE regions_id_seq; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE tripmind.regions_id_seq TO tripmind_admin_api;
GRANT SELECT,USAGE ON SEQUENCE tripmind.regions_id_seq TO tripmind_user_api;


--
-- Name: TABLE template_activities; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.template_activities TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.template_activities TO tripmind_admin_api;


--
-- Name: TABLE template_days; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.template_days TO tripmind_user_api;
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.template_days TO tripmind_admin_api;


--
-- Name: TABLE travel_interests; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT ON TABLE tripmind.travel_interests TO tripmind_user_api;
GRANT SELECT ON TABLE tripmind.travel_interests TO tripmind_admin_api;


--
-- Name: TABLE trip_companions; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.trip_companions TO tripmind_user_api;


--
-- Name: TABLE trip_days; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.trip_days TO tripmind_user_api;


--
-- Name: TABLE trip_destinations; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.trip_destinations TO tripmind_user_api;


--
-- Name: TABLE trip_external_places; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT ON TABLE tripmind.trip_external_places TO tripmind_user_api;


--
-- Name: COLUMN trip_external_places.is_saved; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(is_saved) ON TABLE tripmind.trip_external_places TO tripmind_user_api;


--
-- Name: TABLE trip_interests; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.trip_interests TO tripmind_user_api;


--
-- Name: TABLE trip_saved_places; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE tripmind.trip_saved_places TO tripmind_user_api;


--
-- Name: TABLE trips; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.title; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(title) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.start_date; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(start_date) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.end_date; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(end_date) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.party_size; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(party_size) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.travel_style; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(travel_style) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.transport_mode; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(transport_mode) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.status; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(status) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.currency_code; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(currency_code) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.budget_amount; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(budget_amount) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.version; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(version) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.completed_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(completed_at) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.archived_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(archived_at) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.deleted_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(deleted_at) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.updated_at; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(updated_at) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.notes; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(notes) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: COLUMN trips.party_type; Type: ACL; Schema: tripmind; Owner: -
--

GRANT UPDATE(party_type) ON TABLE tripmind.trips TO tripmind_user_api;


--
-- Name: TABLE user_interests; Type: ACL; Schema: tripmind; Owner: -
--

GRANT SELECT,INSERT,DELETE ON TABLE tripmind.user_interests TO tripmind_user_api;


--
-- PostgreSQL database dump complete
--

\unrestrict 554IhkxDs6XwmmRQyEaqrKzymYFhYvv8pERSBcUPnJ24k5VdpQ3igP1h0B1Pzcr

