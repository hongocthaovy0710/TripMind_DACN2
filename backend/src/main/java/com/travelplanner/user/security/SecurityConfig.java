package com.travelplanner.user.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.entity.Account;
import com.travelplanner.user.exception.ApiErrorHandler;
import com.travelplanner.user.repository.AccountRepository;
import com.travelplanner.user.repository.AuthSessionRepository;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.actuate.autoconfigure.security.servlet.EndpointRequest;
import org.springframework.boot.actuate.health.HealthEndpoint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Configuration
public class SecurityConfig {
    private static final String AUTH = "/api/v1/auth";

    @Bean
    SecurityFilterChain applicationSecurity(HttpSecurity http, ObjectMapper json, TokenService tokens,
                                            AuthSessionRepository sessions) throws Exception {
        return http.cors(Customizer.withDefaults())
                // Bearer/native credentials are explicit. Cookie-based writes require an allowlisted Origin
                // and the non-simple X-TripMind-Client header before the controller uses a cookie.
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/home", "/api/v1/places", "/api/v1/places/{key}", "/api/v1/travel-interests",
                                "/api/v1/places/{key}/guide", "/api/v1/places/autocomplete",
                                "/api/v1/places/external/search", "/api/v1/places/external/details",
                                "/api/v1/destinations/seasonal", "/api/v1/destinations/featured", "/api/v1/destinations/suggested", "/api/v1/itinerary-templates",
                                "/api/v1/itinerary-templates/{key}").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/recommendations/personalized").hasRole("USER")
                        .requestMatchers(EndpointRequest.to(HealthEndpoint.class)).permitAll()
                        .requestMatchers(HttpMethod.POST, AUTH + "/register", AUTH + "/login", AUTH + "/refresh",
                                AUTH + "/logout", AUTH + "/forgot-password", AUTH + "/reset-password",
                                AUTH + "/resend-verification", AUTH + "/verify-email").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/places/destination").hasRole("USER")
                        .requestMatchers(HttpMethod.POST, AUTH + "/change-password").hasRole("USER")
                        .requestMatchers("/api/v1/me", "/api/v1/me/**").hasRole("USER")
                        .requestMatchers("/api/v1/trips", "/api/v1/trips/**").hasRole("USER")
                        .requestMatchers("/api/v1/ai-planner/**").hasRole("USER")
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, error) -> {
                            String path = request.getServletPath();
                            if (path.isEmpty()) path = request.getRequestURI();
                            if (path.startsWith("/api/v1/")) unauthorized(json, response);
                            else forbidden(json, response);
                        })
                        .accessDeniedHandler((request, response, error) -> forbidden(json, response)))
                .oauth2ResourceServer(resource -> resource
                        .authenticationEntryPoint((request, response, error) -> unauthorized(json, response))
                        .jwt(jwt -> jwt.decoder(tokens::decode).jwtAuthenticationConverter(token -> {
                            UUID userId;
                            UUID sessionId;
                            try {
                                userId = UUID.fromString(token.getSubject());
                                sessionId = UUID.fromString(token.getClaimAsString("sid"));
                            } catch (IllegalArgumentException | NullPointerException error) {
                                throw new InvalidBearerTokenException("Invalid session");
                            }
                            boolean active = sessions.existsByIdAndAccount_IdAndAccount_RoleAndAccount_StatusAndRevokedAtIsNullAndExpiresAtAfter(
                                    sessionId, userId, Account.Role.USER, Account.Status.ACTIVE, Instant.now());
                            if (!active) throw new InvalidBearerTokenException("Invalid session");
                            return new JwtAuthenticationToken(token, List.of(new SimpleGrantedAuthority("ROLE_USER")));
                        })))
                .build();
    }

    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean
    UserDetailsService userDetailsService(AccountRepository accounts) {
        return email -> accounts.findByEmail(email)
                .map(account -> User.withUsername(account.getEmail()).password(account.getPasswordHash())
                        .roles(account.getRole().name()).build())
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
    }

    @Bean
    AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder passwords) {
        var provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(users);
        provider.setPasswordEncoder(passwords);
        return new ProviderManager(provider);
    }

    @Bean("passwordResetExecutor")
    ThreadPoolTaskExecutor passwordResetExecutor() {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(32);
        executor.setThreadNamePrefix("tripmind-password-reset-");
        return executor;
    }

    private static void unauthorized(ObjectMapper json, HttpServletResponse response) throws IOException {
        response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
        problem(json, response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Bạn cần đăng nhập để tiếp tục.");
    }

    private static void forbidden(ObjectMapper json, HttpServletResponse response) throws IOException {
        problem(json, response, HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập.");
    }

    private static void problem(ObjectMapper json, HttpServletResponse response, HttpStatus status, String code, String message)
            throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        json.writeValue(response.getOutputStream(), ApiErrorHandler.problem(status, code, message));
    }
}
