package com.travelplanner.user.dto.response;

import com.travelplanner.user.dto.response.TripResponses.Region;
import com.travelplanner.user.service.place.RoutingProvider.Geometry;
import com.travelplanner.user.service.place.RoutingProvider.Mode;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class TripMapResponses {
    private TripMapResponses() {}

    public record Stop(UUID id, UUID placeId, UUID externalPlaceId, String title, String placeName, int position,
                       LocalTime startsAt, String status, Double latitude, Double longitude) {}
    public record SavedPoint(UUID id, String name, String provider, String address, Double latitude, Double longitude) {}
    public record DayMap(UUID id, LocalDate date, long regionId, String title, List<Stop> stops) {}
    public record TripMap(UUID tripId, long version, List<Region> destinations, List<DayMap> days, List<SavedPoint> savedPlaces) {}
    public record DaySnapshot(long version, DayMap day) {}
    public enum RouteStatus { READY, PARTIAL, INSUFFICIENT_COORDINATES }
    public enum GapReason { MISSING_COORDINATES, NO_ROUTE, PROVIDER_UNAVAILABLE }
    public record Gap(UUID fromId, UUID toId, GapReason reason) {}
    public record Leg(UUID fromId, UUID toId, double distanceMeters, double durationSeconds) {}
    public record DayRoute(UUID dayId, long version, Mode mode, String provider, RouteStatus status, Geometry geometry,
                           Double distanceMeters, Double durationSeconds, List<Leg> legs, List<Gap> gaps, String attribution) {}
}
