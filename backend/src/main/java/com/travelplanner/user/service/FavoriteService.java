package com.travelplanner.user.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.EditorialCatalogRepository;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.PlaceProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class FavoriteService {
    public record Favorite(String key, UUID placeId, String externalId, String slug, String name,
                           String city, String country, String category, String description, String imageUrl,
                           Double latitude, Double longitude, String attribution, String attributionUrl,
                           OffsetDateTime savedAt) {}
    public record Change(boolean favorite) {}

    private final JdbcClient jdbc;
    private final EditorialCatalogRepository catalog;
    private final PlaceProvider provider;
    private final ObjectMapper json;

    public FavoriteService(JdbcClient jdbc, EditorialCatalogRepository catalog, PlaceProvider provider, ObjectMapper json) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.provider = provider;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<Favorite> list(UUID owner) {
        requireReady();
        scope(owner);
        return jdbc.sql("""
            SELECT f.target_key,f.place_id,f.external_id,f.created_at,p.slug,
                   coalesce(p.name,e->>'name') AS name,
                   coalesce(r.name,e->>'region') AS city,
                   coalesce(c.name,e->>'country') AS country,
                   coalesce(k.name,e->>'category') AS category,
                   coalesce(p.description,e->>'address') AS description,
                   (SELECT i.url FROM tripmind.place_images i WHERE i.place_id=p.id ORDER BY i.position,i.id LIMIT 1) AS image_url,
                   coalesce(p.latitude::double precision,(e->>'latitude')::double precision) AS latitude,
                   coalesce(p.longitude::double precision,(e->>'longitude')::double precision) AS longitude,
                   e->>'attribution' AS attribution,e->>'attributionUrl' AS attribution_url
            FROM tripmind.favorite_places f
            LEFT JOIN tripmind.places p ON p.id=f.place_id
            LEFT JOIN tripmind.regions r ON r.id=p.region_id
            LEFT JOIN tripmind.countries c ON c.code=r.country_code
            LEFT JOIN tripmind.place_categories k ON k.id=p.category_id
            CROSS JOIN LATERAL (SELECT f.external_place AS e) snapshot
            WHERE f.account_id=:owner AND (f.external_id IS NOT NULL OR (p.status='PUBLISHED' AND r.is_active AND k.is_active))
            ORDER BY f.created_at DESC,f.target_key
            """).param("owner", owner).query((r, n) -> new Favorite(r.getString("target_key"),
                r.getObject("place_id", UUID.class), r.getString("external_id"), r.getString("slug"),
                r.getString("name"), r.getString("city"), r.getString("country"), r.getString("category"),
                r.getString("description"), r.getString("image_url"), r.getObject("latitude", Double.class),
                r.getObject("longitude", Double.class), r.getString("attribution"), r.getString("attribution_url"),
                r.getObject("created_at", OffsetDateTime.class))).list();
    }

    @Transactional(readOnly = true)
    public Long count(UUID owner) {
        if (!ready()) return null;
        scope(owner);
        return jdbc.sql("SELECT count(*) FROM tripmind.favorite_places WHERE account_id=:owner")
                .param("owner", owner).query(Long.class).single();
    }

    @Transactional
    public Change set(UUID owner, String providerName, String id, boolean favorite) {
        requireReady();
        scope(owner);
        boolean external = "geoapify".equals(providerName);
        UUID placeId = external ? null : catalogId(providerName, id);
        if (external && !GeoapifyClient.validId(id)) throw ApiException.validation("Mã địa điểm không hợp lệ.");
        String key = external ? "geoapify:" + id : placeId.toString();
        if (!favorite) {
            jdbc.sql("DELETE FROM tripmind.favorite_places WHERE account_id=:owner AND target_key=:key")
                    .param("owner", owner).param("key", key).update();
            return new Change(false);
        }
        boolean exists = jdbc.sql("SELECT EXISTS (SELECT 1 FROM tripmind.favorite_places WHERE account_id=:owner AND target_key=:key)")
                .param("owner", owner).param("key", key).query(Boolean.class).single();
        if (exists) return new Change(true);
        String snapshot = null;
        if (external) {
            var place = provider.verify(id);
            if (!id.equals(place.externalId())) throw missing();
            String category = place.categories().stream().anyMatch(s -> s.startsWith("accommodation")) ? "Lưu trú"
                    : place.categories().stream().anyMatch(s -> s.startsWith("catering")) ? "Ăn uống" : "Điểm tham quan";
            try {
                snapshot = json.writeValueAsString(new Snapshot(place.name(), place.region(), place.country(),
                        category, place.address(), place.latitude(), place.longitude(), place.attribution(), place.attributionUrl()));
            } catch (JsonProcessingException error) {
                throw new IllegalStateException("Could not store external place", error);
            }
        } else if (catalog.place(placeId.toString()).isEmpty()) {
            throw missing();
        }
        jdbc.sql("""
            INSERT INTO tripmind.favorite_places(account_id,place_id,external_id,external_place)
            VALUES (:owner,:place,:external,CAST(:snapshot AS jsonb)) ON CONFLICT (account_id,target_key) DO NOTHING
            """).param("owner", owner).param("place", placeId).param("external", external ? id : null)
                .param("snapshot", snapshot).update();
        return new Change(true);
    }

    private boolean ready() {
        return jdbc.sql("""
            SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
              WHERE attrelid=to_regclass('tripmind.favorite_places') AND attname='target_key' AND NOT attisdropped)
            """).query(Boolean.class).single();
    }

    private void requireReady() {
        if (!ready()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "FAVORITES_SCHEMA_PENDING",
                "Danh sách yêu thích đang chờ cập nhật cơ sở dữ liệu.");
    }

    private void scope(UUID owner) {
        jdbc.sql("SELECT set_config('tripmind.account_id',:owner,true)").param("owner", owner.toString())
                .query(String.class).single();
    }

    private static UUID catalogId(String provider, String id) {
        if (!"tripmind".equals(provider)) throw ApiException.validation("Nguồn địa điểm không hợp lệ.");
        try { return UUID.fromString(id); }
        catch (IllegalArgumentException error) { throw ApiException.validation("Mã địa điểm không hợp lệ."); }
    }

    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "PLACE_NOT_FOUND", "Không tìm thấy địa điểm khả dụng.");
    }

    private record Snapshot(String name, String region, String country, String category, String address,
                            Double latitude, Double longitude, String attribution, String attributionUrl) {}
}
