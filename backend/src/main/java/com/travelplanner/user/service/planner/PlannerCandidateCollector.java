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

import java.text.Normalizer;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Component
public class PlannerCandidateCollector {
    static final int MIN_CANDIDATES = 12;
    static final int MAX_CANDIDATES = 70;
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
        int target = candidateTarget(prefs);
        int visit = switch (prefs.travelStyle()) { case RELAXED -> 75; case BALANCED -> 60; case PACKED -> 45; };
        var catalog = data.sql("""
                SELECT p.id, p.name, p.address, c.name category, p.latitude, p.longitude, CAST(p.visit_minutes AS integer) visit_minutes
                FROM tripmind.places p JOIN tripmind.place_categories c ON c.id=p.category_id AND c.kind=p.kind
                WHERE p.region_id=:region AND p.kind='ATTRACTION' AND p.status='PUBLISHED' AND c.is_active
                  AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL
                  AND (p.visit_minutes IS NULL OR p.visit_minutes BETWEEN 1 AND 540)
                ORDER BY (SELECT count(*) FROM tripmind.place_interests i WHERE i.place_id=p.id AND i.interest_id IN (:interests)) DESC,
                         p.popularity_score DESC, p.name, p.id LIMIT :max
                """).param("region", prefs.regionId()).param("max", target * 3)
                .param("interests", ids.isEmpty() ? List.of(-1L) : ids)
                .query((r, n) -> new Internal(r.getObject("id", UUID.class), r.getString("name"), r.getString("address"),
                        r.getString("category"), r.getBigDecimal("latitude").doubleValue(), r.getBigDecimal("longitude").doubleValue(),
                        r.getObject("visit_minutes", Integer.class))).list();
        for (var p : catalog) {
            if (!Coordinate.valid(p.latitude(), p.longitude()) || !seenNames.add(nameKey(p.name()))) continue;
            var view = new Candidate(results.size() + 1, p.name(), p.address(), "tripmind", p.category(),
                    p.latitude(), p.longitude(), null, p.id(), null);
            results.add(new Entry(view, p.id(), null, p.visitMinutes() == null ? visit : p.visitMinutes()));
            if (results.size() == target) break;
        }
        if (results.size() < target) {
            try {
                String searchArea = region.countryCode() == null ? region.name() : region.name() + ", " + region.countryCode();
                for (var p : places.search("", searchArea, "")) {
                    if (!"geoapify".equals(p.provider()) || !GeoapifyClient.validId(p.externalId()) || p.name() == null
                            || p.name().isBlank() || !Coordinate.valid(p.latitude(), p.longitude())
                            || !isTourismPlace(p)
                            || !seenNames.add(nameKey(p.name()))) continue;
                    var view = new Candidate(results.size() + 1, p.name(), p.address(), "geoapify", category(p),
                            p.latitude(), p.longitude(), p.attribution(), null, p.externalId());
                    results.add(new Entry(view, null, p, visit));
                    if (results.size() == target) break;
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

    private static boolean isTourismPlace(ExternalPlace place) {
        if (place.categories() == null || place.categories().isEmpty()) return false;
        return place.categories().stream().anyMatch(tag -> tag.equals("tourism.sights")
                || tag.startsWith("tourism.attraction") || tag.startsWith("tourism.museum")
                || tag.equals("museum") || tag.startsWith("natural.")
                || tag.equals("leisure.park") || tag.startsWith("leisure.nature_reserve")
                || tag.startsWith("entertainment."));
    }

    static int candidateTarget(Preferences prefs) {
        int days = (int) ChronoUnit.DAYS.between(prefs.startDate(), prefs.endDate()) + 1;
        int balanced = switch (days) {
            case 1 -> 16;
            case 2 -> 25;
            case 3 -> 34;
            case 4 -> 42;
            case 5 -> 50;
            case 6 -> 60;
            default -> 70;
        };
        return switch (prefs.travelStyle()) {
            case RELAXED -> Math.max(MIN_CANDIDATES, balanced - 4);
            case BALANCED -> balanced;
            case PACKED -> Math.min(MAX_CANDIDATES, balanced + 4);
        };
    }

    static int maximumSelectedStops(int days, com.travelplanner.user.dto.request.TripRequests.Style style) {
        int perDay = switch (style) { case RELAXED -> 3; case BALANCED -> 5; case PACKED -> 7; };
        return Math.max(1, days) * perDay;
    }

    static int defaultSelectedStops(int days, com.travelplanner.user.dto.request.TripRequests.Style style) {
        int perDay = switch (style) { case RELAXED -> 2; case BALANCED -> 3; case PACKED -> 5; };
        return Math.max(1, days) * perDay;
    }

    static String nameKey(String name) {
        if (name == null) return "";
        var normalized = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT).replace('đ', 'd');
        normalized = normalized.replaceAll("\\b(?:tour|tower)s?\\s+(?:north|south|east|west|nord|sud|est|ouest)(?:\\s+(?:of|de))?\\b", " ");
        normalized = normalized.replaceAll("\\b(?:north|south|east|west|nord|sud|est|ouest)\\s+(?:tour|tower)s?(?:\\s+(?:of|de))?\\b", " ");
        return normalized.replaceAll("[^\\p{Alnum}]+", " ").replaceAll("\\s+", " ").strip();
    }
}
