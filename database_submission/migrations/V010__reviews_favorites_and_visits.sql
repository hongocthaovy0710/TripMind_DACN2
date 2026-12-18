SET LOCAL search_path TO tripmind, pg_catalog;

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

GRANT SELECT ON place_review_stats, template_review_stats TO tripmind_user_api, tripmind_admin_api;
