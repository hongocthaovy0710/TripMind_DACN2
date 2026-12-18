package com.travelplanner.user.service.place;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.exception.ApiException;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Component
@EnableConfigurationProperties(GeoapifyProperties.class)
public class GeoapifyClient implements PlaceProvider {
    private static final Map<String, String> CATEGORIES = Map.of(
            "", "tourism.sights", "CULTURE", "tourism.sights,museum", "NATURE", "natural,leisure.park",
            "ENTERTAINMENT", "entertainment,leisure", "OTHER", "tourism.attraction",
            "FOOD", "catering.restaurant", "HOTEL", "accommodation.hotel", "TRANSIT", "public_transport");
    private static final int MAX_DAILY_REQUEST_BUDGET = 300;
    private static final int MAX_REQUESTS_PER_SECOND = 2;
    private static final long REQUEST_WINDOW = TimeUnit.SECONDS.toNanos(1);
    private static final long MAX_QUEUE_WAIT = TimeUnit.SECONDS.toNanos(4);
    private static final int VERIFIED_LIMIT = 200;
    private static final long VERIFIED_TTL = TimeUnit.MINUTES.toNanos(10);
    private record Observation(ExternalPlace place, long observedAt) {}
    private final GeoapifyProperties config;
    private final ObjectMapper json;
    private final HttpClient http;
    private final Semaphore inFlight = new Semaphore(2, true);
    private final LinkedHashMap<String, Observation> observations = new LinkedHashMap<>(16, 0.75f, true);
    private LocalDate quotaDay = LocalDate.now(ZoneOffset.UTC);
    private int dailyBudgetUsed;
    private final long[] recentRequests = new long[MAX_REQUESTS_PER_SECOND];
    private int nextRequestSlot;

    public GeoapifyClient(GeoapifyProperties config, ObjectMapper json) {
        this.config = config;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(config.connectTimeout())
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    @Override
    public List<ExternalPlace> search(String term, String area, String category) {
        if (!CATEGORIES.containsKey(category)) throw ApiException.validation("Danh mục Geoapify không hợp lệ.");
        if (area.isEmpty() && category.isEmpty()) return geocode("/v1/geocode/search", term, 12);
        var anchors = geocode("/v1/geocode/search", area.isEmpty() ? term : area, 1);
        if (anchors.isEmpty()) return List.of();
        var anchor = anchors.get(0);
        if (anchor.longitude() == null || anchor.latitude() == null) return List.of();
        String center = anchor.longitude() + "," + anchor.latitude();
        var params = new LinkedHashMap<>(Map.of("categories", CATEGORIES.get(category), "limit", "70",
                "filter", "circle:" + center + ",15000", "bias", "proximity:" + center, "lang", "vi"));
        if (!area.isEmpty() && !term.isEmpty()) params.put("name", term);
        return places(get("/v2/places", params).path("features"), true);
    }

    @Override
    public List<ExternalPlace> autocomplete(String term) {
        return geocode("/v1/geocode/autocomplete", term, 5);
    }

    private List<ExternalPlace> geocode(String path, String term, int limit) {
        return places(get(path, Map.of("text", term, "lang", "vi",
                "limit", Integer.toString(limit), "format", "geojson")).path("features"), true);
    }

    @Override
    public ExternalPlace details(String id) {
        var matches = places(get("/v2/place-details", Map.of("id", id, "features", "details", "lang", "vi"))
                .path("features"), false);
        var place = matches.stream().filter(result -> id.equals(result.externalId())).findFirst()
                .or(() -> matches.size() == 1 ? Optional.of(matches.get(0)) : Optional.empty())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "EXTERNAL_PLACE_NOT_FOUND",
                        "Geoapify chưa có chi tiết cho địa điểm này."));
        // A lookup by ID can return a single result with a different ID. Keep the ID used by the caller.
        if (!id.equals(place.externalId())) {
            place = new ExternalPlace(place.provider(), id, place.name(), place.address(), place.region(),
                    place.latitude(), place.longitude(), place.categories(), place.openingHours(), place.website(),
                    place.phone(), place.attribution(), place.attributionUrl(), place.country(), place.countryCode(),
                    place.timeZone());
        }
        remember(id, place);
        return place;
    }

    @Override
    public ExternalPlace verify(String id) {
        synchronized (observations) {
            var found = observations.get(id);
            if (found != null && System.nanoTime()-found.observedAt() < VERIFIED_TTL) return found.place();
        }
        return details(id);
    }

    private void remember(String id, ExternalPlace place) {
        synchronized (observations) {
            observations.put(id,new Observation(place,System.nanoTime()));
            if (observations.size() > VERIFIED_LIMIT) observations.remove(observations.keySet().iterator().next());
        }
    }

    JsonNode get(String path, Map<String, String> params) {
        return request(path, params, null, 1);
    }

    JsonNode post(String path, String body, int quotaCost) {
        return request(path, Map.of(), body, quotaCost);
    }

    private JsonNode request(String path, Map<String, String> params, String body, int quotaCost) {
        if (!config.enabled() || config.apiKey() == null || config.apiKey().isBlank())
            throw unavailable("GEOAPIFY_DISABLED", "Dịch vụ Geoapify chưa được cấu hình.");
        long deadline = System.nanoTime() + MAX_QUEUE_WAIT;
        boolean acquired = false;
        try {
            acquired = inFlight.tryAcquire(MAX_QUEUE_WAIT, TimeUnit.NANOSECONDS);
            if (!acquired) throw busy();
            reserveRequest(quotaCost, deadline);
            var uri = UriComponentsBuilder.fromUri(config.baseUrl()).path(path);
            var values = new LinkedHashMap<>(params);
            values.put("apiKey", config.apiKey());
            values.forEach((name, value) -> uri.queryParam(name, "{" + name + "}"));
            var builder = HttpRequest.newBuilder(uri.encode().buildAndExpand(values).toUri())
                    .timeout(config.readTimeout()).header("Accept", "application/json");
            if (body == null) builder.GET();
            else builder.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body));
            var request = builder.build();
            var pending = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            HttpResponse<String> response;
            try {
                response = pending.get(config.readTimeout().toMillis(), TimeUnit.MILLISECONDS);
            } catch (TimeoutException | InterruptedException error) {
                pending.cancel(true);
                throw error;
            }
            return switch (response.statusCode()) {
                case 200 -> {
                    var payload = json.readTree(response.body());
                    if (payload == null || !payload.isObject() || (body == null && !payload.path("features").isArray()))
                        throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify tạm thời không phản hồi.");
                    yield payload;
                }
                case 401, 403 -> throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify chưa sẵn sàng. Hãy thử lại sau.");
                case 404 -> {
                    if (path.equals("/v2/place-details"))
                        throw new ApiException(HttpStatus.NOT_FOUND, "EXTERNAL_PLACE_NOT_FOUND", "Geoapify chưa có chi tiết cho địa điểm này.");
                    throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify tạm thời không phản hồi.");
                }
                case 429 -> throw limited();
                default -> throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify tạm thời không phản hồi.");
            };
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw unavailable("GEOAPIFY_UNAVAILABLE", "Yêu cầu Geoapify đã bị gián đoạn.");
        } catch (TimeoutException error) {
            throw timeout();
        } catch (ExecutionException error) {
            if (error.getCause() instanceof java.net.http.HttpTimeoutException) throw timeout();
            throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify tạm thời không phản hồi.");
        } catch (IOException | IllegalArgumentException error) {
            throw unavailable("GEOAPIFY_UNAVAILABLE", "Geoapify tạm thời không phản hồi.");
        } finally {
            if (acquired) inFlight.release();
        }
    }

    private synchronized void reserveRequest(int quotaCost, long deadline) throws InterruptedException {
        while (true) {
            LocalDate today = LocalDate.now(ZoneOffset.UTC);
            if (!today.equals(quotaDay)) {
                quotaDay = today;
                dailyBudgetUsed = 0;
            }
            if (quotaCost > MAX_DAILY_REQUEST_BUDGET - dailyBudgetUsed)
                throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "GEOAPIFY_DAILY_LIMIT",
                        "TripMind đã dùng hết lượt Geoapify trong ngày. Hãy thử lại vào ngày tiếp theo.");

            long now = System.nanoTime();
            long previous = recentRequests[nextRequestSlot];
            long delay = previous == 0 ? 0 : REQUEST_WINDOW - (now - previous);
            long remainingWait = deadline - now;
            if (remainingWait <= 0 || delay > remainingWait) throw busy();
            if (delay <= 0) {
                recentRequests[nextRequestSlot] = now;
                nextRequestSlot = (nextRequestSlot + 1) % MAX_REQUESTS_PER_SECOND;
                dailyBudgetUsed += quotaCost;
                return;
            }
            TimeUnit.NANOSECONDS.timedWait(this, delay);
        }
    }

    private List<ExternalPlace> places(JsonNode features, boolean requireCountry) {
        var unique = new LinkedHashMap<String, ExternalPlace>();
        for (JsonNode feature : features) {
            JsonNode p = feature.path("properties");
            String id = text(p, "place_id");
            String country = text(p, "country_code");
            if (!validId(id) || (requireCountry && country == null))
                continue;
            String address = text(p, "formatted");
            String name = first(text(p, "name"), first(text(p, "address_line1"), address));
            if (name == null) continue;
            JsonNode original = p.path("datasource").path("raw");
            var categories = new ArrayList<String>();
            for (JsonNode category : p.path("categories")) {
                if (category.isTextual() && category.textValue().matches("[a-z0-9_.-]{1,100}"))
                    categories.add(category.textValue());
            }
            unique.putIfAbsent(id, new ExternalPlace("geoapify", id, name, address,
                    first(text(p, "city"), first(text(p, "county"), text(p, "state"))),
                    coordinate(p, "lat", 90), coordinate(p, "lon", 180), categories,
                    first(text(p, "opening_hours"), text(original, "opening_hours")),
                    webLink(first(text(p, "website"), first(text(p.path("contact"), "website"), text(original, "website")))),
                    first(text(p.path("contact"), "phone"), first(text(p, "phone"), text(original, "phone"))),
                    text(p.path("datasource"), "attribution"), webLink(text(p.path("datasource"), "url")),
                    text(p, "country"), country == null ? null : country.toUpperCase(java.util.Locale.ROOT),
                    text(p.path("timezone"), "name")));
        }
        unique.forEach(this::remember);
        return List.copyOf(unique.values());
    }

    public static boolean validId(String id) { return id != null && id.matches("[0-9a-f]{16,512}"); }

    private String text(JsonNode parent, String field) {
        String value = parent.path(field).textValue();
        if (value == null || value.isBlank() || value.contains(config.apiKey())) return null;
        return value.strip();
    }

    private static String first(String a, String b) { return a != null ? a : b; }

    private static Double coordinate(JsonNode node, String field, int limit) {
        var fieldValue = node.path(field);
        double value = fieldValue.asDouble(Double.NaN);
        return Double.isFinite(value) && Math.abs(value) <= limit ? value : null;
    }

    private static String webLink(String value) {
        if (value == null) return null;
        try {
            URI url = URI.create(value);
            return ("https".equalsIgnoreCase(url.getScheme()) || "http".equalsIgnoreCase(url.getScheme()))
                    && url.getHost() != null && url.getUserInfo() == null ? value : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private static ApiException unavailable(String code, String message) {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, code, message);
    }

    private static ApiException limited() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "GEOAPIFY_LIMIT", "Geoapify đang đạt giới hạn. Hãy thử lại sau.");
    }

    private static ApiException busy() {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, "GEOAPIFY_BUSY",
                "TripMind đang xử lý nhiều yêu cầu địa điểm. Hãy thử lại sau vài giây.");
    }

    private static ApiException timeout() {
        return new ApiException(HttpStatus.GATEWAY_TIMEOUT, "GEOAPIFY_TIMEOUT", "Geoapify phản hồi quá lâu. Hãy thử lại.");
    }
}
