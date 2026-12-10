package com.travelplanner.user.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import com.travelplanner.user.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Component
public class TokenService {
    private static final String ISSUER = "tripmind-user-api";
    private static final String AUDIENCE = "tripmind-user";
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private final SecureRandom random = new SecureRandom();
    private final JwtEncoder encoder;
    private final JwtDecoder decoder;
    private final SecretKeySpec refreshKey;
    private final Duration accessDuration;
    private final Duration refreshDuration;

    public TokenService(@Value("${tripmind.auth.secret}") String secret,
                        @Value("${tripmind.auth.access-seconds}") long accessSeconds,
                        @Value("${tripmind.auth.refresh-seconds}") long refreshSeconds) {
        if (accessSeconds < 1 || accessSeconds > 3600 || refreshSeconds <= accessSeconds || refreshSeconds > 2_592_000) {
            throw new IllegalArgumentException("Invalid JWT token durations");
        }
        accessDuration = Duration.ofSeconds(accessSeconds);
        refreshDuration = Duration.ofSeconds(refreshSeconds);
        if (secret.isBlank()) {
            encoder = null;
            decoder = null;
            refreshKey = null;
            return;
        }
        byte[] decoded;
        try { decoded = Base64.getDecoder().decode(secret.strip()); }
        catch (IllegalArgumentException error) { throw new IllegalArgumentException("JWT_SECRET must be Base64"); }
        if (decoded.length < 32) throw new IllegalArgumentException("JWT_SECRET must contain at least 32 random bytes");
        var signingKey = new SecretKeySpec(decoded, "HmacSHA256");
        refreshKey = new SecretKeySpec(hmac(signingKey, "tripmind:refresh:v1"), "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(signingKey));
        NimbusJwtDecoder jwtDecoder = NimbusJwtDecoder.withSecretKey(signingKey).macAlgorithm(MacAlgorithm.HS256).build();
        jwtDecoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(new JwtTimestampValidator(Duration.ZERO),
                new JwtIssuerValidator(ISSUER), jwt -> jwt.getAudience() != null && jwt.getAudience().equals(List.of(AUDIENCE))
                        && jwt.getExpiresAt() != null && jwt.getIssuedAt() != null && jwt.getIssuedAt().isBefore(jwt.getExpiresAt())
                        && !jwt.getIssuedAt().isAfter(Instant.now()) && "USER".equals(jwt.getClaimAsString("role"))
                        ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"))));
        decoder = jwtDecoder;
    }

    public void requireConfigured() {
        if (encoder == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AUTH_UNAVAILABLE",
                "Dịch vụ đăng nhập chưa được cấu hình.");
    }

    public Jwt decode(String token) {
        if (decoder == null) throw new BadJwtException("Authentication is unavailable");
        return decoder.decode(token);
    }

    public String accessToken(UUID account, UUID session, Instant now, Instant sessionExpiry) {
        requireConfigured();
        Instant accessExpiry = now.plus(accessDuration);
        if (sessionExpiry.isBefore(accessExpiry)) accessExpiry = sessionExpiry;
        var jwt = JwtClaimsSet.builder().issuer(ISSUER).audience(List.of(AUDIENCE))
                .subject(account.toString()).issuedAt(now).expiresAt(accessExpiry)
                .id(UUID.randomUUID().toString()).claim("role", "USER").claim("sid", session.toString()).build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), jwt)).getTokenValue();
    }

    public long expiresIn(Instant now, Instant sessionExpiry) {
        return Math.max(0, Math.min(accessDuration.toSeconds(), Duration.between(now, sessionExpiry).toSeconds()));
    }

    public Duration refreshDuration() { return refreshDuration; }

    public String refreshToken(UUID session) {
        requireConfigured();
        String payload = session + "." + randomToken();
        return payload + "." + URL_ENCODER.encodeToString(hmac(refreshKey, payload));
    }

    public UUID verifiedRefreshSession(String token) {
        if (refreshKey == null || token == null || token.length() != 124) return null;
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3 || parts[0].length() != 36 || parts[1].length() != 43 || parts[2].length() != 43) return null;
        try {
            byte[] provided = Base64.getUrlDecoder().decode(parts[2]);
            if (!URL_ENCODER.encodeToString(provided).equals(parts[2])) return null;
            return MessageDigest.isEqual(hmac(refreshKey, parts[0] + "." + parts[1]), provided)
                    ? UUID.fromString(parts[0]) : null;
        } catch (IllegalArgumentException error) { return null; }
    }

    public String randomToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return URL_ENCODER.encodeToString(bytes);
    }

    public byte[] digest(String token) {
        try { return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)); }
        catch (java.security.GeneralSecurityException error) { throw new IllegalStateException(error); }
    }

    private static byte[] hmac(SecretKeySpec key, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(message.getBytes(StandardCharsets.US_ASCII));
        } catch (java.security.GeneralSecurityException error) { throw new IllegalStateException(error); }
    }
}
