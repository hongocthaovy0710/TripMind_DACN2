package com.travelplanner.user.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class TripResponses {
    private TripResponses() {}
    public record Summary(UUID id, String title, LocalDate startDate, LocalDate endDate, int partySize,
            String status, boolean archived, String budgetAmount, String currencyCode, String displayStatus,
            String destinations, String coverUrl, long version) {}
    public record Details(Summary trip, String partyType, List<Companion> companions, List<Region> destinations,
            List<Option> interests, String travelStyle, String transportMode, String notes, UUID sourceTemplateId,
            List<Day> days, List<SavedPlace> savedPlaces) {}
    public record Option(long id, String name) {}
    public record Region(long id, String name, String timeZone) {}
    public record Companion(int position, String name) {}
    public record Day(UUID id, long regionId, LocalDate travelDate, String timeZone, String title, List<Activity> activities) {}
    public record Activity(UUID id, UUID placeId, UUID externalPlaceId, String placeName, String source, String title,
            int position, LocalTime startsAt, LocalTime endsAt, Integer durationMinutes, Integer travelMinutes, String transportMode,
            String estimatedCost, String currencyCode, String notes, String status, boolean overlaps,
            Double latitude, Double longitude, String imageUrl, String imageAlt) {}
    public record SavedPlace(UUID id, String provider, String externalId, String name, String region, String address,
            Double latitude, Double longitude, String imageUrl, String attribution, String attributionUrl) {}
    public static String money(BigDecimal amount) { return amount == null ? null : amount.stripTrailingZeros().toPlainString(); }
}
