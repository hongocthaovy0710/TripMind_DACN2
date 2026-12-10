-- Rollback for a confirmed Phase 08.1 write only. Check identities against the fresh backup first.
-- The audited baseline has a NULL coordinate pair for every row below.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';

DO $phase081$
DECLARE
    restored_rows integer;
BEGIN
    WITH applied(slug, latitude, longitude) AS (
        VALUES
            ('bai-sao', 10.052473, 104.035193),
            ('bien-my-khe', 16.075625, 108.246878),
            ('bien-nha-trang', 12.236305, 109.197912),
            ('dai-noi-hue', 16.467684, 107.579080),
            ('pho-co-hoi-an', 15.877117, 108.326023),
            ('trang-an', 20.252686, 105.918077)
    )
    UPDATE tripmind.places AS place
    SET latitude = NULL, longitude = NULL
    FROM applied
    WHERE place.slug = applied.slug
      AND place.latitude = applied.latitude
      AND place.longitude = applied.longitude;

    GET DIAGNOSTICS restored_rows = ROW_COUNT;
    IF restored_rows <> 6 THEN
        RAISE EXCEPTION 'Phase 08.1 rollback aborted: expected 6 matching coordinate pairs, found %', restored_rows
            USING HINT = 'Review current coordinates and the backup before overwriting any changes.';
    END IF;
END
$phase081$;

COMMIT;
