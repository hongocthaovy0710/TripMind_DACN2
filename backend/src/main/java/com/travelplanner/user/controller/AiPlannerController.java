package com.travelplanner.user.controller;

import com.travelplanner.user.dto.request.PlannerRequests.Generate;
import com.travelplanner.user.dto.request.PlannerRequests.Preferences;
import com.travelplanner.user.dto.request.PlannerRequests.Save;
import com.travelplanner.user.dto.response.PlannerResponses.Batch;
import com.travelplanner.user.dto.response.PlannerResponses.Proposal;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.security.AuthRateLimiter;
import com.travelplanner.user.service.planner.AiPlannerService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/ai-planner")
public class AiPlannerController {
    private final AiPlannerService planner;
    private final AuthRateLimiter limiter;

    public AiPlannerController(AiPlannerService planner, AuthRateLimiter limiter) {
        this.planner = planner;
        this.limiter = limiter;
    }

    @PostMapping("/candidates")
    public Batch candidates(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Preferences prefs, HttpServletRequest http) {
        limiter.check("planner-candidates", http.getRemoteAddr(), jwt.getSubject(), 20, 6);
        return planner.collect(UUID.fromString(jwt.getSubject()), prefs);
    }

    @PostMapping("/proposals")
    public Proposal generate(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Generate request, HttpServletRequest http) {
        limiter.check("planner-generate", http.getRemoteAddr(), jwt.getSubject(), 12, 3);
        return planner.generate(UUID.fromString(jwt.getSubject()), request);
    }

    @PostMapping("/proposals/{id}/save")
    public Details save(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
                        @Valid @RequestBody(required = false) Save request, HttpServletRequest http) {
        limiter.check("planner-save", http.getRemoteAddr(), jwt.getSubject(), 20, 8);
        return planner.save(UUID.fromString(jwt.getSubject()), id, request == null ? List.of() : request.visitedCandidateIds());
    }
}
