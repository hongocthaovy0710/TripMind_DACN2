package com.travelplanner.user.controller;

import com.travelplanner.user.security.AuthRateLimiter;
import com.travelplanner.user.security.CrmSecurityConfig;
import com.travelplanner.user.service.CrmEmailService;
import com.travelplanner.user.service.CrmEmailService.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
public class CrmEmailController {
    private static final String EMAIL = "/internal/v1/crm/email";
    private static final String PREFERENCES = "/api/v1/me/email-preferences";
    private final CrmEmailService email;
    private final AuthRateLimiter limiter;

    public CrmEmailController(CrmEmailService email, AuthRateLimiter limiter) {
        this.email = email;
        this.limiter = limiter;
    }

    @GetMapping(EMAIL + "/capabilities")
    public ResponseEntity<Capabilities> capabilities() { return noStore(email.capabilities()); }

    @PostMapping(EMAIL + "/check")
    public ResponseEntity<Check> check(Authentication auth, @Valid @RequestBody Draft draft, HttpServletRequest request) {
        String actor = CrmSecurityConfig.requireActor(auth);
        limiter.check("crm-email-check", request.getRemoteAddr(), actor, 30, 12);
        return noStore(email.check(actor, draft));
    }

    @PostMapping(EMAIL + "/{id}/enqueue")
    public ResponseEntity<Job> enqueue(Authentication auth, @PathVariable UUID id, HttpServletRequest request) {
        String actor = CrmSecurityConfig.requireActor(auth);
        limiter.check("crm-email-enqueue", request.getRemoteAddr(), actor, 30, 12);
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).body(email.enqueue(actor, id));
    }

    @GetMapping(EMAIL + "/history")
    public ResponseEntity<History> history(@RequestParam(defaultValue = "0") int page,
                                           @RequestParam(required = false) Status status) {
        return noStore(email.history(page, status));
    }

    @GetMapping(PREFERENCES)
    public ResponseEntity<Preferences> preferences(@AuthenticationPrincipal Jwt jwt) {
        return noStore(email.preferences(UUID.fromString(jwt.getSubject())));
    }

    @PatchMapping(PREFERENCES)
    public ResponseEntity<Preferences> preferences(@AuthenticationPrincipal Jwt jwt, @RequestBody PreferencePatch patch) {
        return noStore(email.preferences(UUID.fromString(jwt.getSubject()), patch));
    }

    private static <T> ResponseEntity<T> noStore(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(data);
    }
}
