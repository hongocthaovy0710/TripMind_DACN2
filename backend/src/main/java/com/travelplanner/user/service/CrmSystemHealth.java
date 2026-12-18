package com.travelplanner.user.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class CrmSystemHealth {
    public enum Status { CONFIGURED, DISABLED, HEALTHY, DEGRADED, UNAVAILABLE, NOT_TESTED }
    public record Component(Status status, Instant checkedAt) {}
    public record Health(Instant checkedAt, Map<String, Component> components) {}
    private static final Duration TTL = Duration.ofSeconds(30);

    private final CrmStorage storage;
    private final EmailService emails;
    private final EmailOutboxService outbox;
    private final boolean geminiEnabled;
    private final boolean geminiConfigured;
    private final boolean geoapifyEnabled;
    private final boolean geoapifyConfigured;
    private final Duration workerStaleAfter;
    private Health cached;

    public CrmSystemHealth(CrmStorage storage, EmailService emails, EmailOutboxService outbox,
                           @Value("${tripmind.ai.enabled:false}") boolean geminiEnabled,
                           @Value("${tripmind.ai.api-key:}") String geminiKey,
                           @Value("${tripmind.geoapify.enabled:false}") boolean geoapifyEnabled,
                           @Value("${tripmind.geoapify.api-key:}") String geoapifyKey,
                           @Value("${tripmind.mail.worker-delay:5000}") long workerDelay) {
        this.storage = storage;
        this.emails = emails;
        this.outbox = outbox;
        this.geminiEnabled = geminiEnabled;
        this.geminiConfigured = !geminiKey.isBlank();
        this.geoapifyEnabled = geoapifyEnabled;
        this.geoapifyConfigured = !geoapifyKey.isBlank();
        this.workerStaleAfter = Duration.ofMillis(Math.max(120_000L, workerDelay + 60_000L));
    }

    public synchronized Health status() {
        Instant now = Instant.now();
        if (cached != null && now.isBefore(cached.checkedAt().plus(TTL))) return cached;
        var components = new LinkedHashMap<String, Component>();
        components.put("userBackend", new Component(Status.HEALTHY, now));
        try {
            boolean queueExists = storage.database()
                    .sql("SELECT coalesce(has_table_privilege(current_user, to_regclass('tripmind.email_outbox'), 'SELECT'), false)")
                    .query(Boolean.class).single();
            components.put("postgresql", new Component(Status.HEALTHY, now));
            components.put("emailOutbox", new Component(queueExists ? Status.HEALTHY : Status.UNAVAILABLE, now));
        } catch (RuntimeException unavailable) {
            components.put("postgresql", new Component(Status.UNAVAILABLE, now));
            components.put("emailOutbox", new Component(Status.UNAVAILABLE, now));
        }
        components.put("smtp", new Component(emails.available() ? Status.CONFIGURED : Status.DISABLED, now));
        var observed = outbox.workerObservation();
        if (!outbox.workerEnabled()) {
            components.put("emailWorker", new Component(Status.DISABLED, now));
        } else if (!emails.available()) {
            components.put("emailWorker", new Component(Status.DEGRADED, now));
        } else if (observed == null) {
            components.put("emailWorker", new Component(Status.NOT_TESTED, null));
        } else {
            boolean stale = observed.checkedAt().plus(workerStaleAfter).isBefore(now);
            components.put("emailWorker", new Component(observed.healthy() && !stale ? Status.HEALTHY : Status.DEGRADED,
                    observed.checkedAt()));
        }
        components.put("gemini", configuration(geminiEnabled, geminiConfigured, now));
        components.put("geoapify", configuration(geoapifyEnabled, geoapifyConfigured, now));
        components.put("weather", new Component(Status.NOT_TESTED, null));
        components.put("imagesAndMaps", new Component(Status.NOT_TESTED, null));
        cached = new Health(now, Map.copyOf(components));
        return cached;
    }

    private static Component configuration(boolean enabled, boolean configured, Instant now) {
        return new Component(!enabled ? Status.DISABLED : configured ? Status.CONFIGURED : Status.DEGRADED, now);
    }
}
