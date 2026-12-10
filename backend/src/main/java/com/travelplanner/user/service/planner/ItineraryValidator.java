package com.travelplanner.user.service.planner;

import com.travelplanner.user.dto.request.PlannerRequests.Preferences;
import com.travelplanner.user.dto.response.PlannerResponses.Day;
import com.travelplanner.user.dto.response.PlannerResponses.Stop;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.RouteMatrixProvider.Cell;
import com.travelplanner.user.service.place.RouteMatrixProvider.Status;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Component
public class ItineraryValidator {
    private static final LocalTime START = LocalTime.of(9, 0);
    private static final LocalTime END = LocalTime.of(18, 0);

    List<Day> validate(Preferences prefs, int days, List<PlannerCandidateCollector.Entry> selected,
                       List<Cell> matrix, AiProvider.Layout layout) {
        if (layout == null || layout.days() == null || layout.days().size() != days) throw invalid();
        var indices = new HashMap<Integer, Integer>();
        for (int i = 0; i < selected.size(); i++) indices.put(selected.get(i).view().id(), i);
        var cells = new Cell[selected.size()][selected.size()];
        for (var cell : matrix) {
            if (cell.sourceIndex() < 0 || cell.sourceIndex() >= selected.size()
                    || cell.targetIndex() < 0 || cell.targetIndex() >= selected.size()) throw invalid();
            cells[cell.sourceIndex()][cell.targetIndex()] = cell;
        }
        var used = new HashSet<Integer>();
        var result = new ArrayList<Day>();
        for (int offset = 0; offset < days; offset++) {
            var proposed = layout.days().get(offset);
            if (proposed == null || proposed.day() != offset + 1 || proposed.candidateIds() == null
                    || proposed.candidateIds().isEmpty() || proposed.candidateIds().size() > selected.size()) throw invalid();
            var stops = new ArrayList<Stop>();
            var time = START;
            Integer previous = null;
            for (Integer candidateId : proposed.candidateIds()) {
                Integer current = indices.get(candidateId);
                if (current == null || !used.add(candidateId)) throw invalid();
                var entry = selected.get(current);
                Integer travel = null;
                Double distance = null;
                if (previous != null) {
                    var edge = cells[previous][current];
                    if (edge == null || edge.status() != Status.AVAILABLE || !measurement(edge.durationSeconds())
                            || !measurement(edge.distanceMeters())) throw invalid();
                    double minutes = Math.ceil(edge.durationSeconds() / 60);
                    if (minutes > ChronoUnit.MINUTES.between(time, END)) throw invalid();
                    travel = (int) minutes;
                    distance = edge.distanceMeters();
                    time = time.plusMinutes(travel);
                }
                if (entry.visitMinutes() < 1 || entry.visitMinutes() > ChronoUnit.MINUTES.between(time, END)) throw invalid();
                var end = time.plusMinutes(entry.visitMinutes());
                stops.add(new Stop(entry.view(), time, end, entry.visitMinutes(), travel, distance));
                time = end;
                previous = current;
            }
            result.add(new Day(prefs.startDate().plusDays(offset), List.copyOf(stops)));
        }
        if (used.size() != selected.size()) throw invalid();
        return List.copyOf(result);
    }

    private static boolean measurement(Double value) { return value != null && Double.isFinite(value) && value >= 0; }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "AI_ITINERARY_INVALID",
                "Chưa tạo được lịch trình phù hợp với thời gian di chuyển và các điểm đã chọn. Hãy thử lại hoặc điều chỉnh điểm ghé.");
    }
}
