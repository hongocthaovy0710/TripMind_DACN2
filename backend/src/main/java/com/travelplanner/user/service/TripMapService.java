package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.TripMapResponses.*;
import com.travelplanner.user.dto.response.TripResponses.Day;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.TripDataRepository;
import com.travelplanner.user.service.place.RoutingProvider;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import com.travelplanner.user.service.place.RoutingProvider.Geometry;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class TripMapService {
    private static final String ATTRIBUTION = "Geoapify · © OpenStreetMap contributors";
    private final TripService trips;
    private final RoutingProvider routing;

    public TripMapService(TripService trips, RoutingProvider routing) {
        this.trips = trips;
        this.routing = routing;
    }

    public TripMap get(UUID owner, UUID tripId) {
        var trip = trips.get(owner, tripId);
        return new TripMap(tripId, trip.trip().version(), trip.destinations(), trip.days().stream().map(this::day).toList(),
                trip.savedPlaces().stream().map(p -> new SavedPoint(p.id(), p.name(), p.provider(), p.address(),
                        p.latitude(), p.longitude())).toList());
    }

    public DaySnapshot getDay(UUID owner, UUID tripId, UUID dayId) {
        var trip = trips.get(owner, tripId);
        return new DaySnapshot(trip.trip().version(), day(findDay(trip, dayId)));
    }

    public DayRoute route(UUID owner, UUID tripId, UUID dayId, long expectedVersion, Mode mode) {
        var snapshot = getDay(owner, tripId, dayId);
        if (snapshot.version() != expectedVersion) throw changed();
        var stops = snapshot.day().stops().stream().filter(stop -> !"SKIPPED".equals(stop.status())).toList();
        if (stops.stream().filter(TripMapService::located).count() > RoutingProvider.MAX_WAYPOINTS)
            throw ApiException.validation("Một ngày chỉ hỗ trợ tính tuyến đường cho tối đa 20 điểm có tọa độ.");

        var legs = new ArrayList<Leg>();
        var gaps = new ArrayList<Gap>();
        var lines = new ArrayList<List<List<Double>>>();
        double distance = 0;
        double duration = 0;
        ApiException providerError = null;
        for (int index = 0; index < stops.size() - 1;) {
            if (!located(stops.get(index)) || !located(stops.get(index + 1))) {
                gaps.add(new Gap(stops.get(index).id(), stops.get(index + 1).id(), GapReason.MISSING_COORDINATES));
                index++;
                continue;
            }
            int end = index + 2;
            while (end < stops.size() && located(stops.get(end))) end++;
            var run = stops.subList(index, end);
            try {
                var result = routing.route(run.stream().map(s -> new Coordinate(s.latitude(), s.longitude())).toList(), mode);
                lines.addAll(result.geometry().coordinates());
                distance += result.distanceMeters();
                duration += result.durationSeconds();
                for (int i = 0; i < result.legs().size(); i++) {
                    var leg = result.legs().get(i);
                    legs.add(new Leg(run.get(i).id(), run.get(i + 1).id(), leg.distanceMeters(), leg.durationSeconds()));
                }
            } catch (ApiException error) {
                var reason = "GEOAPIFY_NO_ROUTE".equals(error.code()) ? GapReason.NO_ROUTE : GapReason.PROVIDER_UNAVAILABLE;
                if (providerError == null) providerError = error;
                for (int i = 0; i < run.size() - 1; i++) gaps.add(new Gap(run.get(i).id(), run.get(i + 1).id(), reason));
            }
            index = end - 1;
        }

        if (legs.isEmpty() && providerError != null) throw providerError;
        if (trips.get(owner, tripId).trip().version() != snapshot.version()) throw changed();
        var status = legs.isEmpty() ? RouteStatus.INSUFFICIENT_COORDINATES
                : gaps.isEmpty() ? RouteStatus.READY : RouteStatus.PARTIAL;
        return new DayRoute(dayId, snapshot.version(), mode, "geoapify", status,
                lines.isEmpty() ? null : new Geometry("MultiLineString", List.copyOf(lines)),
                legs.isEmpty() ? null : distance, legs.isEmpty() ? null : duration, List.copyOf(legs),
                List.copyOf(gaps), ATTRIBUTION);
    }

    private DayMap day(Day day) {
        return new DayMap(day.id(), day.travelDate(), day.regionId(), day.title(), day.activities().stream()
                .map(a -> new Stop(a.id(), a.placeId(), a.externalPlaceId(), a.title(), a.placeName(), a.position(),
                        a.startsAt(), a.status(), a.latitude(), a.longitude())).toList());
    }

    private static Day findDay(Details trip, UUID dayId) {
        return trip.days().stream().filter(day -> day.id().equals(dayId)).findFirst().orElseThrow(TripDataRepository::missing);
    }

    private static boolean located(Stop stop) { return Coordinate.valid(stop.latitude(), stop.longitude()); }

    private static ApiException changed() {
        return new ApiException(HttpStatus.CONFLICT, "TRIP_ROUTE_STALE",
                "Lịch trình đã thay đổi. Hãy tải lại chuyến đi trước khi tính tuyến đường.");
    }
}
