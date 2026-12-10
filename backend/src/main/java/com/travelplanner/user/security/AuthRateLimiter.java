package com.travelplanner.user.security;

import com.travelplanner.user.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;

@Component
public class AuthRateLimiter {
    private static final int MAX_KEYS = 20_000;
    private final Map<String, Window> limits = new HashMap<>();
    private final Clock clock = Clock.systemUTC();
    private long nextCleanup;

    public synchronized void check(String operation, String address, String accountKey, int perAddress, int perAccount) {
        long now = clock.millis();
        if (now >= nextCleanup) {
            limits.values().removeIf(window -> window.endsAt <= now);
            nextCleanup = now + 60_000;
        }

        hit(operation + ":ip:" + address, now, perAddress);
        if (accountKey != null) hit(operation + ":account:" + accountKey, now, perAccount);
    }

    private void hit(String key, long now, int maximum) {
        Window existing = limits.get(key);
        if (existing == null || existing.endsAt <= now) {
            if (existing == null && limits.size() >= MAX_KEYS) throw limited();
            limits.put(key, new Window(now + 60_000));
        } else if (existing.attempts >= maximum) {
            throw limited();
        } else {
            existing.attempts++;
        }
    }

    private static ApiException limited() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED", "Bạn đã gửi quá nhiều yêu cầu. Hãy thử lại sau một phút.");
    }

    private static final class Window {
        private final long endsAt;
        private int attempts = 1;

        private Window(long endsAt) { this.endsAt = endsAt; }
    }
}
