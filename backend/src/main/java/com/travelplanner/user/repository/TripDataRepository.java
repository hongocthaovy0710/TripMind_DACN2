package com.travelplanner.user.repository;

import com.travelplanner.user.dto.response.CatalogResponses.Page;
import com.travelplanner.user.dto.response.TripResponses.*;
import com.travelplanner.user.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.*;

import static com.travelplanner.user.dto.response.TripResponses.money;

@Repository
public class TripDataRepository {
    private static final String DISPLAY = """
        CASE WHEN t.archived_at IS NOT NULL THEN 'ARCHIVED'
             WHEN t.status = 'PLANNED' AND t.start_date > t.start_today THEN 'UPCOMING'
             WHEN t.status = 'PLANNED' AND t.start_date <= t.start_today AND t.end_date >= t.end_today THEN 'IN_PROGRESS'
             ELSE t.status END
        """;
    private static final String TRIPS = """
        FROM (
          SELECT trip.*,
            (CURRENT_TIMESTAMP AT TIME ZONE COALESCE((SELECT d.time_zone FROM tripmind.trip_days d
                      WHERE d.trip_id=trip.id ORDER BY d.travel_date LIMIT 1),'Asia/Ho_Chi_Minh'))::date AS start_today,
            (CURRENT_TIMESTAMP AT TIME ZONE COALESCE((SELECT d.time_zone FROM tripmind.trip_days d
                      WHERE d.trip_id=trip.id ORDER BY d.travel_date DESC LIMIT 1),'Asia/Ho_Chi_Minh'))::date AS end_today
          FROM tripmind.trips trip
        ) t
        """;
    private static final String SUMMARY = """
        SELECT t.*, %s AS display_status,
           (SELECT count(*) FROM tripmind.itinerary_activities a WHERE a.trip_id=t.id) AS activity_count,
           CASE WHEN t.archived_at IS NULL AND t.status='PLANNED' AND t.start_date>t.start_today
                THEN t.start_date-t.start_today END AS days_until_departure,
           (SELECT string_agg(r.name, ', ' ORDER BY d.position)
              FROM tripmind.trip_destinations d JOIN tripmind.regions r ON r.id=d.region_id WHERE d.trip_id=t.id) AS destinations,
           (SELECT string_agg(DISTINCT c.name, ', ' ORDER BY c.name)
              FROM tripmind.trip_destinations d JOIN tripmind.regions r ON r.id=d.region_id
              JOIN tripmind.countries c ON c.code=r.country_code WHERE d.trip_id=t.id) AS countries,
           (SELECT count(*) FROM tripmind.itinerary_activities a
              WHERE a.trip_id=t.id AND a.status='DONE' AND num_nonnulls(a.place_id,a.external_place_id)>0) AS visited,
           (SELECT count(*) FROM tripmind.itinerary_activities a
              WHERE a.trip_id=t.id AND a.status<>'SKIPPED' AND num_nonnulls(a.place_id,a.external_place_id)>0) AS visitable,
           COALESCE(
             (SELECT i.url FROM tripmind.trip_saved_places sp JOIN tripmind.place_images i ON i.place_id=sp.place_id
              WHERE sp.trip_id=t.id ORDER BY sp.created_at, sp.place_id, i.position LIMIT 1),
             (SELECT i.url FROM tripmind.itinerary_activities a JOIN tripmind.place_images i ON i.place_id=a.place_id
              JOIN tripmind.trip_days d ON d.id=a.trip_day_id WHERE a.trip_id=t.id
              ORDER BY d.travel_date,a.position,i.position LIMIT 1),
             (SELECT cover_url FROM tripmind.itinerary_templates WHERE id=t.source_template_id AND status='PUBLISHED')
           ) AS cover_url
        """.formatted(DISPLAY) + TRIPS;
    private static final String OWNED = " WHERE t.owner_id=:owner AND t.deleted_at IS NULL ";
    private static final String VISITS = """
        WITH visits AS (
            SELECT DISTINCT ON (target, t.id)
                coalesce(a.place_id::text, x.provider || ':' || x.external_id) AS target,
                coalesce(p.name, x.name) AS name, coalesce(p.address, x.address) AS address,
                coalesce(c.name, r.country_code, to_jsonb(x)->>'country_code') AS country,
                CASE WHEN r.kind='LOCALITY' THEN r.name END AS city,
                coalesce(p.latitude,x.latitude) AS latitude, coalesce(p.longitude,x.longitude) AS longitude,
                t.id AS trip_id, t.title, d.travel_date
            FROM tripmind.trips t JOIN tripmind.itinerary_activities a ON a.trip_id=t.id
            JOIN tripmind.trip_days d ON d.id=a.trip_day_id
            LEFT JOIN tripmind.places p ON p.id=a.place_id
            LEFT JOIN tripmind.regions r ON r.id=p.region_id
            LEFT JOIN tripmind.trip_external_places x ON x.id=a.external_place_id AND x.trip_id=t.id
            LEFT JOIN tripmind.countries c ON c.code=coalesce(r.country_code, to_jsonb(x)->>'country_code')
            WHERE t.owner_id=:owner AND t.deleted_at IS NULL AND a.status='DONE'
                AND (p.id IS NOT NULL OR x.id IS NOT NULL)
            ORDER BY target, t.id, d.travel_date DESC, a.id
        )
        """;
    private final JdbcClient jdbc;

    public TripDataRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    public JdbcClient.StatementSpec sql(String sql) { return jdbc.sql(sql); }

    public boolean ready() {
        return sql("SELECT to_regclass('tripmind.trip_companions') IS NOT NULL").query(Boolean.class).single();
    }
    public boolean hasExternalCountry() {
        return sql("""
            SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
              WHERE attrelid=to_regclass('tripmind.trip_external_places') AND attname='country_code' AND NOT attisdropped)
            """).query(Boolean.class).single();
    }

    public boolean tripToolsAvailable() {
        return sql("""
                SELECT coalesce(has_table_privilege(to_regclass('tripmind.trip_expenses'),'SELECT'),false)
                   AND coalesce(has_table_privilege(to_regclass('tripmind.trip_packing_items'),'SELECT'),false)
                """).query(Boolean.class).single();
    }

    public Page<Summary> page(UUID owner, String q, String filter, String sort, int page, int size) {
        String pattern = "%" + q.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        String visibility = switch (filter) {
            case "ALL" -> "";
            case "ARCHIVED" -> " AND t.archived_at IS NOT NULL";
            case "ACTIVE" -> " AND t.archived_at IS NULL";
            case "PLANNING" -> " AND (" + DISPLAY + ") IN ('DRAFT','PLANNED')";
            case "COMPLETED" -> " AND t.status='COMPLETED'";
            default -> " AND (" + DISPLAY + ") = :filter";
        };
        String where = OWNED + visibility + "\n" + """
                AND (t.title ILIKE :pattern ESCAPE '!' OR EXISTS (
                    SELECT 1 FROM tripmind.trip_destinations d JOIN tripmind.regions r ON r.id=d.region_id
                    WHERE d.trip_id=t.id AND r.name ILIKE :pattern ESCAPE '!'))
                """;
        String order = switch (sort) {
            case "date" -> "t.start_date DESC, t.id";
            case "title" -> "lower(t.title), t.id";
            default -> "t.updated_at DESC, t.id";
        };
        var params = Map.of("owner", owner, "pattern", pattern, "filter", filter,
                "size", size, "offset", (long) page * size);
        var count = sql("SELECT count(*) " + TRIPS + where).params(params).query(Long.class).single();
        var items = sql(SUMMARY + where + " ORDER BY " + order + " LIMIT :size OFFSET :offset")
                .params(params).query((r, n) -> summary(r)).list();
        return Page.of(items, page, size, count);
    }

    public Details details(UUID owner, UUID id) {
        record Header(Summary trip, String party, String style, String transport, String notes, UUID template) {}
        var header = sql(SUMMARY + OWNED + " AND t.id=:id")
                .param("owner", owner).param("id", id)
                .query((r, n) -> new Header(summary(r), r.getString("party_type"), r.getString("travel_style"),
                        r.getString("transport_mode"), r.getString("notes"), uuid(r, "source_template_id")))
                .optional().orElseThrow(TripDataRepository::missing);
        var regions = sql("""
                SELECT r.id, r.name, r.time_zone FROM tripmind.trip_destinations d JOIN tripmind.regions r ON r.id=d.region_id
                WHERE d.trip_id=:id ORDER BY d.position
                """).param("id", id).query(REGION).list();
        var interests = sql("""
                SELECT i.id, i.name FROM tripmind.trip_interests x JOIN tripmind.travel_interests i ON i.id=x.interest_id
                WHERE x.trip_id=:id ORDER BY i.name, i.id
                """).param("id", id).query((r, n) -> new Option(r.getLong(1), r.getString(2))).list();
        var companions = sql("SELECT position, name FROM tripmind.trip_companions WHERE trip_id=:id ORDER BY position")
                .param("id", id).query((r,n) -> new Companion(r.getInt(1), r.getString(2))).list();
        Map<UUID, Day> days = new LinkedHashMap<>();
        sql("SELECT * FROM tripmind.trip_days WHERE trip_id=:id ORDER BY travel_date").param("id", id)
                .query((r,n) -> new Day(uuid(r, "id"), r.getLong("region_id"), r.getObject("travel_date", LocalDate.class),
                        r.getString("time_zone"), r.getString("title"), new ArrayList<>())).list()
                .forEach(day -> days.put(day.id(), day));
        sql("""
                SELECT a.*, x.external_id AS provider_id,
                    CAST(to_jsonb(a)->>'visited_at' AS timestamptz) AS visit_stamp,
                    COALESCE(p.name, x.name) AS place_name,
                    COALESCE(p.address, x.address) AS place_address,
                    COALESCE(p.latitude, x.latitude) AS latitude,
                    COALESCE(p.longitude, x.longitude) AS longitude,
                    image.url AS image_url, image.alt_text AS image_alt,
                    EXISTS(SELECT 1 FROM tripmind.itinerary_activities b
                       WHERE b.trip_day_id=a.trip_day_id AND b.id<>a.id
                         AND b.status<>'SKIPPED' AND a.status<>'SKIPPED'
                         AND a.starts_at<b.ends_at AND b.starts_at<a.ends_at) AS overlaps
                FROM tripmind.itinerary_activities a LEFT JOIN tripmind.places p ON p.id=a.place_id
                LEFT JOIN tripmind.trip_external_places x ON x.id=a.external_place_id
                LEFT JOIN LATERAL (
                    SELECT i.url, i.alt_text FROM tripmind.place_images i
                    WHERE i.place_id=p.id ORDER BY i.position, i.id LIMIT 1
                ) image ON true
                WHERE a.trip_id=:id ORDER BY a.trip_day_id, a.position
                """).param("id",id).query((r,n) -> Map.entry(uuid(r,"trip_day_id"), activity(r))).list()
                .forEach(entry -> days.get(entry.getKey()).activities().add(entry.getValue()));
        var saved = sql("""
                SELECT p.id, 'tripmind' AS provider, NULL AS external_id, p.name, r.name AS region, p.address,
                    p.latitude, p.longitude,
                    (SELECT url FROM tripmind.place_images i WHERE i.place_id=p.id ORDER BY position LIMIT 1) AS image_url,
                    NULL AS attribution, NULL AS attribution_url
                FROM tripmind.trip_saved_places s JOIN tripmind.places p ON p.id=s.place_id
                JOIN tripmind.regions r ON r.id=p.region_id WHERE s.trip_id=:id AND p.status='PUBLISHED' AND r.is_active
                 AND EXISTS (SELECT 1 FROM tripmind.place_categories c WHERE c.id=p.category_id AND c.is_active)
                UNION ALL
                SELECT id, provider, external_id, name, region, address, latitude, longitude, NULL, attribution, attribution_url
                FROM tripmind.trip_external_places WHERE trip_id=:id AND is_saved
                ORDER BY name, id
                """).param("id", id).query((r, n) -> new SavedPlace(uuid(r, "id"), r.getString("provider"),
                        r.getString("external_id"), r.getString("name"), r.getString("region"), r.getString("address"),
                        r.getObject("latitude", Double.class), r.getObject("longitude", Double.class),
                        r.getString("image_url"), r.getString("attribution"), r.getString("attribution_url"))).list();
        return new Details(header.trip(), header.party(), companions, regions, interests, header.style(), header.transport(),
                header.notes(), header.template(), List.copyOf(days.values()), saved, tripToolsAvailable());
    }

    public Statistics statistics(UUID owner, Long favorites) {
        return sql("""
            WITH owned AS (
                SELECT id,status FROM tripmind.trips WHERE owner_id=:owner AND deleted_at IS NULL
            ), visits AS (
                SELECT coalesce(a.place_id::text,'geoapify:' || x.external_id) AS target,
                       coalesce(r.country_code,to_jsonb(x)->>'country_code') AS country,
                       CASE WHEN r.kind='LOCALITY' THEN r.id END AS city
                FROM owned t JOIN tripmind.itinerary_activities a ON a.trip_id=t.id
                LEFT JOIN tripmind.places p ON p.id=a.place_id
                LEFT JOIN tripmind.regions r ON r.id=p.region_id
                LEFT JOIN tripmind.trip_external_places x ON x.id=a.external_place_id
                WHERE a.status='DONE'
            )
            SELECT (SELECT count(*) FROM owned),(SELECT count(*) FROM owned WHERE status='COMPLETED'),
                   count(DISTINCT country),count(DISTINCT target),count(DISTINCT city),
                   (SELECT count(DISTINCT a.trip_id) FROM tripmind.itinerary_activities a JOIN owned t ON t.id=a.trip_id WHERE a.source='AI'),
                   (SELECT count(DISTINCT d.travel_date) FROM tripmind.trip_days d JOIN owned t ON t.id=d.trip_id WHERE t.status='COMPLETED')
            FROM visits
            """).param("owner", owner).query((r,n) -> new Statistics(r.getLong(1),r.getLong(2),
                r.getLong(3),r.getLong(4),favorites,r.getLong(5),r.getLong(6),r.getLong(7))).single();
    }

    public TravelMap travelMap(UUID owner, int page) {
        record Totals(long places, List<String> countries, List<String> cities) {}
        var totals = sql(VISITS + """
                SELECT count(DISTINCT target), array_agg(DISTINCT country ORDER BY country) FILTER (WHERE country IS NOT NULL),
                    array_agg(DISTINCT city ORDER BY city) FILTER (WHERE city IS NOT NULL)
                FROM visits
                """).param("owner",owner).query((r,n) -> new Totals(r.getLong(1), labels(r,2), labels(r,3))).single();
        int size = 20;
        Map<String,VisitedPlace> places = new LinkedHashMap<>();
        sql(VISITS + """
                , selected AS (
                    SELECT target, max(travel_date) AS latest FROM visits GROUP BY target
                    ORDER BY latest DESC, target LIMIT :size OFFSET :offset
                )
                SELECT v.* FROM visits v JOIN selected s ON s.target=v.target
                ORDER BY s.latest DESC, s.target, v.travel_date DESC, v.trip_id
                """).param("owner",owner).param("size",size).param("offset",page * size).query((r,n) -> {
            var id = r.getString("target");
            var place = places.get(id);
            if (place == null) {
                place = new VisitedPlace(id,r.getString("name"),r.getString("address"),r.getString("country"),r.getString("city"),
                        r.getObject("latitude",Double.class),r.getObject("longitude",Double.class),new ArrayList<>());
                places.put(id,place);
            }
            place.trips().add(new VisitedTrip(uuid(r,"trip_id"),r.getString("title"),r.getObject("travel_date",LocalDate.class)));
            return id;
        }).list();
        return new TravelMap(totals.countries(),totals.cities(),Page.of(List.copyOf(places.values()),page,size,totals.places()));
    }

    private static List<String> labels(ResultSet rows, int column) throws SQLException {
        var array = rows.getArray(column);
        if (array == null) return List.of();
        try {
            return List.of((String[]) array.getArray());
        } finally {
            array.free();
        }
    }

    public List<Region> regions(Collection<Long> ids) {
        if (ids.isEmpty()) return List.of();
        var found = new HashMap<Long, Region>();
        sql("SELECT id, name, time_zone FROM tripmind.regions WHERE is_active AND id IN (:ids)")
                .param("ids", ids).query(REGION).list().forEach(region -> found.put(region.id(), region));
        return ids.stream().map(id -> Optional.ofNullable(found.get(id))
                .orElseThrow(() -> ApiException.validation("Khu vực đã chọn không còn khả dụng."))).toList();
    }

    public static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "TRIP_NOT_FOUND", "Không tìm thấy chuyến đi hoặc mục lịch trình.");
    }

    private static final RowMapper<Region> REGION = (r,n) -> new Region(r.getLong(1),r.getString(2),r.getString(3));

    private static Summary summary(ResultSet r) throws SQLException {
        return new Summary(uuid(r,"id"), r.getString("title"),
                r.getObject("start_date",LocalDate.class), r.getObject("end_date",LocalDate.class), r.getInt("party_size"),
                r.getString("status"), r.getObject("archived_at") != null, money(r.getBigDecimal("budget_amount")),
                r.getString("currency_code"), r.getString("display_status"), r.getString("destinations"),
                r.getString("cover_url"), r.getLong("version"), r.getString("countries"),
                r.getInt("visited"), r.getInt("visitable"), r.getInt("activity_count"),
                r.getObject("days_until_departure",Integer.class));
    }

    private static Activity activity(ResultSet r) throws SQLException {
        return new Activity(uuid(r,"id"), uuid(r,"place_id"), uuid(r,"external_place_id"), r.getString("place_name"),
                r.getString("source"), r.getString("title"), r.getInt("position"),
                r.getObject("starts_at",LocalTime.class), r.getObject("ends_at",LocalTime.class),
                r.getObject("duration_minutes",Integer.class), r.getObject("travel_minutes",Integer.class),
                r.getString("transport_mode"), money(r.getBigDecimal("estimated_cost")), r.getString("currency_code"),
                r.getString("notes"), r.getString("status"), r.getBoolean("overlaps"),
                r.getObject("latitude",Double.class), r.getObject("longitude",Double.class),
                r.getString("image_url"), r.getString("image_alt"), r.getString("provider_id"),
                r.getObject("visit_stamp", OffsetDateTime.class), r.getString("place_address"));
    }

    private static UUID uuid(ResultSet r, String name) throws SQLException {
        return r.getObject(name, UUID.class);
    }
}
