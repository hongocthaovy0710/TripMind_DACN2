package com.travelplanner.user.dto.response;

import com.travelplanner.user.dto.response.CatalogResponses.Page;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class TripResponses {
    private TripResponses() {}
    public record Summary(UUID id, String title, LocalDate startDate, LocalDate endDate, int partySize,
            String status, boolean archived, String budgetAmount, String currencyCode, String displayStatus,
            String destinations, String coverUrl, long version, String countries, int visited, int visitable,
            int activities, Integer daysUntilDeparture) {
        public Summary(UUID id, String title, LocalDate startDate, LocalDate endDate, int partySize, String status,
                       boolean archived, String budgetAmount, String currencyCode, String displayStatus,
                       String destinations, String coverUrl, long version) {
            this(id, title, startDate, endDate, partySize, status, archived, budgetAmount, currencyCode,
                    displayStatus, destinations, coverUrl, version, null, 0, 0, 0, null);
        }
    }
    public record Statistics(long trips, long completed, long countries, long visitedPlaces, Long favorites,
                             long cities, long aiTrips, long travelDays) {}
    public record TravelMap(List<String> countries, List<String> cities, Page<VisitedPlace> places) {}
    public record VisitedPlace(String id, String name, String address, String country, String city,
                               Double latitude, Double longitude, List<VisitedTrip> trips) {}
    public record VisitedTrip(UUID id, String title, LocalDate date) {}
    public record Details(Summary trip, String partyType, List<Companion> companions, List<Region> destinations,
            List<Option> interests, String travelStyle, String transportMode, String notes, UUID sourceTemplateId,
            List<Day> days, List<SavedPlace> savedPlaces, boolean tripToolsAvailable) {
        public Details(Summary trip, String partyType, List<Companion> companions, List<Region> destinations,
                       List<Option> interests, String travelStyle, String transportMode, String notes, UUID sourceTemplateId,
                       List<Day> days, List<SavedPlace> savedPlaces) {
            this(trip, partyType, companions, destinations, interests, travelStyle, transportMode, notes,
                    sourceTemplateId, days, savedPlaces, false);
        }
    }
    public record Option(long id, String name) {}
    public record Region(long id, String name, String timeZone) {}
    public record Companion(int position, String name) {}
    public record Day(UUID id, long regionId, LocalDate travelDate, String timeZone, String title, List<Activity> activities) {}
    public record Activity(UUID id, UUID placeId, UUID externalPlaceId, String placeName, String source, String title,
            int position, LocalTime startsAt, LocalTime endsAt, Integer durationMinutes, Integer travelMinutes, String transportMode,
            String estimatedCost, String currencyCode, String notes, String status, boolean overlaps,
            Double latitude, Double longitude, String imageUrl, String imageAlt, String externalId, OffsetDateTime visitedAt,
            String address) {}
    public record SavedPlace(UUID id, String provider, String externalId, String name, String region, String address,
            Double latitude, Double longitude, String imageUrl, String attribution, String attributionUrl) {}
    public static String money(BigDecimal amount) { return amount == null ? null : amount.stripTrailingZeros().toPlainString(); }
}
