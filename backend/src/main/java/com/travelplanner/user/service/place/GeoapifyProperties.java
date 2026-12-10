package com.travelplanner.user.service.place;

import org.springframework.boot.context.properties.ConfigurationProperties;
import java.net.URI;
import java.time.Duration;

@ConfigurationProperties("tripmind.geoapify")
public record GeoapifyProperties(boolean enabled, String apiKey, URI baseUrl, Duration connectTimeout,
                                Duration readTimeout) {
    @Override
    public String toString() { return "GeoapifyProperties[enabled=" + enabled + "]"; }
}
