package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.TripResponses.Statistics;
import com.travelplanner.user.exception.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@Service
public class CrmReadService {
    private static final Logger LOG = LoggerFactory.getLogger(CrmReadService.class);
    private static final ZoneId REPORT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String TRIP_SCOPE = """
            FROM tripmind.trips t JOIN tripmind.accounts a ON a.id = t.owner_id AND a.role = 'USER'
            WHERE t.deleted_at IS NULL
            """;
    private static final String DISPLAY_STATUS = """
            CASE WHEN t.archived_at IS NOT NULL THEN 'ARCHIVED'
                 WHEN t.status = 'PLANNED' AND t.start_date > today.start_today THEN 'UPCOMING'
                 WHEN t.status = 'PLANNED' AND t.start_date <= today.start_today AND t.end_date >= today.end_today
                     THEN 'IN_PROGRESS'
                 ELSE t.status END
            """;
    private static final String TRIP_TODAY = """
            CROSS JOIN LATERAL (
                SELECT (CURRENT_TIMESTAMP AT TIME ZONE coalesce((
                           SELECT d.time_zone FROM tripmind.trip_days d WHERE d.trip_id = t.id
                           ORDER BY d.travel_date LIMIT 1), 'Asia/Ho_Chi_Minh'))::date AS start_today,
                       (CURRENT_TIMESTAMP AT TIME ZONE coalesce((
                           SELECT d.time_zone FROM tripmind.trip_days d WHERE d.trip_id = t.id
                           ORDER BY d.travel_date DESC LIMIT 1), 'Asia/Ho_Chi_Minh'))::date AS end_today
            ) today
            """;
    private static final String PAGE_FILTER = """
            AND t.owner_id = :owner
            AND (CAST(:status AS text) IS NULL OR t.status = :status)
            AND (CAST(:fromDate AS date) IS NULL OR t.start_date >= :fromDate)
            AND (CAST(:toDate AS date) IS NULL OR t.start_date <= :toDate)
            """;

    private final CrmStorage storage;
    private final FavoriteService favorites;
    private final TripService trips;

    public CrmReadService(CrmStorage storage, FavoriteService favorites, TripService trips) {
        this.storage = storage;
        this.favorites = favorites;
        this.trips = trips;
    }

    public enum TripStatus { DRAFT, PLANNED, IN_PROGRESS, COMPLETED, CANCELLED }
    public enum Sort { NEWEST, OLDEST }
    private enum DestinationGroup { COUNTRY, REGION, CITY }
    public record Customer(UUID id, String displayName, String status, OffsetDateTime registeredAt,
                           OffsetDateTime profileUpdatedAt, OffsetDateTime emailVerifiedAt, String maskedPhone,
                           String residence, String preferredLanguage, OffsetDateTime lastActiveAt) {}
    public record Contact(UUID id, String email, String phoneNumber, boolean phoneVerified) {}
    public record CustomerOverview(Customer customer, List<String> interests, TripTotals trips, Statistics travelHistory,
                                   List<Rank> visitedDestinations, List<Rank> travelStyles,
                                   List<Rank> completedTripMonths, ReviewTotals reviews, List<Money> plannedBudgets) {}
    public record TripTotals(long total, long completed, long inProgress, long upcoming, long draft,
                             long planned, long cancelled, long archived, long withSavedAiActivities) {}
    public record TripItem(UUID id, String title, String status, String displayStatus, LocalDate startDate, LocalDate endDate,
                           int days, int partySize, List<String> regions, List<String> countries, long activities,
                           long visited, long visitable, Integer completionPercent, String origin,
                           BigDecimal plannedBudget, String currencyCode, OffsetDateTime createdAt) {}
    public record TripPage(List<TripItem> items, int page, int size, long totalElements) {}
    public record CustomerTotals(long total, long active, long registeredToday, long registeredLast7Days,
                                 long registeredLast30Days, Long recentActive) {}
    public record ConsentTotals(long customerCareOptIn, long serviceNoticeOptIn, long eligibleCustomerCare,
                                long eligibleServiceNotice) {}
    public record ReviewTotals(long total, long approved, long pending, long rejected, long withdrawn, BigDecimal averageRating) {}
    public record EmailTotals(long queued, long acceptedBySmtp, long failed, long pending, long processing,
                              long skipped, long unknown) {}
    public record Rank(String key, String name, long count) {}
    public record Signup(LocalDate date, long registrations) {}
    public record Money(String currencyCode, BigDecimal plannedBudget, long tripsWithBudget) {}
    public record Dashboard(LocalDate from, LocalDate to, String timeZone, CustomerTotals customers,
                            List<Signup> signupGrowth, ConsentTotals consent, TripTotals trips, long visitedActivities,
                            Long favorites, List<Rank> popularCountries, List<Rank> popularRegions,
                            List<Rank> popularCities, List<Rank> popularVisitedPlaces,
                            ReviewTotals reviews, List<Rank> topReviewedPlacesLifetime, EmailTotals email,
                            List<Money> plannedBudgets, boolean crmSchemaAvailable) {}

    private record Period(LocalDate from, LocalDate to) {
        OffsetDateTime start() { return from.atStartOfDay(REPORT_ZONE).toOffsetDateTime(); }
        OffsetDateTime end() { return to.plusDays(1).atStartOfDay(REPORT_ZONE).toOffsetDateTime(); }
    }

    @Transactional(readOnly = true)
    public CustomerOverview customer(UUID id) {
        var customer = storage.database().sql("""
                SELECT a.id, p.display_name, a.status, a.created_at, p.updated_at, a.email_verified_at,
                       CASE WHEN to_jsonb(p)->>'phone_number' IS NOT NULL
                            THEN '••••' || right(to_jsonb(p)->>'phone_number', 4) END,
                       to_jsonb(p)->>'residence', to_jsonb(p)->>'preferred_language'
                FROM tripmind.accounts a LEFT JOIN tripmind.user_profiles p ON p.account_id = a.id
                WHERE a.id = :id AND a.role = 'USER'
                """).param("id", id).query((r,n) -> new Customer(r.getObject(1, UUID.class), r.getString(2),
                r.getString(3), time(r,4), time(r,5), time(r,6), r.getString(7), r.getString(8), r.getString(9), null))
                .optional().orElseThrow(CrmReadService::missingCustomer);
        var interests = storage.database().sql("""
                SELECT i.name FROM tripmind.user_interests u JOIN tripmind.travel_interests i ON i.id = u.interest_id
                WHERE u.account_id = :id ORDER BY i.name, i.id
                """).param("id", id).query(String.class).list();
        var styles = scoped("""
                SELECT t.travel_style, t.travel_style, count(*) %s
                AND t.travel_style IS NOT NULL GROUP BY t.travel_style ORDER BY count(*) DESC, t.travel_style
                """.formatted(TRIP_SCOPE), id, null).query(CrmReadService::rank).list();
        var months = scoped("""
                SELECT month::text, 'Tháng ' || month, count(*)
                FROM (SELECT extract(month FROM t.start_date)::int AS month %s
                      AND t.owner_id = :owner AND t.status = 'COMPLETED') completed
                GROUP BY month ORDER BY count(*) DESC, month
                """.formatted(TRIP_SCOPE), id, null).query(CrmReadService::rank).list();
        return new CustomerOverview(customer, interests, tripTotals(id, null), trips.statistics(id, favorites.count(id)),
                visitedDestinations(id, null), styles, months, storage.available() ? reviews(id, null) : null, budgets(id, null));
    }

    @Transactional(readOnly = true)
    public Contact contact(UUID id, String actor) {
        var contact = storage.database().sql("""
                SELECT a.id, a.email, to_jsonb(p)->>'phone_number'
                FROM tripmind.accounts a LEFT JOIN tripmind.user_profiles p ON p.account_id = a.id
                WHERE a.id = :id AND a.role = 'USER'
                """).param("id", id).query((r,n) -> new Contact(r.getObject(1, UUID.class), r.getString(2),
                        r.getString(3), false)).optional().orElseThrow(CrmReadService::missingCustomer);
        LOG.info("CRM contact accessed (actor={}, customerId={})", actor, id);
        return contact;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public TripPage trips(UUID id, int page, int size, TripStatus status, Sort sort, LocalDate from, LocalDate to) {
        if (page < 0 || page > 10000 || size < 1 || size > 100) throw ApiException.validation("Phân trang ngoài phạm vi.");
        validateDates(from, to);
        requireCustomer(id);
        var total = tripQuery("SELECT count(*) " + TRIP_SCOPE + PAGE_FILTER, id, status, from, to).query(Long.class).single();
        String order = sort == Sort.OLDEST ? "t.start_date ASC, t.id" : "t.start_date DESC, t.id";
        var rows = tripQuery("""
                WITH selected AS (
                    SELECT t.* %s %s ORDER BY %s LIMIT :size OFFSET :offset
                ), activity AS (
                    SELECT a.trip_id, count(*) AS total,
                        count(*) FILTER (WHERE a.status = 'DONE' AND num_nonnulls(a.place_id, a.external_place_id) > 0) AS visited,
                        count(*) FILTER (WHERE a.status <> 'SKIPPED' AND num_nonnulls(a.place_id, a.external_place_id) > 0) AS visitable,
                        bool_or(a.source = 'AI') AS ai, bool_or(a.source = 'TEMPLATE') AS template
                    FROM tripmind.itinerary_activities a JOIN selected s ON s.id = a.trip_id GROUP BY a.trip_id
                ), destination AS (
                    SELECT d.trip_id, array_agg(r.name ORDER BY d.position) AS regions,
                        array_agg(DISTINCT c.name ORDER BY c.name) AS countries
                    FROM tripmind.trip_destinations d JOIN selected s ON s.id = d.trip_id
                    JOIN tripmind.regions r ON r.id = d.region_id JOIN tripmind.countries c ON c.code = r.country_code
                    GROUP BY d.trip_id
                )
                SELECT t.*, %s AS display_status, d.regions, d.countries,
                       coalesce(a.total, 0) AS activities, coalesce(a.visited, 0) AS visited,
                       coalesce(a.visitable, 0) AS visitable,
                       CASE WHEN a.ai THEN 'AI' WHEN a.template OR t.source_template_id IS NOT NULL THEN 'TEMPLATE'
                            ELSE 'MANUAL' END AS origin
                FROM selected t
                LEFT JOIN activity a ON a.trip_id = t.id LEFT JOIN destination d ON d.trip_id = t.id
                %s ORDER BY %s
                """.formatted(TRIP_SCOPE, PAGE_FILTER, order, DISPLAY_STATUS, TRIP_TODAY, order), id, status, from, to)
                .param("size", size).param("offset", (long) page * size).query(CrmReadService::tripItem).list();
        return new TripPage(rows, page, size, total);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Dashboard dashboard(LocalDate from, LocalDate to) {
        var today = LocalDate.now(REPORT_ZONE);
        LocalDate last = to == null ? today : to;
        var period = new Period(from == null ? last.minusDays(29) : from, last);
        validateDates(period.from(), period.to());
        if (period.from().plusDays(365).isBefore(period.to())) throw ApiException.validation("Chọn khoảng tối đa 366 ngày.");
        boolean crmReady = storage.available();
        var jdbc = storage.database();
        var customers = jdbc.sql("""
                SELECT count(*), count(*) FILTER (WHERE status = 'ACTIVE'),
                       count(*) FILTER (WHERE created_at >= :today AND created_at < :tomorrow),
                       count(*) FILTER (WHERE created_at >= :week AND created_at < :tomorrow),
                       count(*) FILTER (WHERE created_at >= :month AND created_at < :tomorrow)
                FROM tripmind.accounts WHERE role = 'USER'
                """).param("today", today.atStartOfDay(REPORT_ZONE).toOffsetDateTime())
                .param("tomorrow", today.plusDays(1).atStartOfDay(REPORT_ZONE).toOffsetDateTime())
                .param("week", today.minusDays(6).atStartOfDay(REPORT_ZONE).toOffsetDateTime())
                .param("month", today.minusDays(29).atStartOfDay(REPORT_ZONE).toOffsetDateTime())
                .query((r,n) -> new CustomerTotals(r.getLong(1), r.getLong(2), r.getLong(3), r.getLong(4), r.getLong(5), null)).single();
        var growth = bounds("""
                WITH registrations AS (
                    SELECT (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS total
                    FROM tripmind.accounts WHERE role = 'USER' AND created_at >= :start AND created_at < :end GROUP BY 1
                )
                SELECT calendar.day::date, coalesce(r.total, 0)
                FROM generate_series(CAST(:fromDate AS date)::timestamp,
                                     CAST(:toDate AS date)::timestamp, INTERVAL '1 day') AS calendar(day)
                LEFT JOIN registrations r ON r.day = calendar.day::date ORDER BY calendar.day
                """, period).param("fromDate", period.from()).param("toDate", period.to())
                .query((r,n) -> new Signup(r.getObject(1, LocalDate.class), r.getLong(2))).list();
        long visits = bounds("""
                SELECT count(*) FROM tripmind.itinerary_activities a
                JOIN tripmind.trips t ON t.id = a.trip_id AND t.deleted_at IS NULL
                JOIN tripmind.accounts u ON u.id = t.owner_id AND u.role = 'USER'
                WHERE a.status = 'DONE' AND a.visited_at >= :start AND a.visited_at < :end
                """, period).query(Long.class).single();
        Long favoriteCount = crmReady ? bounds("SELECT tripmind.crm_favorite_total(:start, :end)", period)
                .query(Long.class).single() : null;
        return new Dashboard(period.from(), period.to(), REPORT_ZONE.getId(), customers, growth,
                crmReady ? consent() : null, tripTotals(null, period), visits, favoriteCount,
                popular(period, DestinationGroup.COUNTRY), popular(period, DestinationGroup.REGION),
                popular(period, DestinationGroup.CITY), visitedDestinations(null, period),
                crmReady ? reviews(null, period) : null,
                jdbc.sql("""
                        SELECT p.id::text, p.name, s.review_count FROM tripmind.place_review_stats s
                        JOIN tripmind.places p ON p.id = s.place_id ORDER BY s.review_count DESC, p.id LIMIT 10
                        """).query(CrmReadService::rank).list(), crmReady ? email(period) : null, budgets(null, period), crmReady);
    }

    private TripTotals tripTotals(UUID owner, Period period) {
        String sql = """
                WITH selected AS (SELECT t.* %s %s)
                SELECT count(*), count(*) FILTER (WHERE t.status = 'COMPLETED'),
                       count(*) FILTER (WHERE (%s) = 'IN_PROGRESS'), count(*) FILTER (WHERE (%s) = 'UPCOMING'),
                       count(*) FILTER (WHERE t.status = 'DRAFT'), count(*) FILTER (WHERE t.status = 'PLANNED'),
                       count(*) FILTER (WHERE t.status = 'CANCELLED'), count(*) FILTER (WHERE t.archived_at IS NOT NULL),
                       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM tripmind.itinerary_activities a
                                            WHERE a.trip_id = t.id AND a.source = 'AI'))
                FROM selected t %s
                """.formatted(TRIP_SCOPE, scope(owner, period), DISPLAY_STATUS, DISPLAY_STATUS, TRIP_TODAY);
        return scoped(sql, owner, period).query((r,n) -> new TripTotals(r.getLong(1), r.getLong(2), r.getLong(3),
                r.getLong(4), r.getLong(5), r.getLong(6), r.getLong(7), r.getLong(8), r.getLong(9))).single();
    }

    private List<Money> budgets(UUID owner, Period period) {
        String sql = """
                SELECT t.currency_code, sum(t.budget_amount), count(*) %s %s
                AND t.budget_amount IS NOT NULL GROUP BY t.currency_code ORDER BY t.currency_code
                """.formatted(TRIP_SCOPE, scope(owner, period));
        return scoped(sql, owner, period).query((r,n) -> new Money(r.getString(1), r.getBigDecimal(2), r.getLong(3))).list();
    }

    private List<Rank> popular(Period period, DestinationGroup dimension) {
        String group = dimension == DestinationGroup.COUNTRY ? "c.code, c.name" : "r.id::text, r.name";
        String filter = dimension == DestinationGroup.CITY ? "AND r.kind = 'LOCALITY'" : "";
        return bounds("""
                SELECT %s, count(DISTINCT t.id)
                FROM tripmind.trips t JOIN tripmind.accounts a ON a.id = t.owner_id AND a.role = 'USER'
                JOIN tripmind.trip_destinations d ON d.trip_id = t.id JOIN tripmind.regions r ON r.id = d.region_id
                JOIN tripmind.countries c ON c.code = r.country_code
                WHERE t.deleted_at IS NULL AND t.created_at >= :start AND t.created_at < :end %s
                GROUP BY %s ORDER BY count(DISTINCT t.id) DESC, 1 LIMIT 10
                """.formatted(group, filter, group), period).query(CrmReadService::rank).list();
    }

    private List<Rank> visitedDestinations(UUID owner, Period period) {
        String filter = owner == null ? "AND a.visited_at >= :start AND a.visited_at < :end"
                : "AND t.owner_id = :owner";
        return scoped("""
                WITH visits AS (
                    SELECT coalesce(a.place_id::text, 'geoapify:' || x.external_id) AS target,
                           coalesce(p.name, x.name) AS name
                    FROM tripmind.trips t JOIN tripmind.itinerary_activities a ON a.trip_id = t.id
                    JOIN tripmind.accounts u ON u.id = t.owner_id AND u.role = 'USER'
                    LEFT JOIN tripmind.places p ON p.id = a.place_id
                    LEFT JOIN tripmind.trip_external_places x ON x.id = a.external_place_id
                    WHERE t.deleted_at IS NULL AND a.status = 'DONE' %s
                )
                SELECT target, min(name), count(*) FROM visits WHERE target IS NOT NULL
                GROUP BY target ORDER BY count(*) DESC, target LIMIT 10
                """.formatted(filter), owner, period).query(CrmReadService::rank).list();
    }

    private ConsentTotals consent() {
        return storage.database().sql("""
                SELECT count(*) FILTER (WHERE n.crm_customer_care_enabled),
                       count(*) FILTER (WHERE n.crm_service_notice_enabled),
                       count(*) FILTER (WHERE n.crm_customer_care_enabled AND a.status = 'ACTIVE' AND a.email_verified_at IS NOT NULL),
                       count(*) FILTER (WHERE n.crm_service_notice_enabled AND a.status = 'ACTIVE' AND a.email_verified_at IS NOT NULL)
                FROM tripmind.notification_preferences n JOIN tripmind.accounts a ON a.id = n.account_id AND a.role = 'USER'
                """).query((r,n) -> new ConsentTotals(r.getLong(1), r.getLong(2), r.getLong(3), r.getLong(4))).single();
    }

    private ReviewTotals reviews(UUID id, Period period) {
        String bounds = period == null ? "'-infinity'::timestamptz, 'infinity'::timestamptz" : ":start, :end";
        var sql = storage.database().sql("SELECT * FROM tripmind.crm_review_summary(CAST(:id AS uuid), " + bounds + ")")
                .param("id", id);
        if (period != null) sql.param("start", period.start()).param("end", period.end());
        return sql.query((r,n) -> new ReviewTotals(r.getLong(1), r.getLong(2), r.getLong(3), r.getLong(4),
                r.getLong(5), r.getBigDecimal(6))).single();
    }

    private EmailTotals email(Period period) {
        return bounds("""
                SELECT count(*), count(*) FILTER (WHERE status = 'SENT'), count(*) FILTER (WHERE status = 'FAILED'),
                       count(*) FILTER (WHERE status = 'PENDING'), count(*) FILTER (WHERE status = 'PROCESSING'),
                       count(*) FILTER (WHERE status IN ('CANCELLED', 'EXPIRED')), count(*) FILTER (WHERE status = 'UNKNOWN')
                FROM tripmind.email_outbox WHERE crm_check_id IS NOT NULL AND created_at >= :start AND created_at < :end
                """, period).query((r,n) -> new EmailTotals(r.getLong(1), r.getLong(2), r.getLong(3), r.getLong(4),
                r.getLong(5), r.getLong(6), r.getLong(7))).single();
    }

    private void requireCustomer(UUID id) {
        if (!storage.database().sql("SELECT EXISTS (SELECT 1 FROM tripmind.accounts WHERE id = :id AND role = 'USER')")
                .param("id", id).query(Boolean.class).single()) throw missingCustomer();
    }

    private JdbcClient.StatementSpec tripQuery(String sql, UUID id, TripStatus status, LocalDate from, LocalDate to) {
        return storage.database().sql(sql).param("owner", id).param("status", status == null ? null : status.name())
                .param("fromDate", from).param("toDate", to);
    }

    private JdbcClient.StatementSpec bounds(String sql, Period period) {
        return storage.database().sql(sql).param("start", period.start()).param("end", period.end());
    }

    private JdbcClient.StatementSpec scoped(String sql, UUID owner, Period period) {
        var spec = period == null ? storage.database().sql(sql) : bounds(sql, period);
        return owner == null ? spec : spec.param("owner", owner);
    }

    private static String scope(UUID owner, Period period) {
        return (owner == null ? "" : " AND t.owner_id = :owner")
                + (period == null ? "" : " AND t.created_at >= :start AND t.created_at < :end");
    }

    private static TripItem tripItem(ResultSet r, int index) throws SQLException {
        var start = r.getObject("start_date", LocalDate.class);
        var end = r.getObject("end_date", LocalDate.class);
        long visited = r.getLong("visited");
        long visitable = r.getLong("visitable");
        return new TripItem(r.getObject("id", UUID.class), r.getString("title"), r.getString("status"),
                r.getString("display_status"), start, end, Math.toIntExact(end.toEpochDay() - start.toEpochDay() + 1),
                r.getInt("party_size"), strings(r, "regions"), strings(r, "countries"), r.getLong("activities"),
                visited, visitable, visitable == 0 ? null : (int) Math.round(100.0 * visited / visitable), r.getString("origin"),
                r.getBigDecimal("budget_amount"), r.getString("currency_code"), r.getObject("created_at", OffsetDateTime.class));
    }

    private static List<String> strings(ResultSet row, String column) throws SQLException {
        var value = row.getArray(column);
        return value == null ? List.of() : List.of((String[]) value.getArray());
    }

    private static Rank rank(ResultSet row, int index) throws SQLException {
        return new Rank(row.getString(1), row.getString(2), row.getLong(3));
    }

    private static OffsetDateTime time(ResultSet row, int column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class);
    }

    private static void validateDates(LocalDate from, LocalDate to) {
        if ((from != null && (from.getYear() < 1900 || from.getYear() > 3000))
                || (to != null && (to.getYear() < 1900 || to.getYear() > 3000))
                || (from != null && to != null && from.isAfter(to))) {
            throw ApiException.validation("Khoảng ngày không hợp lệ.");
        }
    }

    private static ApiException missingCustomer() {
        return new ApiException(HttpStatus.NOT_FOUND, "CRM_CUSTOMER_NOT_FOUND", "Không tìm thấy khách hàng.");
    }
}
