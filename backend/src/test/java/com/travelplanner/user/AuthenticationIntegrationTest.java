package com.travelplanner.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.security.TokenService;
import com.travelplanner.user.service.EmailService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.security.SecureRandom;
import java.sql.DriverManager;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfEnvironmentVariable(named = "TRIPMIND_PG_IT_PORT", matches = "[0-9]{1,5}")
@SpringBootTest(properties = "debug=false")
@AutoConfigureMockMvc
@ActiveProfiles("schema-validate")
class AuthenticationIntegrationTest {
    private static final String AUTH = "/api/v1/auth";
    private static final String ME = "/api/v1/me";
    private static final String ORIGIN = "http://localhost:8081";
    private static final String PASSWORD = "TripMind9#fixture";
    private static final String NEW_PASSWORD = "TripMind9#next";
    private static final String SIGNING_KEY = testSigningKey();

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TokenService tokens;
    @MockitoBean EmailService emailService;

    @DynamicPropertySource
    static void configuration(DynamicPropertyRegistry registry) {
        LocalPostgresMigrationTest.localDatabase(registry);
        registry.add("tripmind.auth.secret", () -> SIGNING_KEY);
        registry.add("tripmind.cors.allowed-origins", () -> ORIGIN);
    }

    @Test
    void registersOnlyUserValidatesInputAndRejectsDuplicateEmail() throws Exception {
        String email = email();
        postJson("/register", Map.of("email", email.toUpperCase(java.util.Locale.ROOT), "password", PASSWORD, "displayName", "Minh Anh"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.role").value("USER")).andExpect(jsonPath("$.passwordHash").doesNotExist());
        postJson("/register", Map.of("email", email, "password", PASSWORD, "displayName", "Minh Anh"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_IN_USE"));
        postJson("/register", Map.of("email", "invalid", "password", PASSWORD, "displayName", "Minh Anh"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
        postJson("/register", Map.of("email", email(), "password", "short", "displayName", "Minh Anh"))
                .andExpect(status().isBadRequest());
        postJson("/register", Map.of("email", email(), "password", "ắ".repeat(30), "displayName", "Minh Anh"))
                .andExpect(status().isBadRequest());
        postJson("/register", Map.of("email", email(), "password", PASSWORD, "displayName", "Minh Anh", "role", "ADMIN"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void authenticatesOnlyActiveUsersAndRejectsForgedOrExpiredAccessTokens() throws Exception {
        String email = registeredEmail();
        JsonNode pair = login(email, PASSWORD);
        String access = pair.get("accessToken").asText();
        var jwt = tokens.decode(access);
        mvc.perform(get(ME)).andExpect(status().isUnauthorized());
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + access))
                .andExpect(status().isOk()).andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.passwordHash").doesNotExist()).andExpect(jsonPath("$.refreshTokenHash").doesNotExist());
        mvc.perform(get("/api/v1/admin/users").header(HttpHeaders.AUTHORIZATION, "Bearer " + access))
                .andExpect(status().isForbidden());

        int signature = access.lastIndexOf('.') + 1;
        String forged = access.substring(0, signature) + (access.charAt(signature) == 'A' ? 'B' : 'A')
                + access.substring(signature + 1);
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + forged)).andExpect(status().isUnauthorized());
        String expired = tokens.accessToken(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getClaimAsString("sid")),
                Instant.now().minusSeconds(1200), Instant.now().plusSeconds(3600));
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + expired)).andExpect(status().isUnauthorized());

        postJson("/login", Map.of("email", email, "password", "wrong-password"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        postJson("/login", Map.of("email", email(), "password", "wrong-password"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        migrationUpdate("UPDATE tripmind.accounts SET status='SUSPENDED' WHERE email=?", email);
        postJson("/login", Map.of("email", email, "password", PASSWORD))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + access)).andExpect(status().isUnauthorized());
        migrationUpdate("UPDATE tripmind.accounts SET status='ACTIVE', role='ADMIN' WHERE email=?", email);
        postJson("/login", Map.of("email", email, "password", PASSWORD)).andExpect(status().isUnauthorized());
    }

    @Test
    void rotatesRefreshAndRevokesTheSessionOnReplayOrLogout() throws Exception {
        String email = registeredEmail();
        JsonNode pair = login(email, PASSWORD);
        String original = pair.get("refreshToken").asText();
        JsonNode rotated = response(postJson("/refresh", Map.of("refreshToken", original)).andExpect(status().isOk()));
        String replacement = rotated.get("refreshToken").asText();
        assertThat(replacement.equals(original)).isFalse();
        postJson("/refresh", Map.of("refreshToken", original)).andExpect(status().isUnauthorized());
        postJson("/refresh", Map.of("refreshToken", replacement)).andExpect(status().isUnauthorized());
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + rotated.get("accessToken").asText()))
                .andExpect(status().isUnauthorized());

        JsonNode another = login(email, PASSWORD);
        postJson("/logout", Map.of("refreshToken", another.get("refreshToken").asText())).andExpect(status().isNoContent());
        postJson("/refresh", Map.of("refreshToken", another.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        JsonNode old = login(email, PASSWORD);
        UUID sid = tokens.verifiedRefreshSession(old.get("refreshToken").asText());
        migrationUpdate("UPDATE tripmind.auth_sessions SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE id=?", sid);
        postJson("/refresh", Map.of("refreshToken", old.get("refreshToken").asText())).andExpect(status().isUnauthorized());
    }

    @Test
    void usesHttpOnlyWebCookieAndRequiresExplicitOriginAndClientHeader() throws Exception {
        String email = registeredEmail();
        var login = mvc.perform(webPost("/login").content(json.writeValueAsBytes(Map.of("email", email, "password", PASSWORD))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, org.hamcrest.Matchers.containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, org.hamcrest.Matchers.containsString("SameSite=Lax")))
                .andReturn();
        Cookie cookie = new Cookie("tripmind_refresh", login.getResponse().getHeader(HttpHeaders.SET_COOKIE).split("[=;]", 3)[1]);
        mvc.perform(post(AUTH + "/refresh").cookie(cookie)).andExpect(status().isForbidden());
        mvc.perform(post(AUTH + "/refresh").header("X-TripMind-Client", "web").cookie(cookie)).andExpect(status().isForbidden());
        mvc.perform(post(AUTH + "/refresh").header(HttpHeaders.ORIGIN, "https://invalid.example").cookie(cookie))
                .andExpect(status().isForbidden());
        mvc.perform(webPost("/refresh").cookie(cookie).content("{}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isString()).andExpect(jsonPath("$.refreshToken").doesNotExist());
        mvc.perform(options(AUTH + "/refresh").header(HttpHeaders.ORIGIN, ORIGIN)
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "X-TripMind-Client,Content-Type"))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));
    }

    @Test
    void concurrentRefreshHasOneWinnerAndRevokesOnReplay() throws Exception {
        JsonNode pair = login(registeredEmail(), PASSWORD);
        var body = Map.of("refreshToken", pair.get("refreshToken").asText());
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<org.springframework.test.web.servlet.MvcResult> refresh = () -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Barrier timed out");
                return postJson("/refresh", body).andReturn();
            };
            var first = executor.submit(refresh);
            var second = executor.submit(refresh);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            var firstResponse = first.get(10, TimeUnit.SECONDS).getResponse();
            var secondResponse = second.get(10, TimeUnit.SECONDS).getResponse();
            assertThat(java.util.List.of(firstResponse.getStatus(), secondResponse.getStatus()))
                    .containsExactlyInAnyOrder(200, 401);
            var winner = firstResponse.getStatus() == 200 ? firstResponse : secondResponse;
            String access = json.readTree(winner.getContentAsByteArray()).get("accessToken").asText();
            mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, "Bearer " + access))
                    .andExpect(status().isUnauthorized());
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void updatesOnlyOwnProfileAndChangesPasswordWithSessionRevocation() throws Exception {
        String email = registeredEmail();
        JsonNode first = login(email, PASSWORD);
        String bearer = "Bearer " + first.get("accessToken").asText();
        JsonNode stranger = login(registeredEmail(), PASSWORD);
        UUID strangerSession = tokens.verifiedRefreshSession(stranger.get("refreshToken").asText());
        mvc.perform(delete(ME + "/sessions/" + strangerSession).header(HttpHeaders.AUTHORIZATION, bearer)).andExpect(status().isNotFound());
        mvc.perform(get(ME + "/sessions").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].current").value(true));
        mvc.perform(patch(ME).header(HttpHeaders.AUTHORIZATION, bearer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"displayName\":\"Tên mới\",\"bio\":\"Đi biển\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.displayName").value("Tên mới"));
        mvc.perform(patch(ME).header(HttpHeaders.AUTHORIZATION, bearer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"bio\":null}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.displayName").value("Tên mới"));
        mvc.perform(patch(ME).header(HttpHeaders.AUTHORIZATION, bearer).contentType(MediaType.APPLICATION_JSON)
                .content("{\"role\":\"ADMIN\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(AUTH + "/change-password").header(HttpHeaders.AUTHORIZATION, bearer).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsBytes(Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD))))
                .andExpect(status().isNoContent());
        mvc.perform(get(ME).header(HttpHeaders.AUTHORIZATION, bearer)).andExpect(status().isUnauthorized());
        postJson("/refresh", Map.of("refreshToken", first.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        login(email, NEW_PASSWORD);
    }

    @Test
    void resetsPasswordUsingOnlyAnUnexpiredOneTimeEmailTokenAndLimitsRequests() throws Exception {
        String email = registeredEmail();
        JsonNode first = login(email, PASSWORD);
        when(emailService.available()).thenReturn(true);
        postJson("/forgot-password", Map.of("email", email)).andExpect(status().isAccepted()).andExpect(content().string(""));
        String token = resetTokenFromMail(email, 1);
        var reset = Map.of("token", token, "newPassword", NEW_PASSWORD);
        postJson("/reset-password", reset).andExpect(status().isNoContent());
        postJson("/reset-password", reset).andExpect(status().isBadRequest());
        postJson("/refresh", Map.of("refreshToken", first.get("refreshToken").asText())).andExpect(status().isUnauthorized());
        login(email, NEW_PASSWORD);
        postJson("/forgot-password", Map.of("email", email)).andExpect(status().isAccepted());
        String expired = resetTokenFromMail(email, 2);
        migrationUpdate("""
                UPDATE tripmind.password_reset_tokens SET created_at=now()-interval '1 day',expires_at=now()-interval '1 hour'
                WHERE token_hash=?
                """, tokens.digest(expired));
        postJson("/reset-password", Map.of("token", expired, "newPassword", PASSWORD)).andExpect(status().isBadRequest());
        postJson("/forgot-password", Map.of("email", email)).andExpect(status().isAccepted());
        postJson("/forgot-password", Map.of("email", email)).andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
        postJson("/forgot-password", Map.of("email", email())).andExpect(status().isAccepted()).andExpect(content().string(""));
    }

    private String resetTokenFromMail(String address, int count) {
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(emailService, timeout(5000).times(count)).sendPasswordReset(eq(address), link.capture());
        return link.getValue().split("#token=", 2)[1];
    }

    private ResultActions postJson(String path, Map<String, ?> data) throws Exception {
        return mvc.perform(post(AUTH + path).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(data)));
    }

    private MockHttpServletRequestBuilder webPost(String path) {
        return post(AUTH + path).contentType(MediaType.APPLICATION_JSON).header(HttpHeaders.ORIGIN, ORIGIN)
                .header("X-TripMind-Client", "web");
    }

    private JsonNode response(ResultActions actions) throws Exception {
        return json.readTree(actions.andReturn().getResponse().getContentAsByteArray());
    }

    private JsonNode login(String email, String password) throws Exception {
        return response(postJson("/login", Map.of("email", email, "password", password)).andExpect(status().isOk()));
    }

    private String registeredEmail() throws Exception {
        String email = email();
        postJson("/register", Map.of("email", email, "password", PASSWORD, "displayName", "Test TripMind"))
                .andExpect(status().isCreated());
        return email;
    }

    private static void migrationUpdate(String sql, Object value) throws Exception {
        String url = "jdbc:postgresql://127.0.0.1:" + Integer.parseInt(System.getenv("TRIPMIND_PG_IT_PORT")) + "/tripmind_phase02_test";
        try (var connection = DriverManager.getConnection(url, "tripmind_test_migrator", System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"));
             var statement = connection.prepareStatement(sql)) {
            statement.setObject(1, value);
            assertThat(statement.executeUpdate()).isOne();
        }
    }

    private static String email() { return UUID.randomUUID() + "@example.invalid"; }

    private static String testSigningKey() {
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        return Base64.getEncoder().encodeToString(random);
    }
}
