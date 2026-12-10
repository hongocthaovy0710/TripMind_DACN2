package com.travelplanner.user.controller;

import com.travelplanner.user.dto.response.TripMapResponses.*;
import com.travelplanner.user.service.TripMapService;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class TripMapController {
    public record RouteRequest(@NotNull @Pattern(regexp = "CAR|MOTORBIKE|WALK|BIKE") String mode,
                               @NotNull @PositiveOrZero Long version) {}

    private final TripMapService maps;

    public TripMapController(TripMapService maps) { this.maps = maps; }

    @GetMapping("/map")
    public TripMap trip(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId) {
        return maps.get(UUID.fromString(jwt.getSubject()), tripId);
    }

    @GetMapping("/days/{dayId}/map")
    public DaySnapshot day(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId, @PathVariable UUID dayId) {
        return maps.getDay(UUID.fromString(jwt.getSubject()), tripId, dayId);
    }

    @PostMapping("/days/{dayId}/route")
    public DayRoute route(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID tripId, @PathVariable UUID dayId,
                          @Valid @RequestBody RouteRequest request) {
        return maps.route(UUID.fromString(jwt.getSubject()), tripId, dayId, request.version(), Mode.valueOf(request.mode()));
    }
}
