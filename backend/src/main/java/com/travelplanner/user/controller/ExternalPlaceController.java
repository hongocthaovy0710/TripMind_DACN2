package com.travelplanner.user.controller;

import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.PlaceProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.ZoneId;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

import java.util.List;

@RestController
@RequestMapping("/api/v1/places")
public class ExternalPlaceController {
    private record StoredRegion(long id, boolean active) {}

    private final PlaceProvider provider;
    private final JdbcClient jdbc;

    public ExternalPlaceController(PlaceProvider provider, ObjectProvider<JdbcClient> jdbc) {
        this.provider = provider; this.jdbc = jdbc.getIfAvailable();
    }

    public record ResolveRequest(@NotBlank @Size(max=512) String externalId) {}
    public record Destination(long regionId, ExternalPlace place) {}

    @PostMapping("/destination")
    public Destination destination(@Valid @RequestBody ResolveRequest request) {
        if (!GeoapifyClient.validId(request.externalId()))
            throw ApiException.validation("Mã địa điểm ngoài không hợp lệ.");
        ExternalPlace place = provider.verify(request.externalId());
        if (place.countryCode() == null || !place.countryCode().matches("[A-Z]{2}")
                || place.country() == null || place.country().isBlank())
            throw ApiException.validation("Địa điểm chưa có đủ thông tin quốc gia để lưu chuyến đi.");
        if (place.latitude() == null || place.longitude() == null || Math.abs(place.latitude()) > 90
                || Math.abs(place.longitude()) > 180)
            throw ApiException.validation("Địa điểm chưa có tọa độ chính xác để lập lịch trình.");
        String zone = place.timeZone();
        if (zone == null) throw ApiException.validation("Địa điểm chưa có múi giờ. Hãy chọn thành phố hoặc khu vực cụ thể hơn.");
        try { ZoneId.of(zone); } catch (RuntimeException invalid) {
            throw ApiException.validation("Nhà cung cấp chưa trả múi giờ hợp lệ cho địa điểm này.");
        }
        if (jdbc == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "DESTINATION_STORAGE_UNAVAILABLE",
                "Chưa kết nối được cơ sở dữ liệu để lưu điểm đến.");
        String regionName = place.region() == null || place.region().isBlank() ? place.name() : place.region();
        jdbc.sql("INSERT INTO tripmind.countries(code,name) VALUES(:code,:name) ON CONFLICT(code) DO NOTHING")
                .param("code", place.countryCode()).param("name", place.country()).update();
        String digest = digest(request.externalId());
        String mapKey = "geo:" + digest;
        var inserted = jdbc.sql("""
                INSERT INTO tripmind.regions(country_code,kind,code,name,time_zone,map_key,is_active)
                VALUES(:country,'OTHER',:code,:name,:zone,:mapKey,true)
                ON CONFLICT(country_code,map_key) DO NOTHING
                RETURNING id
                """).param("country", place.countryCode()).param("code", "GEO-" + digest.substring(0, 32))
                .param("name", regionName.substring(0, Math.min(150, regionName.length())))
                .param("zone", zone).param("mapKey", mapKey).query(Long.class).optional();
        Long regionId;
        if (inserted.isPresent()) {
            regionId = inserted.get();
        } else {
            StoredRegion existing = jdbc.sql("""
                    SELECT id, is_active FROM tripmind.regions
                    WHERE country_code=:country AND map_key=:mapKey
                    """).param("country", place.countryCode()).param("mapKey", mapKey)
                    .query((row, index) -> new StoredRegion(row.getLong("id"), row.getBoolean("is_active")))
                    .optional().orElseThrow(() -> new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                            "DESTINATION_STORAGE_UNAVAILABLE", "Chưa thể đọc điểm đến đã lưu."));
            if (!existing.active()) throw new ApiException(HttpStatus.CONFLICT,
                    "DESTINATION_INACTIVE", "Điểm đến này hiện chưa khả dụng.");
            regionId = existing.id();
        }
        return new Destination(regionId, place);
    }

    private static String digest(String value) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    @GetMapping("/external/search")
    public List<ExternalPlace> search(@RequestParam(defaultValue = "") String q,
                                      @RequestParam(defaultValue = "") String area,
                                      @RequestParam(defaultValue = "") String category) {
        String term = checked(q);
        String region = checked(area);
        if (term.isEmpty() && region.isEmpty()) throw ApiException.validation("Nhập từ khóa hoặc chọn khu vực để tìm thêm.");
        return provider.search(term, region, category);
    }

    @GetMapping("/autocomplete")
    public List<ExternalPlace> autocomplete(@RequestParam(defaultValue = "") String q) {
        String term = checked(q);
        if (term.isEmpty()) return List.of();
        return provider.autocomplete(term);
    }

    @GetMapping("/external/details")
    public ExternalPlace details(@RequestParam String provider, @RequestParam String externalId) {
        if (!provider.equals("geoapify") || !GeoapifyClient.validId(externalId))
            throw ApiException.validation("Mã địa điểm ngoài không hợp lệ.");
        return this.provider.details(externalId);
    }

    private static String checked(String value) {
        String term = value.strip();
        if (term.length() > 120 || term.length() == 1)
            throw ApiException.validation("Từ khóa và khu vực phải có từ 2 đến 120 ký tự.");
        return term;
    }
}
