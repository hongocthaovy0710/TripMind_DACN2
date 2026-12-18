package com.travelplanner.user.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.exception.ApiErrorHandler;
import com.travelplanner.user.exception.ApiException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

@Configuration
public class CrmSecurityConfig {
    private static final String PREFIX = "/internal/v1/crm";

    @Bean
    @Order(1)
    SecurityFilterChain crmSecurity(HttpSecurity http, ObjectMapper json,
                                      @Value("${CRM_EMAIL_SERVICE_KEY:}") String emailKey,
                                      @Value("${CRM_READ_SERVICE_KEY:}") String readKey,
                                      @Value("${CRM_CONTACT_SERVICE_KEY:}") String contactKey) throws Exception {
        var keys = Stream.of(key("CRM_EMAIL", emailKey), key("CRM_READ", readKey), key("CRM_CONTACT", contactKey))
                .filter(Objects::nonNull).toList();
        for (var key : keys) {
            if (keys.stream().filter(other -> MessageDigest.isEqual(key.bytes(), other.bytes())).count() > 1) {
                throw new IllegalArgumentException("CRM service keys must be distinct");
            }
        }
        return http.securityMatcher(PREFIX + "/**")
                .csrf(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(new ServiceCredentials(keys), AnonymousAuthenticationFilter.class)
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.GET, PREFIX + "/customers/*/contact").hasRole("CRM_CONTACT")
                        .requestMatchers(PREFIX + "/email/**").hasRole("CRM_EMAIL")
                        .requestMatchers(HttpMethod.GET, PREFIX + "/**").hasRole("CRM_READ")
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, error) -> problem(json, response, HttpStatus.UNAUTHORIZED,
                                "CRM_AUTH_REQUIRED", "Yêu cầu xác thực dịch vụ CRM."))
                        .accessDeniedHandler((request, response, error) -> problem(json, response, HttpStatus.FORBIDDEN,
                                "CRM_SCOPE_REQUIRED", "Dịch vụ thiếu quyền CRM cho thao tác này.")))
                .build();
    }

    public static String requireActor(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof ServiceActor actor && actor.name() != null) {
            return actor.name();
        }
        throw new ApiException(HttpStatus.FORBIDDEN, "CRM_ACTOR_REQUIRED", "Yêu cầu danh tính người thao tác Admin.");
    }

    private static Key key(String role, String value) {
        if (value.isBlank()) return null;
        if (value.length() < 32 || value.length() > 512 || !value.equals(value.strip())) {
            throw new IllegalArgumentException("Invalid CRM service key configuration");
        }
        return new Key(role, value.getBytes(StandardCharsets.UTF_8));
    }

    private static void problem(ObjectMapper json, HttpServletResponse response, HttpStatus status,
                                String code, String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setHeader("Cache-Control", "no-store");
        json.writeValue(response.getOutputStream(), ApiErrorHandler.problem(status, code, detail));
    }

    private static String singleHeader(HttpServletRequest request, String name, int limit) {
        var values = Collections.list(request.getHeaders(name));
        return values.size() == 1 && values.getFirst().length() <= limit ? values.getFirst() : null;
    }

    private static String actor(HttpServletRequest request) {
        String value = singleHeader(request, "X-TripMind-CRM-Actor", 360);
        if (value == null) return null;
        try {
            String decoded = URLDecoder.decode(value, StandardCharsets.UTF_8);
            return decoded.matches("[A-Za-z0-9_.@-]{1,120}") ? decoded : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private record Key(String role, byte[] bytes) {}
    private record ServiceActor(String name) {}

    private static final class ServiceCredentials extends OncePerRequestFilter {
        private final List<Key> keys;

        private ServiceCredentials(List<Key> keys) { this.keys = keys; }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            String supplied = singleHeader(request, "X-TripMind-CRM-Key", 512);
            if (supplied != null) {
                byte[] bytes = supplied.getBytes(StandardCharsets.UTF_8);
                var roles = keys.stream().filter(key -> MessageDigest.isEqual(key.bytes(), bytes))
                        .map(key -> new SimpleGrantedAuthority("ROLE_" + key.role())).toList();
                if (!roles.isEmpty()) {
                    var context = SecurityContextHolder.createEmptyContext();
                    context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                            new ServiceActor(actor(request)), null, roles));
                    SecurityContextHolder.setContext(context);
                }
            }
            chain.doFilter(request, response);
        }
    }
}
