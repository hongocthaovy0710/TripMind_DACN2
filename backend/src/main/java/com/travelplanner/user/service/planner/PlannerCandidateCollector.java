package com.travelplanner.user.service.planner;

import com.travelplanner.user.dto.request.PlannerRequests.Preferences;
import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.dto.response.PlannerResponses.Candidate;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.TripDataRepository;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.PlaceProvider;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import org.springframework.stereotype.Component;

import java.util.*;

@Component
public class PlannerCandidateCollector {
    static final int MAX_CANDIDATES = 8;
    record Entry(Candidate view, UUID placeId, ExternalPlace external, int visitMinutes) {
        Coordinate coordinate() { return new Coordinate(view.latitude(), view.longitude()); }
    }
    record Prepared(Preferences preferences, List<String> interests, List<Entry> candidates, List<String> notices) {}
    private record Internal(UUID id, String name, String address, String category,
                            Double latitude, Double longitude, Integer visitMinutes) {}
    private record Region(String name, String countryCode) {}

    private final TripDataRepository data;
    private final PlaceProvider places;

    public PlannerCandidateCollector(TripDataRepository data, PlaceProvider places) {
        this.data = data;
        this.places = places;
    }

    public Prepared collect(Preferences prefs) {
        var region = data.sql("SELECT name, country_code FROM tripmind.regions WHERE id=:id AND is_active")
                .param("id", prefs.regionId()).query((r, n) -> new Region(r.getString(1), r.getString(2))).optional()
                .orElseThrow(() -> ApiException.validation("Điểm đến không còn khả dụng."));
        var ids = prefs.interestIds() == null ? List.<Long>of() : prefs.interestIds().stream().distinct().toList();
        var interestNames = ids.isEmpty() ? List.<String>of() : data.sql("""
                SELECT name FROM tripmind.travel_interests WHERE is_active AND id IN (:ids) ORDER BY name, id
                """).param("ids", ids).query(String.class).list();
        if (interestNames.size() != ids.size()) throw ApiException.validation("Một sở thích đã chọn không còn khả dụng.");

        var results = new ArrayList<Entry>();
        var seenNames = new HashSet<String>();
        var notices = new ArrayList<String>();
        int visit = switch (prefs.travelStyle()) { case RELAXED -> 75; case BALANCED -> 60; case PACKED -> 45; };
        var catalog = data.sql("""
                SELECT p.id, p.name, p.address, c.name category, p.latitude, p.longitude, CAST(p.visit_minutes AS integer) visit_minutes
                FROM tripmind.places p JOIN tripmind.place_categories c ON c.id=p.category_id AND c.kind=p.kind
                WHERE p.region_id=:region AND p.kind='ATTRACTION' AND p.status='PUBLISHED' AND c.is_active
                  AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL
                  AND (p.visit_minutes IS NULL OR p.visit_minutes BETWEEN 1 AND 540)
                ORDER BY (SELECT count(*) FROM tripmind.place_interests i WHERE i.place_id=p.id AND i.interest_id IN (:interests)) DESC,
                         p.popularity_score DESC, p.name, p.id LIMIT :max
                """).param("region", prefs.regionId()).param("max", MAX_CANDIDATES)
                .param("interests", ids.isEmpty() ? List.of(-1L) : ids)
                .query((r, n) -> new Internal(r.getObject("id", UUID.class), r.getString("name"), r.getString("address"),
                        r.getString("category"), r.getBigDecimal("latitude").doubleValue(), r.getBigDecimal("longitude").doubleValue(),
                        r.getObject("visit_minutes", Integer.class))).list();
        for (var p : catalog) {
            if (!Coordinate.valid(p.latitude(), p.longitude()) || !seenNames.add(nameKey(p.name()))) continue;
            var view = new Candidate(results.size() + 1, p.name(), p.address(), "tripmind", p.category(),
                    p.latitude(), p.longitude(), null);
            results.add(new Entry(view, p.id(), null, p.visitMinutes() == null ? visit : p.visitMinutes()));
        }
        if (results.size() < MAX_CANDIDATES && "VN".equalsIgnoreCase(region.countryCode())) {
            try {
                for (var p : places.search("", region.name(), "")) {
                    if (!"geoapify".equals(p.provider()) || !GeoapifyClient.validId(p.externalId()) || p.name() == null
                            || p.name().isBlank() || !Coordinate.valid(p.latitude(), p.longitude())
                            || !seenNames.add(nameKey(p.name()))) continue;
                    var view = new Candidate(results.size() + 1, p.name(), p.address(), "geoapify", category(p),
                            p.latitude(), p.longitude(), p.attribution());
                    results.add(new Entry(view, null, p, visit));
                    if (results.size() == MAX_CANDIDATES) break;
                }
            } catch (ApiException error) {
                if (!error.code().startsWith("GEOAPIFY_")) throw error;
                notices.add(error.getMessage());
            }
        }
        if (catalog.isEmpty()) notices.add("Danh mục TripMind tại khu vực này chưa có điểm tham quan đủ dữ liệu vị trí.");
        if (prefs.budgetAmount() != null)
            notices.add("Ngân sách là mục tiêu của chuyến đi. Tổng chi phí chưa được xác minh.");
        return new Prepared(prefs, interestNames, List.copyOf(results), List.copyOf(notices));
    }

    private static String category(ExternalPlace place) {
        if (place.categories().stream().anyMatch(tag -> tag.contains("museum"))) return "Bảo tàng";
        if (place.categories().stream().anyMatch(tag -> tag.startsWith("natural"))) return "Thiên nhiên";
        return "Điểm tham quan";
    }

    private static String nameKey(String name) { return name.strip().toLowerCase(Locale.ROOT); }
}
