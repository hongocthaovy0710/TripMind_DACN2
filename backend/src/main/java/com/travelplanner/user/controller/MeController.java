package com.travelplanner.user.controller;

import com.travelplanner.user.dto.request.AuthRequests.Interests;
import com.travelplanner.user.dto.request.AuthRequests.NotificationPreferencePatch;
import com.travelplanner.user.dto.request.AuthRequests.UpdateProfile;
import com.travelplanner.user.dto.response.AuthResponses.Profile;
import com.travelplanner.user.dto.response.AuthResponses.Session;
import com.travelplanner.user.dto.response.AuthResponses.NotificationPreferences;
import com.travelplanner.user.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me")
public class MeController {
    private final AuthService auth;

    public MeController(AuthService auth) { this.auth = auth; }

    @GetMapping
    public ResponseEntity<Profile> profile(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.getProfile(owner(jwt)));
    }

    @PatchMapping
    public ResponseEntity<Profile> update(@AuthenticationPrincipal Jwt jwt, @RequestBody UpdateProfile body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.updateProfile(owner(jwt), body));
    }

    @PutMapping("/interests")
    public ResponseEntity<Profile> interests(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Interests body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.replaceInterests(owner(jwt), body.interestIds()));
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<Session>> sessions(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(auth.listSessions(owner(jwt), UUID.fromString(jwt.getClaimAsString("sid"))));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID sessionId) {
        auth.deleteSession(owner(jwt), sessionId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/notification-preferences")
    public ResponseEntity<NotificationPreferences> notificationPreferences(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.notificationPreferences(owner(jwt)));
    }

    @PutMapping("/notification-preferences")
    public ResponseEntity<NotificationPreferences> updateNotificationPreferences(@AuthenticationPrincipal Jwt jwt,
            @RequestBody NotificationPreferences body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.updateNotificationPreferences(owner(jwt),body));
    }

    @PatchMapping("/notification-preferences")
    public ResponseEntity<NotificationPreferences> patchNotificationPreferences(@AuthenticationPrincipal Jwt jwt,
            @RequestBody NotificationPreferencePatch patch) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.patchNotificationPreferences(owner(jwt), patch));
    }

    private static UUID owner(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
