package com.travelplanner.user.service.place;

import com.fasterxml.jackson.databind.JsonNode;
import com.travelplanner.user.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Component
public class GeoapifyRoutingProvider implements RoutingProvider {
    private final GeoapifyClient client;

    public GeoapifyRoutingProvider(GeoapifyClient client) { this.client = client; }

    @Override
    public Route route(List<Coordinate> waypoints, Mode mode) {
        if (waypoints.size() < 2 || waypoints.size() > MAX_WAYPOINTS)
            throw ApiException.validation("Cần từ 2 đến 20 điểm có tọa độ để tính tuyến đường.");
        var coordinates = waypoints.stream().map(point -> point.latitude() + "," + point.longitude())
                .collect(Collectors.joining("|"));
        var feature = client.get("/v1/routing", Map.of("waypoints", coordinates, "mode", mode.providerValue(),
                "units", "metric", "format", "geojson", "type", "balanced", "optimize_stops", "false",
                "intermediate_waypoint_mode", "stopover")).path("features").path(0);
        if (feature.isMissingNode())
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "GEOAPIFY_NO_ROUTE",
                    "Geoapify không tìm thấy tuyến đường cho phương tiện đã chọn.");
        var properties = feature.path("properties");
        var rawLegs = properties.path("legs");
        var geometry = feature.path("geometry");
        var rawLines = geometry.path("coordinates");
        if (!rawLegs.isArray() || rawLegs.size() != waypoints.size() - 1 || !rawLines.isArray()
                || rawLines.size() != rawLegs.size() || !"MultiLineString".equals(geometry.path("type").asText()))
            throw invalidRoute();

        var legs = new ArrayList<Leg>();
        for (var leg : rawLegs) legs.add(new Leg(measure(leg.path("distance")), measure(leg.path("time"))));
        var lines = new ArrayList<List<List<Double>>>();
        int vertices = 0;
        for (var line : rawLines) {
            if (!line.isArray() || line.size() < 2 || (vertices += line.size()) > 100_000) throw invalidRoute();
            var points = new ArrayList<List<Double>>();
            for (var point : line) {
                if (!point.isArray() || !point.path(0).isNumber() || !point.path(1).isNumber()) throw invalidRoute();
                double longitude = point.get(0).doubleValue();
                double latitude = point.get(1).doubleValue();
                if (!Coordinate.valid(latitude, longitude)) throw invalidRoute();
                points.add(List.of(longitude, latitude));
            }
            lines.add(List.copyOf(points));
        }
        return new Route(measure(properties.path("distance")), measure(properties.path("time")),
                List.copyOf(legs), new Geometry("MultiLineString", List.copyOf(lines)));
    }

    private static double measure(JsonNode value) {
        if (!value.isNumber() || !Double.isFinite(value.doubleValue()) || value.doubleValue() < 0) throw invalidRoute();
        return value.doubleValue();
    }

    private static ApiException invalidRoute() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "GEOAPIFY_ROUTE_INVALID",
                "Geoapify chưa trả đủ dữ liệu tuyến đường. Hãy thử lại.");
    }
}
