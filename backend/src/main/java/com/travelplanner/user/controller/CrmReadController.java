package com.travelplanner.user.controller;

import com.travelplanner.user.security.CrmSecurityConfig;
import com.travelplanner.user.service.CrmReadService;
import com.travelplanner.user.service.CrmReadService.*;
import com.travelplanner.user.service.CrmSystemHealth;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/internal/v1/crm")
public class CrmReadController {
    private final CrmReadService crm;
    private final CrmSystemHealth health;

    public CrmReadController(CrmReadService crm, CrmSystemHealth health) {
        this.crm = crm;
        this.health = health;
    }

    @GetMapping("/customers/{id}")
    public ResponseEntity<CustomerOverview> customer(@PathVariable UUID id) { return noStore(crm.customer(id)); }

    @GetMapping("/customers/{id}/contact")
    public ResponseEntity<Contact> contact(@PathVariable UUID id, Authentication auth) {
        return noStore(crm.contact(id, CrmSecurityConfig.requireActor(auth)));
    }

    @GetMapping("/customers/{id}/trips")
    public ResponseEntity<TripPage> trips(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, @RequestParam(required = false) TripStatus status,
            @RequestParam(defaultValue = "NEWEST") Sort sort,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return noStore(crm.trips(id, page, size, status, sort, from, to));
    }

    @GetMapping("/dashboard")
    public ResponseEntity<Dashboard> dashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return noStore(crm.dashboard(from, to));
    }

    @GetMapping("/system/health")
    public ResponseEntity<CrmSystemHealth.Health> health() { return noStore(health.status()); }

    private static <T> ResponseEntity<T> noStore(T result) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }
}
