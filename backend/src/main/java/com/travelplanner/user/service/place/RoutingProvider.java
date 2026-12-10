package com.travelplanner.user.service.place;

import java.util.List;

public interface RoutingProvider {
    int MAX_WAYPOINTS = 20;

    enum Mode {
        CAR("drive"), MOTORBIKE("motorcycle"), WALK("walk"), BIKE("bicycle");

        private final String providerValue;

        Mode(String providerValue) { this.providerValue = providerValue; }

        public String providerValue() { return providerValue; }
    }

    record Coordinate(double latitude, double longitude) {
        public Coordinate {
            if (!valid(latitude, longitude)) throw new IllegalArgumentException("Invalid route coordinate");
        }

        public static boolean valid(Double latitude, Double longitude) {
            return latitude != null && longitude != null && Double.isFinite(latitude) && Double.isFinite(longitude)
                    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
        }
    }

    record Leg(double distanceMeters, double durationSeconds) {}
    record Geometry(String type, List<List<List<Double>>> coordinates) {}
    record Route(double distanceMeters, double durationSeconds, List<Leg> legs, Geometry geometry) {}

    Route route(List<Coordinate> waypoints, Mode mode);
}
