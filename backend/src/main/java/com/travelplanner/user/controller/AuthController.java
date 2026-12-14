package com.travelplanner.user.controller;

import com.travelplanner.user.dto.request.AuthRequests.*;
import com.travelplanner.user.dto.response.AuthResponses.*;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.security.AuthRateLimiter;
import com.travelplanner.user.service.AuthService;
import com.travelplanner.user.service.PasswordResetMailer;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.Duration;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private static final String COOKIE = "tripmind_refresh";
    private static final String CLIENT_HEADER = "X-TripMind-Client";
    private final AuthService auth;
    private final PasswordResetMailer mailer;
    private final AuthRateLimiter limiter;
    private final Set<String> origins;
    private final boolean secureCookie;
    private final String sameSite;
    private final long refreshSeconds;

    public AuthController(AuthService auth, PasswordResetMailer mailer, AuthRateLimiter limiter,
                          @Value("${tripmind.cors.allowed-origins}") String allowedOrigins,
                          @Value("${tripmind.auth.cookie-secure}") boolean secureCookie,
                          @Value("${tripmind.auth.cookie-same-site}") String sameSite,
                          @Value("${tripmind.auth.refresh-seconds}") long refreshSeconds) {
        if (!Set.of("Strict", "Lax", "None").contains(sameSite) || ("None".equals(sameSite) && !secureCookie)) {
            throw new IllegalArgumentException("Invalid refresh cookie configuration");
        }
        this.auth = auth;
        this.mailer = mailer;
        this.limiter = limiter;
        this.origins = Arrays.stream(allowedOrigins.split(",")).map(String::strip).collect(Collectors.toUnmodifiableSet());
        this.secureCookie = secureCookie;
        this.sameSite = sameSite;
        this.refreshSeconds = refreshSeconds;
    }

    @PostMapping("/register")
    public ResponseEntity<Profile> register(@Valid @RequestBody Register body, HttpServletRequest request) {
        limiter.check("register", request.getRemoteAddr(), AuthService.email(body.email()), 12, 5);
        return ResponseEntity.created(URI.create("/api/v1/me")).cacheControl(CacheControl.noStore()).body(auth.register(body));
    }

    @PostMapping("/login")
    public ResponseEntity<Tokens> login(@Valid @RequestBody Login body, HttpServletRequest request) {
        boolean web = webClient(request);
        limiter.check("login", request.getRemoteAddr(), AuthService.email(body.email()), 30, 8);
        return tokenResponse(auth.login(body), web);
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@Valid @RequestBody(required = false) Refresh body, HttpServletRequest request) {
        boolean web = webClient(request);
        limiter.check("refresh", request.getRemoteAddr(), null, 120, 0);
        Tokens result = auth.refresh(refreshCredential(body, request, web));
        if (result == null) {
            var error = ApiException.invalidSession();
            var response = ResponseEntity.status(error.status()).cacheControl(CacheControl.noStore());
            if (web) response.header(HttpHeaders.SET_COOKIE, cookie("", 0));
            return response.contentType(MediaType.APPLICATION_PROBLEM_JSON)
                    .body(com.travelplanner.user.exception.ApiErrorHandler.problem(error.status(), error.code(), error.getMessage()));
        }
        return tokenResponse(result, web);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@Valid @RequestBody(required = false) Refresh body, HttpServletRequest request,
                                       @AuthenticationPrincipal Jwt jwt) {
        boolean web = webClient(request);
        auth.logout(refreshCredential(body, request, web), jwt == null ? null : UUID.fromString(jwt.getSubject()),
                jwt == null ? null : UUID.fromString(jwt.getClaimAsString("sid")));
        var response = ResponseEntity.noContent().cacheControl(CacheControl.noStore());
        if (web) response.header(HttpHeaders.SET_COOKIE, cookie("", 0));
        return response.build();
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void forgot(@Valid @RequestBody Forgot body, HttpServletRequest request) {
        String email = AuthService.email(body.email());
        limiter.check("forgot", request.getRemoteAddr(), email, 15, 3);
        mailer.submit(email);
    }

    @PostMapping("/resend-verification")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void resendVerification(@Valid @RequestBody Forgot body, HttpServletRequest request) {
        String email=AuthService.email(body.email());
        limiter.check("verify-resend",request.getRemoteAddr(),email,5,2);
        auth.resendVerification(email);
    }

    @PostMapping("/verify-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verifyEmail(@RequestBody java.util.Map<String,String> body,HttpServletRequest request) {
        limiter.check("verify",request.getRemoteAddr(),null,10,0);
        auth.verifyEmail(body==null?null:body.get("token"));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@Valid @RequestBody Reset body, HttpServletRequest request) {
        boolean web = webClient(request);
        limiter.check("reset", request.getRemoteAddr(), null, 15, 0);
        auth.resetPassword(body);
        var response = ResponseEntity.noContent().cacheControl(CacheControl.noStore());
        if (web) response.header(HttpHeaders.SET_COOKIE, cookie("", 0));
        return response.build();
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> change(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ChangePassword body,
                                       HttpServletRequest request) {
        boolean web = webClient(request);
        limiter.check("change", request.getRemoteAddr(), jwt.getSubject(), 20, 5);
        auth.changePassword(UUID.fromString(jwt.getSubject()), body);
        var response = ResponseEntity.noContent().cacheControl(CacheControl.noStore());
        if (web) response.header(HttpHeaders.SET_COOKIE, cookie("", 0));
        return response.build();
    }

    private boolean webClient(HttpServletRequest request) {
        boolean web = "web".equals(request.getHeader(CLIENT_HEADER));
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (web && (origin == null || !origins.contains(origin))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ORIGIN_DENIED", "Nguồn yêu cầu không được phép.");
        }
        return web;
    }

    private String refreshCredential(Refresh body, HttpServletRequest request, boolean web) {
        String fromBody = body == null ? null : body.refreshToken();
        var cookies = request.getCookies();
        String browserRefresh = cookies == null ? null : Arrays.stream(cookies)
                .filter(value -> COOKIE.equals(value.getName())).map(jakarta.servlet.http.Cookie::getValue).findFirst().orElse(null);
        if ((web && fromBody != null) || (!web && browserRefresh != null)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "INVALID_TOKEN_TRANSPORT", "Yêu cầu phiên đăng nhập không hợp lệ.");
        }
        return web ? browserRefresh : fromBody;
    }

    private ResponseEntity<Tokens> tokenResponse(Tokens tokens, boolean web) {
        var response = ResponseEntity.ok().cacheControl(CacheControl.noStore());
        if (!web) return response.body(tokens);
        response.header(HttpHeaders.SET_COOKIE, cookie(tokens.refreshToken(), refreshSeconds));
        return response.body(new Tokens(tokens.accessToken(), null, tokens.tokenType(), tokens.accessExpiresIn()));
    }

    private String cookie(String value, long seconds) {
        return ResponseCookie.from(COOKIE, value).httpOnly(true).secure(secureCookie).sameSite(sameSite)
                .path("/api/v1/auth").maxAge(Duration.ofSeconds(seconds)).build().toString();
    }
}
