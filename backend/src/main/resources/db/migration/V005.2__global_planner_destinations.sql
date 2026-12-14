SET LOCAL search_path TO tripmind, pg_catalog;

-- Search results are real Geoapify places. Store a stable, provider-keyed region
-- anchor so existing trip/day foreign keys continue to protect legacy trips.
GRANT SELECT, INSERT ON countries TO tripmind_user_api;
GRANT SELECT, INSERT ON regions TO tripmind_user_api;
GRANT USAGE, SELECT ON SEQUENCE regions_id_seq TO tripmind_user_api;
