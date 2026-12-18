package com.travelplanner.user.controller;

import com.travelplanner.user.dto.request.TripRequests.*;
import com.travelplanner.user.dto.response.CatalogResponses.Page;
import com.travelplanner.user.dto.response.TripResponses.*;
import com.travelplanner.user.security.AuthRateLimiter;
import com.travelplanner.user.service.AuthService;
import com.travelplanner.user.service.EmailNotificationService;
import com.travelplanner.user.service.FavoriteService;
import com.travelplanner.user.service.TripService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/trips")
public class TripController {
    private final TripService trips;
    private final AuthService auth;
    private final EmailNotificationService notifications;
    private final AuthRateLimiter limiter;
    private final FavoriteService favorites;

    public TripController(TripService trips, AuthService auth, EmailNotificationService notifications, AuthRateLimiter limiter,
                          FavoriteService favorites) {
        this.trips = trips;
        this.auth = auth;
        this.notifications = notifications;
        this.limiter = limiter;
        this.favorites = favorites;
    }

    @GetMapping
    public Page<Summary> list(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="ACTIVE") String filter, @RequestParam(defaultValue="updated") String sort,
            @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="12") int size) {
        return trips.list(owner(jwt),q,filter,sort,page,size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Details create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody TripInput input) { return trips.create(owner(jwt),input); }

    @PostMapping("/{id}/copy")
    @ResponseStatus(HttpStatus.CREATED)
    public Details copy(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody CopyTrip input) {
        return trips.copy(owner(jwt),id,input);
    }

    @GetMapping("/{id}")
    public Details get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return trips.get(owner(jwt),id); }

    @GetMapping("/statistics")
    public Statistics statistics(@AuthenticationPrincipal Jwt jwt) {
        UUID account = owner(jwt);
        return trips.statistics(account, favorites.count(account));
    }

    @GetMapping("/visited-places")
    public TravelMap travelMap(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue="0") int page) {
        return trips.travelMap(owner(jwt),page);
    }

    @PostMapping("/{id}/email-confirmation")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void emailConfirmation(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, HttpServletRequest request) {
        UUID accountId = owner(jwt);
        limiter.check("trip-email-confirmation", request.getRemoteAddr(), jwt.getSubject(), 5, 3);
        Details details = trips.get(accountId, id); // TripService enforces ownership before recipient lookup or enqueue.
        notifications.tripConfirmation(auth.getProfile(accountId), details);
    }

    @PatchMapping("/{id}")
    public Details update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody TripInput input) {
        return trips.update(owner(jwt),id,input);
    }

    @PatchMapping("/{id}/status")
    public Details status(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody StatusChange input) {
        return trips.status(owner(jwt),id,input.status());
    }

    @PutMapping("/{id}/archive")
    public Details archive(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody ArchiveChange input) {
        return trips.archive(owner(jwt),id,input.archived());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { trips.delete(owner(jwt),id); }

    @PutMapping("/{id}/destinations")
    public Details destinations(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody Destinations input) {
        return trips.destinations(owner(jwt),id,input);
    }

    @GetMapping("/{id}/days")
    public List<Day> days(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return trips.get(owner(jwt),id).days(); }

    @PatchMapping("/{id}/days/{dayId}")
    public Details day(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                       @Valid @RequestBody DayChange input) { return trips.day(owner(jwt),id,dayId,input); }

    @PostMapping("/{id}/days/{dayId}/activities")
    @ResponseStatus(HttpStatus.CREATED)
    public Details addActivity(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                               @Valid @RequestBody ActivityInput input) { return trips.activity(owner(jwt),id,dayId,null,input); }

    @PatchMapping("/{id}/days/{dayId}/activities/{activityId}")
    public Details updateActivity(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                                  @PathVariable UUID activityId, @Valid @RequestBody ActivityInput input) {
        return trips.activity(owner(jwt),id,dayId,activityId,input);
    }

    @DeleteMapping("/{id}/days/{dayId}/activities/{activityId}")
    public Details deleteActivity(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                                  @PathVariable UUID activityId) { return trips.removeActivity(owner(jwt),id,dayId,activityId); }

    @PutMapping("/{id}/days/{dayId}/activities/{activityId}/visit")
    public Details visit(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                         @PathVariable UUID activityId, @Valid @RequestBody VisitChange input) {
        return trips.visit(owner(jwt), id, dayId, activityId, input.visited());
    }

    @PutMapping("/{id}/days/{dayId}/activity-order")
    public Details order(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                         @Valid @RequestBody ActivityOrder input) { return trips.order(owner(jwt),id,dayId,input.activityIds()); }

    @PutMapping("/{id}/days/{dayId}/activities/{activityId}/day")
    public Details moveActivity(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID dayId,
                                @PathVariable UUID activityId, @Valid @RequestBody ActivityMove input) {
        return trips.moveActivity(owner(jwt),id,dayId,activityId,input.dayId());
    }

    @GetMapping("/{id}/companions")
    public List<Companion> companions(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return trips.get(owner(jwt),id).companions(); }

    @PostMapping("/{id}/companions")
    public Details addCompanion(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody CompanionInput input) {
        return trips.addCompanion(owner(jwt),id,input.name());
    }

    @DeleteMapping("/{id}/companions/{position}")
    public Details removeCompanion(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable int position) {
        return trips.removeCompanion(owner(jwt),id,position);
    }

    @GetMapping("/{id}/saved-places")
    public List<SavedPlace> savedPlaces(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return trips.get(owner(jwt),id).savedPlaces(); }

    @PostMapping("/{id}/saved-places")
    public Details savePlace(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody AddPlace input) {
        return trips.addPlace(owner(jwt),id,input);
    }

    @DeleteMapping("/{id}/saved-places/{placeId}")
    public Details removePlace(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID placeId) {
        return trips.unsavePlace(owner(jwt),id,placeId);
    }

    private static UUID owner(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
