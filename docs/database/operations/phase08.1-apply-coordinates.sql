-- Manual data update for TripMind-DEV. Run only after user approval and a fresh backup.
-- Evidence and sources: ../phase08.1-coordinate-audit.md
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';

DO $phase081$
DECLARE
    updated_rows integer;
BEGIN
    WITH verified(slug, name, region_code, category_code, latitude, longitude) AS (
        VALUES
            ('bai-sao', 'Bãi Sao', 'TM-PHU-QUOC', 'NATURE', 10.052473, 104.035193),
            ('bien-my-khe', 'Biển Mỹ Khê', 'TM-DA-NANG', 'NATURE', 16.075625, 108.246878),
            ('bien-nha-trang', 'Bãi biển Nha Trang', 'TM-NHA-TRANG', 'NATURE', 12.236305, 109.197912),
            ('dai-noi-hue', 'Đại Nội Huế', 'TM-HUE', 'CULTURE', 16.467684, 107.579080),
            ('pho-co-hoi-an', 'Phố cổ Hội An', 'TM-HOI-AN', 'CULTURE', 15.877117, 108.326023),
            ('trang-an', 'Tràng An', 'TM-NINH-BINH', 'NATURE', 20.252686, 105.918077)
    )
    UPDATE tripmind.places AS place
    SET latitude = verified.latitude, longitude = verified.longitude
    FROM verified, tripmind.regions AS region, tripmind.place_categories AS category
    WHERE place.slug = verified.slug
      AND place.name = verified.name
      AND place.kind = 'ATTRACTION'
      AND place.status = 'PUBLISHED'
      AND place.region_id = region.id
      AND region.country_code = 'VN'
      AND region.code = verified.region_code
      AND region.is_active
      AND place.category_id = category.id
      AND category.kind = place.kind
      AND category.code = verified.category_code
      AND category.is_active
      AND place.address IS NULL
      AND place.latitude IS NULL
      AND place.longitude IS NULL;

    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> 6 THEN
        RAISE EXCEPTION 'Phase 08.1 aborted: expected 6 audited destinations, matched %', updated_rows
            USING HINT = 'Compare the current catalog with the reviewed snapshot before retrying.';
    END IF;
END
$phase081$;

COMMIT;
