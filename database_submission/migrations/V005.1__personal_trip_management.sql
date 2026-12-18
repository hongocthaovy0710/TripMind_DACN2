SET LOCAL search_path TO tripmind, pg_catalog;

ALTER TABLE trips
    ADD COLUMN notes varchar(4000),
    ADD COLUMN party_type varchar(12) CHECK (party_type IN ('SOLO', 'COUPLE', 'FRIENDS', 'FAMILY', 'OTHER')),
    ADD COLUMN client_request_id uuid,
    ADD COLUMN request_hash varchar(64),
    ADD CONSTRAINT trips_create_key_pair CHECK ((client_request_id IS NULL) = (request_hash IS NULL)),
    ADD CONSTRAINT trips_create_key_unique UNIQUE (owner_id, client_request_id);

CREATE TABLE trip_companions (
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    position smallint NOT NULL CHECK (position BETWEEN 1 AND 99),
    name varchar(100) NOT NULL CHECK (length(trim(name)) > 0),
    PRIMARY KEY (trip_id, position)
);

CREATE TABLE trip_saved_places (
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    place_id uuid NOT NULL REFERENCES places(id) ON DELETE RESTRICT,
    notes varchar(500),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (trip_id, place_id)
);
CREATE INDEX trip_saved_places_place_idx ON trip_saved_places (place_id);

CREATE TABLE trip_external_places (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    provider varchar(20) NOT NULL CHECK (provider = 'geoapify'),
    external_id varchar(512) NOT NULL CHECK (length(external_id) >= 16 AND external_id ~ '^[0-9a-f]+$'),
    name text NOT NULL CHECK (length(trim(name)) > 0),
    address text,
    region text,
    latitude double precision,
    longitude double precision,
    attribution text,
    attribution_url text,
    is_saved boolean NOT NULL DEFAULT false,
    UNIQUE (trip_id, id),
    UNIQUE (trip_id, provider, external_id),
    CHECK ((latitude IS NULL AND longitude IS NULL) OR
           (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180))
);

ALTER TABLE itinerary_activities
    ADD COLUMN external_place_id uuid,
    ADD COLUMN duration_minutes smallint CHECK (duration_minutes BETWEEN 1 AND 1440),
    ADD CONSTRAINT itinerary_activities_single_place CHECK (place_id IS NULL OR external_place_id IS NULL),
    ADD CONSTRAINT itinerary_activities_external_same_trip
        FOREIGN KEY (trip_id, external_place_id) REFERENCES trip_external_places(trip_id, id) ON DELETE NO ACTION;
CREATE INDEX itinerary_activities_external_idx ON itinerary_activities(trip_id, external_place_id) WHERE external_place_id IS NOT NULL;

GRANT SELECT, INSERT ON trips TO tripmind_user_api;
GRANT UPDATE (title, start_date, end_date, party_size, party_type, travel_style, transport_mode, currency_code,
    budget_amount, notes, status, completed_at, archived_at, deleted_at, updated_at, version)
    ON trips TO tripmind_user_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON trip_destinations, trip_interests, trip_days, itinerary_activities,
    trip_companions, trip_saved_places TO tripmind_user_api;
GRANT SELECT, INSERT ON trip_external_places TO tripmind_user_api;
GRANT UPDATE (is_saved) ON trip_external_places TO tripmind_user_api;
