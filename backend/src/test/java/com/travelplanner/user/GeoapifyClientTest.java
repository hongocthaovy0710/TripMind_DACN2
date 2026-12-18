package com.travelplanner.user;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.GeoapifyProperties;
import com.travelplanner.user.service.place.GeoapifyRouteMatrixProvider;
import com.travelplanner.user.service.place.GeoapifyRoutingProvider;
import com.travelplanner.user.service.place.RouteMatrixProvider;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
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
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GeoapifyClientTest {
    private static final String MOCK_KEY = "server-test-key";
    private static final String FIXTURE = """
            {"properties":{"place_id":"0123456789abcdef","name":"Điểm thử","country":"Việt Nam","country_code":"vn","city":"Đà Nẵng","lat":16,"lon":108,
            "timezone":{"name":"Asia/Ho_Chi_Minh"},
            "website":"https://example.invalid/?apiKey=server-test-key","categories":["natural"],
            "datasource":{"attribution":"© OpenStreetMap","raw":{"opening_hours":"Mo-Fr 08:00-16:00"}}}}
            """;
    private static final String RESPONSE = "{\"features\":[" + FIXTURE + "," + FIXTURE + "]}";
    private HttpServer server;
    private final ConcurrentLinkedQueue<URI> requests = new ConcurrentLinkedQueue<>();

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
    }

    @AfterEach
    void stop() { server.stop(0); }

    @Test
    void routeMatrixPostsLonLatAndKeepsUnreachableCellsUnknown() {
        var mapper = new ObjectMapper();
        var requestBody = new java.util.concurrent.atomic.AtomicReference<com.fasterxml.jackson.databind.JsonNode>();
        server.createContext("/v1/routematrix", exchange -> {
            requestBody.set(mapper.readTree(exchange.getRequestBody()));
            reply(exchange, 200, """
                    {"sources_to_targets":[[{"source_index":0,"target_index":0,"distance":841,"time":123.5},
                                            {"source_index":0,"target_index":1,"distance":null,"time":null}]]}
                    """);
        });
        var provider = new GeoapifyRouteMatrixProvider(client(Duration.ofSeconds(3)), mapper);
        var cells = provider.matrix(List.of(new Coordinate(16,108.2)), List.of(new Coordinate(16.1,108.3), new Coordinate(16.2,108.4)), Mode.WALK);
        assertThat(requests.remove().getPath()).isEqualTo("/v1/routematrix");
        assertThat(requestBody.get().at("/mode").asText()).isEqualTo("walk");
        assertThat(requestBody.get().at("/sources/0/location/0").asDouble()).isEqualTo(108.2);
        assertThat(requestBody.get().at("/sources/0/location/1").asDouble()).isEqualTo(16);
        assertThat(cells).containsExactly(new RouteMatrixProvider.Cell(0,0,RouteMatrixProvider.Status.AVAILABLE,841.0,123.5),
                new RouteMatrixProvider.Cell(0,1,RouteMatrixProvider.Status.NO_ROUTE,null,null));
    }

    @Test
    void scopesPlacesByCategoryAndDropsDuplicateProviderIds() {
        server.createContext("/", exchange -> reply(exchange, 200, RESPONSE));
        var places = client(Duration.ofSeconds(3)).search("", "Đà Nẵng", "NATURE");
        assertThat(places).hasSize(1);
        var place = places.get(0);
        assertThat(place.latitude()).isEqualTo(16);
        assertThat(place.country()).isEqualTo("Việt Nam");
        assertThat(place.countryCode()).isEqualTo("VN");
        assertThat(place.timeZone()).isEqualTo("Asia/Ho_Chi_Minh");
        assertThat(place.website()).isNull();
        assertThat(place.openingHours()).isEqualTo("Mo-Fr 08:00-16:00");
        var geocode = requests.remove();
        assertThat(geocode.getPath()).isEqualTo("/v1/geocode/search");
        assertThat(geocode.getQuery()).contains("Đà Nẵng").doesNotContain("countrycode");
        var poi = requests.remove();
        assertThat(poi.getPath()).isEqualTo("/v2/places");
        assertThat(poi.getQuery()).contains("categories=natural,leisure.park", "circle:108.0,16.0,15000", "limit=70")
                .doesNotContain("countrycode");
        assertThat(requests).isEmpty();
    }

    @Test
    void queuesConcurrentTravelSuggestionsWithinTheSharedRateLimit() throws Exception {
        server.createContext("/", exchange -> reply(exchange, 200, RESPONSE));
        var geoapify = client(Duration.ofSeconds(3));
        var executor = Executors.newFixedThreadPool(3);
        try {
            var hotels = executor.submit(() -> geoapify.search("", "Đà Nẵng", "HOTEL"));
            var food = executor.submit(() -> geoapify.search("", "Đà Nẵng", "FOOD"));
            var activities = executor.submit(() -> geoapify.search("", "Đà Nẵng", "ENTERTAINMENT"));
            assertThat(hotels.get(8, TimeUnit.SECONDS)).hasSize(1);
            assertThat(food.get(8, TimeUnit.SECONDS)).hasSize(1);
            assertThat(activities.get(8, TimeUnit.SECONDS)).hasSize(1);
        } finally {
            executor.shutdownNow();
        }
        assertThat(requests).hasSize(6);
    }

    @Test
    void searchesAndReturnsPlacesOutsideVietnam() {
        String paris = FIXTURE.replace("\"country_code\":\"vn\"", "\"country_code\":\"fr\"")
                .replace("Điểm thử", "Tour Eiffel");
        server.createContext("/", exchange -> reply(exchange, 200, "{\"features\":[" + paris + "]}"));
        var places = client(Duration.ofSeconds(3)).search("", "Paris", "HOTEL");
        assertThat(places).hasSize(1).first().satisfies(place -> assertThat(place.name()).isEqualTo("Tour Eiffel"));
        assertThat(requests.remove().getQuery()).doesNotContain("countrycode");
        assertThat(requests.remove().getQuery()).contains("accommodation.hotel").doesNotContain("countrycode");
    }

    @Test
    void verifiesRecentlyObservedProviderResultsWithoutAdditionalRequest() {
        server.createContext("/", exchange -> reply(exchange, 200, RESPONSE));
        var geoapify = client(Duration.ofSeconds(3));
        var match = geoapify.search("Đà Nẵng", "", "").get(0);
        assertThat(geoapify.verify(match.externalId())).isEqualTo(match);
        assertThat(requests).hasSize(1);
    }

    @Test
    void readsAutocompleteAndDetailsOnlyWhenRequested() {
        server.createContext("/", exchange -> reply(exchange, 200, RESPONSE));
        var geoapify = client(Duration.ofSeconds(3));
        var place = geoapify.autocomplete("Da Nang").get(0);
        assertThat(requests.remove().getPath()).isEqualTo("/v1/geocode/autocomplete");
        geoapify.details(place.externalId());
        assertThat(requests.remove().getPath()).isEqualTo("/v2/place-details");
    }

    @Test
    void preservesRequestedIdWhenDetailsReturnOneResultUnderAnotherId() {
        server.createContext("/v2/place-details", exchange -> reply(exchange, 200, RESPONSE));
        var geoapify = client(Duration.ofSeconds(3));
        String requestedId = "fedcba9876543210";

        var details = geoapify.details(requestedId);

        assertThat(details.externalId()).isEqualTo(requestedId);
        assertThat(details.name()).isEqualTo("Điểm thử");
        assertThat(geoapify.verify(requestedId)).isEqualTo(details);
        assertThat(requests).hasSize(1);
        assertThat(requests.remove().getQuery()).contains("id=" + requestedId);
    }

    @Test
    void sanitizesProviderFailuresAndSurfacesRateLimit() {
        server.createContext("/v1/geocode/search", exchange -> reply(exchange, 403, MOCK_KEY));
        server.createContext("/v1/geocode/autocomplete", exchange -> reply(exchange, 429, MOCK_KEY));
        var geoapify = client(Duration.ofSeconds(3));
        assertThatThrownBy(() -> geoapify.search("Hội An", "", "")).isInstanceOfSatisfying(ApiException.class, error -> {
            assertThat(error.status().value()).isEqualTo(503);
            assertThat(error.getMessage()).doesNotContain(MOCK_KEY);
            assertThat(error.getCause()).isNull();
        });
        assertThatThrownBy(() -> geoapify.autocomplete("Hội An")).isInstanceOfSatisfying(ApiException.class,
                error -> {
                    assertThat(error.status().value()).isEqualTo(429);
                    assertThat(error.code()).isEqualTo("GEOAPIFY_LIMIT");
                });
    }

    @Test
    void mapsTimeoutWithoutExposingRequestUri() {
        server.createContext("/", exchange -> {
            exchange.sendResponseHeaders(200, 10);
            exchange.getResponseBody().flush();
            try { Thread.sleep(550); } catch (InterruptedException error) { Thread.currentThread().interrupt(); }
            exchange.close();
        });
        assertThatThrownBy(() -> client(Duration.ofMillis(150)).search("Hội An", "", ""))
                .isInstanceOfSatisfying(ApiException.class, error -> {
                    assertThat(error.status().value()).isEqualTo(504);
                    assertThat(error.getMessage()).doesNotContain(MOCK_KEY);
                    assertThat(error.getCause()).isNull();
                });
    }

    @Test
    void routesOrderedWaypointsWithMetricUnitsAndSharesPlacesQuota() {
        server.createContext("/v1/routing", exchange -> reply(exchange, 200, """
                {"features":[{"properties":{"distance":845,"time":120.5,"legs":[{"distance":845,"time":120.5}]},
                  "geometry":{"type":"MultiLineString","coordinates":[[[108.2,16.0],[108.3,16.1]]]}}]}
                """));
        server.createContext("/v1/geocode/autocomplete", exchange -> reply(exchange, 200, RESPONSE));
        var client = client(Duration.ofSeconds(3));
        var provider = new GeoapifyRoutingProvider(client);
        var route = provider.route(List.of(new Coordinate(16,108.2), new Coordinate(16.1,108.3)), Mode.MOTORBIKE);
        assertThat(route.distanceMeters()).isEqualTo(845);
        assertThat(route.durationSeconds()).isEqualTo(120.5);
        assertThat(route.legs()).hasSize(1);
        assertThat(route.geometry().coordinates().get(0).get(0)).containsExactly(108.2, 16.0);
        var request = requests.remove();
        assertThat(request.getPath()).isEqualTo("/v1/routing");
        assertThat(request.getQuery()).contains("waypoints=16.0,108.2|16.1,108.3", "mode=motorcycle", "units=metric",
                "format=geojson", "optimize_stops=false", "intermediate_waypoint_mode=stopover");
        client.autocomplete("Hội An");
        var nextRoute = provider.route(List.of(new Coordinate(16,108), new Coordinate(16.1,108.1)), Mode.BIKE);
        assertThat(nextRoute.distanceMeters()).isEqualTo(845);
        assertThat(requests).extracting(URI::getPath).containsExactly("/v1/geocode/autocomplete", "/v1/routing");
    }

    @Test
    void returnsNoRouteWithoutFabricatingLinesAndRejectsInvalidCoordinates() {
        server.createContext("/v1/routing", exchange -> reply(exchange, 200, """
                {"features":[]}
                """));
        var provider = new GeoapifyRoutingProvider(client(Duration.ofSeconds(3)));
        assertThatThrownBy(() -> new Coordinate(108, 16)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Coordinate(16, Double.NaN)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Coordinate(16, 181)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> provider.route(List.of(new Coordinate(16,108)), Mode.WALK))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.status().value()).isEqualTo(400));
        assertThatThrownBy(() -> provider.route(List.of(new Coordinate(16,108), new Coordinate(16.1,108.1)), Mode.WALK))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code()).isEqualTo("GEOAPIFY_NO_ROUTE"));
        assertThat(requests).hasSize(1);
    }

    private GeoapifyClient client(Duration timeout) {
        URI base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
        return new GeoapifyClient(new GeoapifyProperties(true, MOCK_KEY, base, Duration.ofSeconds(2), timeout),
                new ObjectMapper());
    }

    private void reply(HttpExchange exchange, int status, String body) throws IOException {
        requests.add(exchange.getRequestURI());
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        try (exchange) {
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
        }
    }
}
