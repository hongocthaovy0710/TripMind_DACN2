SET LOCAL search_path TO tripmind, pg_catalog;

ALTER TABLE favorite_places
    ADD COLUMN external_id varchar(512),
    ADD COLUMN external_place jsonb,
    ADD COLUMN target_key text GENERATED ALWAYS AS
        (coalesce(place_id::text, 'geoapify:' || external_id)) STORED,
    ADD CONSTRAINT favorite_places_target_valid CHECK (
        (place_id IS NOT NULL AND external_id IS NULL AND external_place IS NULL)
        OR (place_id IS NULL AND external_id IS NOT NULL AND length(external_id) BETWEEN 16 AND 512 AND external_id ~ '^[0-9a-f]+$'
            AND external_place IS NOT NULL AND jsonb_typeof(external_place) = 'object'));

ALTER TABLE favorite_places
    DROP CONSTRAINT favorite_places_pkey,
    ADD PRIMARY KEY (account_id, target_key),
    ALTER COLUMN place_id DROP NOT NULL;

GRANT SELECT, DELETE ON favorite_places TO tripmind_user_api;
GRANT INSERT (account_id, place_id, external_id, external_place) ON favorite_places TO tripmind_user_api;

ALTER TABLE favorite_places ENABLE ROW LEVEL SECURITY;
CREATE POLICY favorite_places_own ON favorite_places TO tripmind_user_api
    USING (account_id::text = current_setting('tripmind.account_id', true))
    WITH CHECK (account_id::text = current_setting('tripmind.account_id', true));

ALTER TABLE trip_external_places ADD COLUMN country_code varchar(2)
    CHECK (country_code ~ '^[A-Z]{2}$');
GRANT INSERT (country_code) ON trip_external_places TO tripmind_user_api;

ALTER TABLE itinerary_activities ADD COLUMN visited_at timestamptz;
COMMENT ON COLUMN itinerary_activities.visited_at IS 'Lần xác nhận ghé địa điểm của chủ chuyến. NULL nếu chưa xác nhận hoặc bản ghi cũ không có thời điểm.';

CREATE FUNCTION set_itinerary_visited_at() RETURNS trigger
LANGUAGE plpgsql SET search_path TO pg_catalog AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'DONE' AND (OLD.place_id, OLD.external_place_id)
            IS DISTINCT FROM (NEW.place_id, NEW.external_place_id) THEN
            NEW.status := 'PLANNED';
        END IF;
    END IF;
    IF NEW.status <> 'DONE' OR (NEW.place_id IS NULL AND NEW.external_place_id IS NULL) THEN
        NEW.visited_at := NULL;
    ELSIF TG_OP = 'INSERT' OR OLD.status <> 'DONE' THEN
        NEW.visited_at := CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER itinerary_activity_visit
    BEFORE INSERT OR UPDATE OF status, place_id, external_place_id ON itinerary_activities
    FOR EACH ROW EXECUTE FUNCTION set_itinerary_visited_at();
