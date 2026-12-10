package com.travelplanner.user.service.planner;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

@ConfigurationProperties(prefix = "tripmind.ai")
public record GeminiProperties(boolean enabled, String apiKey, String model, Duration timeout) {
    @Override
    public String toString() { return "GeminiProperties[credential redacted]"; }
}
