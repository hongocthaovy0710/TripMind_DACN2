package com.travelplanner.user.config;

import java.net.URI;
import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class CorsConfig {

    @Bean
    UrlBasedCorsConfigurationSource corsConfigurationSource(
            @Value("${tripmind.cors.allowed-origins}") String configuredOrigins) {
        List<String> origins = Arrays.stream(configuredOrigins.split(","))
                .map(String::strip).filter(origin -> !origin.isEmpty()).toList();
        for (String origin : origins) {
            URI uri = URI.create(origin);
            if (uri.getHost() == null || !List.of("https", "http").contains(uri.getScheme())
                    || !uri.getRawPath().isEmpty() || uri.getUserInfo() != null
                    || uri.getQuery() != null || uri.getFragment() != null) {
                throw new IllegalArgumentException("CORS_ALLOWED_ORIGINS must list explicit HTTP(S) origins");
            }
        }

        var health = new CorsConfiguration();
        health.setAllowedOrigins(origins);
        health.setAllowedMethods(List.of("GET"));
        health.setAllowedHeaders(List.of("Accept", "Content-Type"));

        var api = new CorsConfiguration(health);
        api.setAllowedMethods(List.of("GET", "POST", "PATCH", "PUT", "DELETE"));
        api.setAllowedHeaders(List.of("Accept", "Content-Type", "Authorization", "X-TripMind-Client"));
        api.setExposedHeaders(List.of("Retry-After"));
        api.setAllowCredentials(true);

        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/health", health);
        source.registerCorsConfiguration("/actuator/health", health);
        source.registerCorsConfiguration("/api/v1/**", api);
        return source;
    }
}
