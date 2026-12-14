package com.travelplanner.user.service.planner;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.travelplanner.user.dto.request.TripRequests.Style;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.*;

class GeminiAiProviderTest {
    private static final String TEST_KEY = "mock-gemini-http-test-key";
    private final ObjectMapper json = new ObjectMapper();
    private HttpServer server;
    private final AtomicReference<JsonNode> sent = new AtomicReference<>();
    private final AtomicReference<String> receivedKey = new AtomicReference<>();
    private final AtomicReference<URI> receivedUri = new AtomicReference<>();

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
    }

    @AfterEach
    void stop() { server.stop(0); }

    @Test
    void sendsKeyInHeaderAndRequestsStructuredJson() {
        server.createContext("/", exchange -> {
            sent.set(json.readTree(exchange.getRequestBody()));
            receivedKey.set(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
            receivedUri.set(exchange.getRequestURI());
            reply(exchange, 200, envelope("""
                    {"days":[{"day":1,"candidateIds":[1]}]}
                    """));
        });
        var result = provider(true, Duration.ofSeconds(3)).plan(input());
        assertThat(result.days()).containsExactly(new AiProvider.ProposedDay(1, List.of(1)));
        assertThat(receivedKey.get()).isEqualTo(TEST_KEY);
        assertThat(receivedUri.get().toString()).isEqualTo("/v1beta/models/gemini-3.1-flash-lite:generateContent");
        assertThat(sent.get().at("/generationConfig/responseMimeType").asText()).isEqualTo("application/json");
        assertThat(sent.get().at("/generationConfig/responseJsonSchema/properties/days/items/required").isArray()).isTrue();
    }

    @Test
    void mapsAuthorizationQuotaAndMalformedResponsesWithoutLeakingProviderContent() {
        var status = new java.util.concurrent.atomic.AtomicInteger(401);
        var payload = new AtomicReference<>(TEST_KEY);
        server.createContext("/", exchange -> reply(exchange, status.get(), payload.get()));
        var client = provider(true, Duration.ofSeconds(3));
        assertCode(() -> client.plan(input()), "AI_PROVIDER_AUTH", 503);
        status.set(429);
        assertCode(() -> client.plan(input()), "AI_PROVIDER_LIMIT", 429);
        status.set(200);
        for (String value : List.of(
                """
                {"days":[{"day":1,"candidateIds":[1],"travelMinutes":12}]}
                """,
                """
                {"days":[{"day":1,"candidateIds":["1"]}]}
                """,
                """
                {"days":[{"day":1,"candidateIds":[1]}]} {}
                """
        )) {
            payload.set(envelope(value));
            assertCode(() -> client.plan(input()), "AI_OUTPUT_INVALID", 502);
        }
    }

    @Test
    void disabledProviderDoesNotCallHttpAndSlowProviderTimesOut() {
        server.createContext("/", exchange -> {
            try { Thread.sleep(400); } catch (InterruptedException error) { Thread.currentThread().interrupt(); }
            exchange.close();
        });
        assertCode(() -> provider(false, Duration.ofSeconds(2)).plan(input()), "AI_UNAVAILABLE", 503);
        assertCode(() -> provider(true, Duration.ofMillis(100)).plan(input()), "AI_TIMEOUT", 504);
    }

    private GeminiAiProvider provider(boolean enabled, Duration timeout) {
        var base = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/");
        return new GeminiAiProvider(new GeminiProperties(enabled, TEST_KEY, "gemini-3.1-flash-lite", timeout), json, base);
    }

    private AiProvider.Input input() {
        return new AiProvider.Input(1, Style.BALANCED, Mode.WALK, 1, null, List.of(),
                List.of(new AiProvider.Place(1, "Điểm kiểm thử", "Văn hóa", 60, 16.0, 108.0)));
    }

    private String envelope(String text) {
        return json.valueToTree(Map.of("candidates", List.of(Map.of("finishReason", "STOP",
                "content", Map.of("parts", List.of(Map.of("text", text))))))).toString();
    }

    private static void assertCode(Runnable action, String code, int status) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ApiException.class, error -> {
            assertThat(error.code()).isEqualTo(code);
            assertThat(error.status().value()).isEqualTo(status);
            assertThat(error.getMessage()).doesNotContain(TEST_KEY);
            assertThat(error.getCause()).isNull();
        });
    }

    private static void reply(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (var stream = exchange.getResponseBody()) { stream.write(bytes); }
    }
}
