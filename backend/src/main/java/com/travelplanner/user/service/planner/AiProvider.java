package com.travelplanner.user.service.planner;

import com.travelplanner.user.dto.request.TripRequests.Style;
import com.travelplanner.user.service.place.RouteMatrixProvider.Cell;
import com.travelplanner.user.service.place.RoutingProvider.Mode;

import java.math.BigDecimal;
import java.util.List;

public interface AiProvider {
    record Place(int id, String name, String category, int visitMinutes) {}
    record Input(int days, Style style, Mode transport, int partySize, BigDecimal budgetVnd,
                 List<String> interests, List<Place> places, List<Cell> matrix) {}
    record ProposedDay(int day, List<Integer> candidateIds) {}
    record Layout(List<ProposedDay> days) {}

    void checkAvailable();
    Layout plan(Input input);
}
