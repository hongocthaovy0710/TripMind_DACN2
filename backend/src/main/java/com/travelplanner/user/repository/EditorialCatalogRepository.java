package com.travelplanner.user.repository;

import com.travelplanner.user.dto.response.CatalogResponses.*;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.LocalTime;
import java.util.*;

@Repository
public class EditorialCatalogRepository {
    private static final String PLACES = """
            FROM tripmind.places p
            JOIN tripmind.regions r ON r.id = p.region_id
            JOIN tripmind.place_categories c ON c.id = p.category_id AND c.kind = p.kind
            """;
    private static final String PUBLIC_PLACE = "p.status = 'PUBLISHED' AND r.is_active AND c.is_active";
    private static final String PLACE_FIELDS = "p.id, p.slug, p.name, p.description, r.id region_id, r.name region, c.name category, p.latitude, p.longitude";
    private static final String FIRST_IMAGE = """
            LEFT JOIN LATERAL (
                SELECT url, alt_text FROM tripmind.place_images WHERE place_id = p.id ORDER BY position LIMIT 1
            ) i ON true
            """;
    private static final String SEARCH_PLACES = """
            AND (CAST(:region AS bigint) IS NULL OR r.id = :region)
            AND (:kind = '' OR p.kind = :kind)
            AND (CAST(:category AS bigint) IS NULL OR c.id = :category)
            """;
    private static final String VIETNAMESE = "àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
    private static final String ASCII = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd";
    private static final String FOLDED_NAME = folded("p.name");
    private static final String ACTIVE_FEATURE = "f.is_active AND f.starts_at <= CURRENT_TIMESTAMP AND "
            + "(f.ends_at IS NULL OR f.ends_at > CURRENT_TIMESTAMP)";
    private static final String FEATURE_POSITION = """
            (SELECT min(f.position) FROM tripmind.home_features f
            WHERE f.place_id = p.id AND f.slot = 'FEATURED_PLACE' AND
            """ + ACTIVE_FEATURE + ")";
    private static final String TEMPLATES = """
            FROM tripmind.itinerary_templates t JOIN tripmind.regions r ON r.id = t.primary_region_id
            """;
    private static final String PUBLIC_TEMPLATE = "t.status = 'PUBLISHED' AND t.published_at <= CURRENT_TIMESTAMP AND r.is_active";
    private static final String TEMPLATE_SELECT = """
            SELECT t.id, t.slug, t.title, t.description, r.id region_id, r.name region, t.cover_url, t.published_at,
                (SELECT count(*) FROM tripmind.template_days d WHERE d.template_id = t.id) day_count
            """;
    private static final RowMapper<Place> PLACE_ROW = (r, n) -> new Place(uuid(r, "id"), r.getString("slug"),
            r.getString("name"), r.getString("description"), r.getLong("region_id"), r.getString("region"),
            r.getString("category"), r.getString("url"), r.getString("alt_text"), r.getString("seasonal_note"),
            r.getBigDecimal("latitude"), r.getBigDecimal("longitude"));
    private static final RowMapper<Template> TEMPLATE_ROW = (r, n) -> new Template(uuid(r, "id"), r.getString("slug"),
            r.getString("title"), r.getString("description"), r.getLong("region_id"), r.getString("region"),
            r.getString("cover_url"), r.getTimestamp("published_at").toInstant(), r.getInt("day_count"));
    private final JdbcClient jdbc;

    public EditorialCatalogRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    public boolean available() {
        return jdbc.sql("SELECT to_regclass('tripmind.home_features') IS NOT NULL").query(Boolean.class).single();
    }

    public Page<Interest> interests(int page, int size) {
        long total = jdbc.sql("SELECT count(*) FROM tripmind.travel_interests WHERE is_active").query(Long.class).single();
        var rows = jdbc.sql("""
                SELECT id, code, name FROM tripmind.travel_interests WHERE is_active
                ORDER BY name, id LIMIT :size OFFSET :offset
                """).param("size", size).param("offset", (long) page * size)
                .query((r, n) -> new Interest(r.getString("id"), r.getString("code"), r.getString("name"))).list();
        return Page.of(rows, page, size, total);
    }

    public Optional<String> timeZone(long region) {
        return jdbc.sql("SELECT time_zone FROM tripmind.regions WHERE is_active AND id = :id")
                .param("id", region).query(String.class).optional();
    }

    public Page<Place> places(Long region, String kind, String q, int page, int size) {
        return places(region, kind, q, null, null, "name", page, size);
    }

    public Page<Place> places(Long region, String kind, String q, Long category, Integer month, String sort,
                              int page, int size) {
        String term = Normalizer.normalize(q.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ', 'd').replaceAll("\\s+", " ");
        var params = searchParams(region, term, page, size);
        params.put("kind", kind);
        params.put("category", category);
        String search = term.isEmpty() ? "" : " AND " + folded(
                "concat_ws(' ', p.name, r.name, c.name, p.address, p.description)") + " LIKE :pattern ESCAPE '!'";
        String season = month == null ? "" : " AND EXISTS (SELECT 1 FROM tripmind.place_seasons s"
                + " WHERE s.place_id = p.id AND s.month = :month)";
        if (month != null) params.put("month", month);
        String where = " WHERE " + PUBLIC_PLACE + "\n" + SEARCH_PLACES + search + season;
        String nameOrder = FOLDED_NAME + ", p.name, p.id";
        String order = switch (sort) {
            case "featured" -> FEATURE_POSITION + " NULLS LAST, " + nameOrder;
            case "relevance" -> "CASE WHEN " + FOLDED_NAME + " = :q THEN 0 WHEN "
                    + FOLDED_NAME + " LIKE :pattern ESCAPE '!' THEN 1 ELSE 2 END, " + nameOrder;
            default -> nameOrder;
        };
        String from = PLACES + where;
        long total = jdbc.sql("SELECT count(*) " + from).params(params).query(Long.class).single();
        var items = jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, NULL seasonal_note "
                        + PLACES + FIRST_IMAGE + where + " ORDER BY " + order + " LIMIT :size OFFSET :offset")
                .params(params).query(PLACE_ROW).list();
        return Page.of(items, page, size, total);
    }

    private static String folded(String sql) {
        return "lower(translate(normalize(" + sql + ", NFC), '" + VIETNAMESE + VIETNAMESE.toUpperCase(Locale.ROOT)
                + "', '" + ASCII + ASCII + "'))";
    }

    public PlaceFilters filters(String kind) {
        String visible = PLACES + " WHERE " + PUBLIC_PLACE + " AND (:kind = '' OR p.kind = :kind)";
        var categories = jdbc.sql("SELECT DISTINCT c.id, c.code, c.name " + visible + " ORDER BY c.name, c.id")
                .param("kind", kind).query((r, n) -> new FilterOption(r.getLong(1), r.getString(2), r.getString(3))).list();
        var regions = jdbc.sql("SELECT DISTINCT r.id, r.code, r.name " + visible + " ORDER BY r.name, r.id")
                .param("kind", kind).query((r, n) -> new FilterOption(r.getLong(1), r.getString(2), r.getString(3))).list();
        return new PlaceFilters(categories, regions);
    }

    public PlaceGuide guide(Place place, boolean editorialAvailable) {
        var id = place.id();
        var location = jdbc.sql("SELECT address, latitude, longitude FROM tripmind.places WHERE id = :id")
                .param("id", id).query((r, n) -> new PlaceLocation(r.getString(1), r.getBigDecimal(2), r.getBigDecimal(3))).single();
        var images = jdbc.sql("SELECT url, alt_text FROM tripmind.place_images WHERE place_id = :id ORDER BY position")
                .param("id", id).query((r, n) -> new PlaceImage(r.getString(1), r.getString(2))).list();
        var hours = jdbc.sql("""
                SELECT weekday, opens_at, closes_at, closes_next_day FROM tripmind.place_opening_hours
                WHERE place_id = :id ORDER BY weekday, opens_at
                """).param("id", id).query((r, n) -> new OpeningHours(r.getInt(1),
                r.getObject(2, LocalTime.class), r.getObject(3, LocalTime.class), r.getBoolean(4))).list();
        var seasons = editorialAvailable ? jdbc.sql("SELECT month, note FROM tripmind.place_seasons WHERE place_id = :id ORDER BY month")
                .param("id", id).query((r, n) -> new PlaceSeason(r.getInt(1), r.getString(2))).list() : List.<PlaceSeason>of();
        var templates = editorialAvailable ? jdbc.sql(TEMPLATE_SELECT + TEMPLATES + " WHERE " + PUBLIC_TEMPLATE + """
                 AND EXISTS (SELECT 1 FROM tripmind.template_days d
                     JOIN tripmind.template_activities a ON a.template_day_id = d.id
                     WHERE d.template_id = t.id AND a.place_id = :id)
                 ORDER BY t.published_at DESC, t.id LIMIT 6
                """).param("id", id).query(TEMPLATE_ROW).list() : List.<Template>of();
        var related = jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, NULL seasonal_note " + PLACES + FIRST_IMAGE
                        + " WHERE " + PUBLIC_PLACE + " AND p.kind = 'ATTRACTION' AND p.region_id = :region AND p.id <> :id"
                        + " ORDER BY p.name, p.id LIMIT 3")
                .param("region", place.regionId()).param("id", id).query(PLACE_ROW).list();
        return new PlaceGuide(place, location, images, hours, seasons, related, templates);
    }

    public Optional<Place> place(String key) {
        return jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, NULL seasonal_note " + PLACES + FIRST_IMAGE
                        + " WHERE " + PUBLIC_PLACE + " AND (p.slug = :key OR p.id = :id)")
                .param("key", key).param("id", asUuid(key)).query(PLACE_ROW).optional();
    }

    public List<Place> seasonal(int month, Long region, int limit) {
        return jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, s.note seasonal_note " + PLACES + FIRST_IMAGE
                        + " JOIN tripmind.place_seasons s ON s.place_id = p.id AND s.month = :month"
                        + " WHERE " + PUBLIC_PLACE + " AND p.kind = 'ATTRACTION'"
                        + " AND (CAST(:region AS bigint) IS NULL OR r.id = :region)"
                        + " ORDER BY (i.url IS NOT NULL) DESC, p.name, p.id LIMIT :limit")
                .param("month", month).param("limit", limit).param("region", region).query(PLACE_ROW).list();
    }

    public List<Feature> features(Long region) {
        return jdbc.sql("""
                SELECT f.id, f.slot, f.position, COALESCE(f.title_override, p.name, t.title) title,
                       CASE WHEN f.place_id IS NULL THEN 'TEMPLATE' ELSE 'PLACE' END target_type,
                       COALESCE(f.place_id, f.template_id) target_id
                FROM tripmind.home_features f
                LEFT JOIN tripmind.places p ON p.id = f.place_id AND p.status = 'PUBLISHED' AND p.kind = 'ATTRACTION'
                LEFT JOIN tripmind.place_categories c ON c.id = p.category_id AND c.is_active
                LEFT JOIN tripmind.itinerary_templates t ON t.id = f.template_id AND t.status = 'PUBLISHED'
                    AND t.published_at <= CURRENT_TIMESTAMP
                JOIN tripmind.regions r ON r.id = COALESCE(p.region_id, t.primary_region_id) AND r.is_active
                WHERE (t.id IS NOT NULL OR c.id IS NOT NULL)
                    AND (CAST(:region AS bigint) IS NULL OR r.id = :region) AND
                """ + ACTIVE_FEATURE + " ORDER BY f.slot, f.position, f.id LIMIT 24")
                .param("region", region).query((r,n) -> new Feature(uuid(r,"id"), r.getString("slot"),
                        r.getInt("position"), r.getString("title"), r.getString("target_type"), uuid(r,"target_id"))).list();
    }

    public List<Place> featuredPlaces(Long region, int limit) {
        return jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, NULL seasonal_note "
                        + PLACES + FIRST_IMAGE + " JOIN LATERAL (SELECT f.position FROM tripmind.home_features f"
                        + " WHERE f.place_id = p.id AND f.slot = 'FEATURED_PLACE' AND " + ACTIVE_FEATURE
                        + " ORDER BY f.position, f.id LIMIT 1) f ON true WHERE " + PUBLIC_PLACE
                        + " AND p.kind = 'ATTRACTION' AND (CAST(:region AS bigint) IS NULL OR r.id = :region)"
                        + " ORDER BY f.position, p.id LIMIT :limit")
                .param("region", region).param("limit", limit).query(PLACE_ROW).list();
    }

    public List<Place> recommendations(UUID userId, int limit) {
        return jdbc.sql("SELECT " + PLACE_FIELDS + ", i.url, i.alt_text, NULL seasonal_note " + PLACES + FIRST_IMAGE
                        + """
                        JOIN (
                            SELECT pi.place_id, count(*) matches
                            FROM tripmind.user_interests ui
                            JOIN tripmind.travel_interests ti ON ti.id = ui.interest_id AND ti.is_active
                            JOIN tripmind.place_interests pi ON pi.interest_id = ui.interest_id
                            WHERE ui.account_id = :user GROUP BY pi.place_id
                        ) matches ON matches.place_id = p.id
                        WHERE p.kind = 'ATTRACTION' AND
                        """ + PUBLIC_PLACE + " ORDER BY matches.matches DESC, p.name, p.id LIMIT :limit")
                .param("user", userId).param("limit", limit).query(PLACE_ROW).list();
    }

    public Page<Template> templates(Long region, String q, int page, int size) {
        var params = searchParams(region, q, page, size);
        String from = TEMPLATES + " WHERE " + PUBLIC_TEMPLATE + """
                 AND (CAST(:region AS bigint) IS NULL OR r.id = :region)
                 AND (:q = '' OR t.title ILIKE :pattern ESCAPE '!' OR r.name ILIKE :pattern ESCAPE '!')
                """;
        long total = jdbc.sql("SELECT count(*) " + from).params(params).query(Long.class).single();
        var items = jdbc.sql(TEMPLATE_SELECT + from + " ORDER BY t.published_at DESC, t.id LIMIT :size OFFSET :offset")
                .params(params).query(TEMPLATE_ROW).list();
        return Page.of(items, page, size, total);
    }

    public List<Template> curatedTemplates(Long region, int limit) {
        return jdbc.sql(TEMPLATE_SELECT + TEMPLATES
                        + " JOIN LATERAL (SELECT f.position FROM tripmind.home_features f WHERE f.template_id = t.id"
                        + " AND f.slot = 'FEATURED_TEMPLATE' AND " + ACTIVE_FEATURE
                        + " ORDER BY f.position, f.id LIMIT 1) f ON true WHERE " + PUBLIC_TEMPLATE
                        + " AND (CAST(:region AS bigint) IS NULL OR r.id = :region) ORDER BY f.position, t.id LIMIT :limit")
                .param("region",region).param("limit",limit).query(TEMPLATE_ROW).list();
    }

    public Optional<Template> template(String key) {
        return jdbc.sql(TEMPLATE_SELECT + TEMPLATES + " WHERE " + PUBLIC_TEMPLATE + " AND (t.id = :id OR t.slug = :key)")
                .param("id", asUuid(key)).param("key",key).query(TEMPLATE_ROW).optional();
    }

    public List<Day> templateDays(UUID templateId) {
        return jdbc.sql("""
                SELECT d.id, d.day_number, visible_region.id region_id,
                       CASE WHEN visible_region.id IS NOT NULL THEN d.time_zone END time_zone, d.title,
                       a.id AS activity_id, visible_place.id AS place_id, a.title AS activity_title, a.position,
                       a.starts_at, a.ends_at, a.notes
                FROM tripmind.template_days d
                LEFT JOIN tripmind.regions visible_region ON visible_region.id = d.region_id AND visible_region.is_active
                LEFT JOIN tripmind.template_activities a ON a.template_day_id = d.id
                LEFT JOIN tripmind.places visible_place ON visible_place.id = a.place_id
                    AND visible_place.status = 'PUBLISHED'
                    AND EXISTS (SELECT 1 FROM tripmind.regions rr WHERE rr.id = visible_place.region_id AND rr.is_active)
                    AND EXISTS (SELECT 1 FROM tripmind.place_categories cc WHERE cc.id = visible_place.category_id AND cc.is_active)
                WHERE d.template_id = :id ORDER BY d.day_number, a.position
                """).param("id",templateId).query(rs -> {
                    Map<UUID, Day> days = new LinkedHashMap<>();
                    while (rs.next()) {
                        UUID id = uuid(rs,"id");
                        Day day = days.get(id);
                        if (day == null) {
                            day = new Day(id, rs.getInt("day_number"), rs.getObject("region_id",Long.class),
                                    rs.getString("time_zone"), rs.getString("title"), new ArrayList<>());
                            days.put(id, day);
                        }
                        UUID activityId = uuid(rs,"activity_id");
                        if (activityId != null) day.activities().add(new Activity(activityId, uuid(rs,"place_id"),
                                rs.getString("activity_title"), rs.getInt("position"),
                                rs.getObject("starts_at", LocalTime.class), rs.getObject("ends_at", LocalTime.class),
                                rs.getString("notes")));
                    }
                    return List.copyOf(days.values());
                });
    }

    private static Map<String,Object> searchParams(Long region, String q, int page, int size) {
        Map<String,Object> params = new HashMap<>();
        params.put("region",region);
        params.put("q",q);
        params.put("pattern","%" + q.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%");
        params.put("offset",(long) page * size);
        params.put("size",size);
        return params;
    }

    private static UUID uuid(ResultSet row, String name) throws SQLException { return row.getObject(name, UUID.class); }

    private static UUID asUuid(String key) {
        try { return UUID.fromString(key); } catch (IllegalArgumentException ignored) { return null; }
    }
}
