SET LOCAL search_path TO tripmind, pg_catalog;

-- trip_saved_places đã được tạo trong V005.1 cho Trip Management.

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

GRANT SELECT ON place_external_listings TO tripmind_user_api, tripmind_admin_api;
