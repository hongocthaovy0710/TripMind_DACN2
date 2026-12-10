package com.travelplanner.user.dto.response;

import java.time.Instant;
import java.time.LocalTime;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public final class CatalogResponses {
    private CatalogResponses() {}

    public record Page<T>(List<T> items, int page, int size, long totalElements, long totalPages) {
        public static <T> Page<T> of(List<T> items, int page, int size, long total) {
            return new Page<>(items, page, size, total, (total + size - 1) / size);
        }
    }

    public record Place(UUID id, String slug, String name, String description, long regionId, String region,
                        String category, String imageUrl, String imageAlt, String seasonalNote,
                        BigDecimal latitude, BigDecimal longitude) {}
    public record FilterOption(long id, String code, String name) {}
    public record PlaceFilters(List<FilterOption> categories, List<FilterOption> regions) {}
    public record PlaceImage(String url, String alt) {}
    public record OpeningHours(int weekday, LocalTime opensAt, LocalTime closesAt, boolean closesNextDay) {}
    public record PlaceSeason(int month, String note) {}
    public record PlaceLocation(String address, BigDecimal latitude, BigDecimal longitude) {}
    public record PlaceGuide(Place place, PlaceLocation location, List<PlaceImage> images, List<OpeningHours> openingHours,
                             List<PlaceSeason> seasons, List<Place> relatedPlaces, List<Template> templates) {}
    public record Feature(UUID id, String slot, int position, String title, String targetType, UUID targetId) {}
    public record Template(UUID id, String slug, String title, String description, long primaryRegionId,
                           String region, String coverUrl, Instant publishedAt, int dayCount) {}
    public record Activity(UUID id, UUID placeId, String title, int position, LocalTime startsAt, LocalTime endsAt,
                           String notes) {}
    public record Day(UUID id, int dayNumber, Long regionId, String timeZone, String title, List<Activity> activities) {}
    public record TemplateDetail(Template template, List<Day> days) {}
    public record Home(boolean editorialCatalogAvailable, int month, List<Feature> features, List<Place> featuredPlaces,
                       List<Place> seasonalPlaces, List<Place> suggestedPlaces, List<Template> curatedTemplates,
                       List<Template> popularTemplates, List<Template> topRatedTemplates) {}
    public record Recommendations(boolean personalized, List<Place> places) {}
    public record Interest(String id, String code, String name) {}
}
