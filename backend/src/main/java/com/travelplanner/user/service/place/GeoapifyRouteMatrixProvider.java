package com.travelplanner.user.service.place;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
public class GeoapifyRouteMatrixProvider implements RouteMatrixProvider {
    private static final int MAX_POINTS = 8;
    private final GeoapifyClient client;
    private final ObjectMapper json;

    public GeoapifyRouteMatrixProvider(GeoapifyClient client, ObjectMapper json) {
        this.client = client;
        this.json = json;
    }

    @Override
    public List<Cell> matrix(List<Coordinate> sources, List<Coordinate> targets, Mode mode) {
        if (sources.isEmpty() || targets.isEmpty() || sources.size() > MAX_POINTS || targets.size() > MAX_POINTS)
            throw ApiException.validation("Số điểm tính thời gian di chuyển vượt giới hạn.");

        String body = json.valueToTree(Map.of("mode", mode.providerValue(), "sources", locations(sources),
                "targets", locations(targets))).toString();
        var rows = client.post("/v1/routematrix", body, sources.size() * targets.size()).path("sources_to_targets");
        if (!rows.isArray() || rows.size() != sources.size()) throw invalid();
        var cells = new ArrayList<Cell>();
        for (int i = 0; i < sources.size(); i++) {
            var row = rows.get(i);
            if (!row.isArray() || row.size() != targets.size()) throw invalid();
            for (int j = 0; j < targets.size(); j++) {
                var item = row.get(j);
                if (!item.isObject() || index(item, "source_index", i) != i || index(item, "target_index", j) != j)
                    throw invalid();
                var distance = value(item.path("distance"));
                var time = value(item.path("time"));
                var status = distance != null && time != null ? Status.AVAILABLE : Status.NO_ROUTE;
                cells.add(new Cell(i, j, status, distance, time));
            }
        }
        return List.copyOf(cells);
    }

    private static List<Map<String, List<Double>>> locations(List<Coordinate> coordinates) {
        return coordinates.stream().map(p -> Map.of("location", List.of(p.longitude(), p.latitude()))).toList();
    }

    private static int index(JsonNode item, String key, int fallback) {
        if (!item.has(key)) return fallback;
        if (!item.get(key).isIntegralNumber() || !item.get(key).canConvertToInt()) throw invalid();
        return item.get(key).intValue();
    }

    private static Double value(JsonNode value) {
        if (value.isMissingNode() || value.isNull()) return null;
        if (!value.isNumber() || !Double.isFinite(value.doubleValue()) || value.doubleValue() < 0) throw invalid();
        return value.doubleValue();
    }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "GEOAPIFY_MATRIX_INVALID", "Chưa nhận được dữ liệu di chuyển hợp lệ.");
    }
}
