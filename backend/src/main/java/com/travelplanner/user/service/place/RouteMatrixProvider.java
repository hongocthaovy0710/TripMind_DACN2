package com.travelplanner.user.service.place;

import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import com.travelplanner.user.service.place.RoutingProvider.Mode;

import java.util.List;

/** Row and column indices refer to the original source and target lists. */
public interface RouteMatrixProvider {
    enum Status { AVAILABLE, NO_ROUTE, UNAVAILABLE }
    record Cell(int sourceIndex, int targetIndex, Status status, Double distanceMeters, Double durationSeconds) {}

    List<Cell> matrix(List<Coordinate> sources, List<Coordinate> targets, Mode mode);
}
