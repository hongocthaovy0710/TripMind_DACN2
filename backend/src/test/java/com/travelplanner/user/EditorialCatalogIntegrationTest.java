package com.travelplanner.user;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.repository.EditorialCatalogRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.Base64;
import java.util.HashSet;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfEnvironmentVariable(named = "TRIPMIND_PG_IT_PORT", matches = "[0-9]{1,5}")
@SpringBootTest(properties = {"debug=false", "tripmind.geoapify.enabled=false"})
@AutoConfigureMockMvc
@ActiveProfiles("schema-validate")
class EditorialCatalogIntegrationTest {
    private static final String API = "/api/v1";
    private static final String PASSWORD = "TripMind8#catalog-fixture";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired EditorialCatalogRepository catalog;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", EditorialCatalogIntegrationTest::url);
        registry.add("spring.datasource.username", () -> "tripmind_test_user");
        registry.add("spring.datasource.password", () -> System.getenv("TRIPMIND_PG_IT_USER_PASSWORD"));
        registry.add("spring.flyway.enabled", () -> false);
        registry.add("tripmind.auth.secret", () -> {
            byte[] bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
            return Base64.getEncoder().encodeToString(bytes);
        });
    }

    @BeforeAll
    static void provisionData() throws Exception {
        var flyway = Flyway.configure().dataSource(url(), "tripmind_test_migrator", System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"))
                .schemas("tripmind").defaultSchema("tripmind").target("005").load();
        flyway.migrate();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("005");
        try (var connection = migrator(); var statement = connection.createStatement();
             var seed = EditorialCatalogIntegrationTest.class.getResourceAsStream("/db/seed/phase05_vietnam_catalog.sql")) {
            assertThat(seed).isNotNull();
            String sql = new String(seed.readAllBytes(), StandardCharsets.UTF_8);
            statement.execute(sql);
            statement.execute(sql);
        }
    }

    @Test
    void loadsPublishedSeedAndSensiblePagination() throws Exception {
        assertThat(catalog.available()).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.places WHERE status='PUBLISHED'", Integer.class)).isEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.place_images", Integer.class)).isEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.itinerary_templates WHERE status='PUBLISHED'", Integer.class)).isEqualTo(8);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.itinerary_templates WHERE cover_url IS NOT NULL", Integer.class)).isEqualTo(8);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.template_activities", Integer.class)).isEqualTo(38);
        mvc.perform(get(API + "/home").param("month", "9")).andExpect(status().isOk())
                .andExpect(jsonPath("$.editorialCatalogAvailable").value(true)).andExpect(jsonPath("$.month").value(9))
                .andExpect(jsonPath("$.featuredPlaces[0].slug").value("trang-an"))
                .andExpect(jsonPath("$.curatedTemplates[0].slug").value("ninh-binh-hai-ngay"))
                .andExpect(jsonPath("$.topRatedTemplates").isEmpty());
        mvc.perform(get(API + "/destinations/featured")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("trang-an"));
        mvc.perform(get(API + "/destinations/suggested")).andExpect(status().isOk())
                .andExpect(jsonPath("$").isNotEmpty());
        mvc.perform(get(API + "/itinerary-templates/curated")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("ninh-binh-hai-ngay"))
                .andExpect(jsonPath("$[7].slug").value("phu-quoc-ba-ngay"));
        mvc.perform(get(API + "/places").param("q","Hội An").param("size","1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].slug").value("pho-co-hoi-an"));
        mvc.perform(get(API + "/places").param("q","%"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get(API + "/places").param("size","31")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/places/trang-an")).andExpect(status().isOk())
                .andExpect(jsonPath("$.imageUrl").value("/catalog-images/trang-an.jpg"));
    }

    @Test
    void validatesMonthAndFiltersSeasons() throws Exception {
        var selections = new HashSet<String>();
        for (int month = 1; month <= 12; month++) {
            var result = mvc.perform(get(API + "/destinations/seasonal").param("month", Integer.toString(month)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$[0].seasonalNote").isNotEmpty()).andReturn();
            selections.add(result.getResponse().getContentAsString());
        }
        assertThat(selections.size()).isGreaterThanOrEqualTo(6);
        mvc.perform(get(API + "/destinations/seasonal").param("month","13")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/home").param("month","0")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/destinations/seasonal").param("month","9")).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.slug == 'thung-lung-muong-hoa')].seasonalNote").isNotEmpty())
                .andExpect(jsonPath("$[?(@.slug == 'pho-co-hoi-an')]").isEmpty());
        mvc.perform(get(API + "/destinations/seasonal").param("month","8").param("regionId","99999999"))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void searchesVietnameseAndFiltersPublishedCatalogWithoutProvider() throws Exception {
        for (String term : new String[]{"Hội An", "Hoi An", "Hội An"}) {
            mvc.perform(get(API + "/places").param("q", term).param("sort", "relevance"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].slug").value("pho-co-hoi-an"));
        }
        mvc.perform(get(API + "/places").param("q", "BAI BIEN"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[?(@.slug == 'bien-nha-trang')]").isNotEmpty());
        mvc.perform(get(API + "/places/filters")).andExpect(status().isOk())
                .andExpect(jsonPath("$.categories[?(@.code == 'NATURE')]").isNotEmpty())
                .andExpect(jsonPath("$.regions[?(@.name == 'Hội An')]").isNotEmpty());
        var ids = jdbc.queryForMap("SELECT region_id, category_id FROM tripmind.places WHERE slug='pho-co-hoi-an'");
        mvc.perform(get(API + "/places").param("month", "3").param("kind", "ATTRACTION")
                        .param("categoryId", ids.get("category_id").toString()).param("regionId", ids.get("region_id").toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].slug").value("pho-co-hoi-an"));
        mvc.perform(get(API + "/places").param("sort", "featured").param("page", "1").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalPages").value(12))
                .andExpect(jsonPath("$.items[0].slug").value("pho-co-hoi-an"));
        mvc.perform(get(API + "/places/trang-an/guide")).andExpect(status().isOk())
                .andExpect(jsonPath("$.location.address").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.images").isNotEmpty())
                .andExpect(jsonPath("$.seasons").isNotEmpty()).andExpect(jsonPath("$.templates").isNotEmpty());
        mvc.perform(get(API + "/places").param("sort", "random")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/places").param("categoryId", "-1")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/places/external/details")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/places/external/search").param("q", "Hội An"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("GEOAPIFY_DISABLED"));
        mvc.perform(get(API + "/places").param("q", "Da Nang")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.slug == 'bien-my-khe')]").isNotEmpty());
    }

    @Test
    void excludesHiddenPlacesAndTemplatesEvenFromHomeWhileKeepingActivityText() throws Exception {
        try (var connection = migrator(); var sql = connection.createStatement()) {
            sql.executeUpdate("UPDATE tripmind.places SET status='ARCHIVED' WHERE slug='trang-an'");
            sql.executeUpdate("UPDATE tripmind.itinerary_templates SET status='DRAFT' WHERE slug='hoi-an-mot-ngay'");
            try {
                mvc.perform(get(API + "/places/trang-an")).andExpect(status().isNotFound());
                mvc.perform(get(API + "/itinerary-templates/hoi-an-mot-ngay")).andExpect(status().isNotFound());
                mvc.perform(get(API + "/home").param("month","3")).andExpect(status().isOk())
                        .andExpect(jsonPath("$.featuredPlaces[?(@.slug == 'trang-an')]").isEmpty())
                        .andExpect(jsonPath("$.seasonalPlaces[?(@.slug == 'trang-an')]").isEmpty())
                        .andExpect(jsonPath("$.curatedTemplates[?(@.slug == 'hoi-an-mot-ngay')]").isEmpty());
                mvc.perform(get(API + "/itinerary-templates/ninh-binh-hai-ngay")).andExpect(status().isOk())
                        .andExpect(jsonPath("$.template.dayCount").value(2)).andExpect(jsonPath("$.days[1].dayNumber").value(2))
                        .andExpect(jsonPath("$.days[0].activities[0].title").isNotEmpty())
                        .andExpect(jsonPath("$.days[0].activities[0].placeId").doesNotExist());
            } finally {
                sql.executeUpdate("UPDATE tripmind.itinerary_templates SET status='PUBLISHED' WHERE slug='hoi-an-mot-ngay'");
                sql.executeUpdate("UPDATE tripmind.places SET status='PUBLISHED' WHERE slug='trang-an'");
            }
        }
    }

    @Test
    void personalizesOnlyForJwtOwnerAndKeepsRuntimeReadOnlyForCuratedData() throws Exception {
        mvc.perform(get(API + "/recommendations/personalized")).andExpect(status().isUnauthorized());
        var first = accountToken();
        var second = accountToken();
        String food = jdbc.queryForObject("SELECT id::text FROM tripmind.travel_interests WHERE code='FOOD'", String.class);
        mvc.perform(put(API + "/me/interests").header(HttpHeaders.AUTHORIZATION,"Bearer " + first)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("interestIds",java.util.List.of(food)))))
                .andExpect(status().isOk());
        mvc.perform(get(API + "/recommendations/personalized").header(HttpHeaders.AUTHORIZATION,"Bearer " + first))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.CACHE_CONTROL,"no-store"))
                .andExpect(jsonPath("$.personalized").value(true))
                .andExpect(jsonPath("$.places[?(@.slug == 'pho-co-hoi-an')]").isNotEmpty())
                .andExpect(jsonPath("$.places[?(@.slug == 'trang-an')]").isEmpty());
        mvc.perform(get(API + "/recommendations/personalized").header(HttpHeaders.AUTHORIZATION,"Bearer " + second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.personalized").value(false));
        assertThat(jdbc.queryForObject("SELECT has_table_privilege(current_user,'tripmind.home_features','INSERT')",Boolean.class)).isFalse();
        assertThat(jdbc.queryForObject("SELECT has_table_privilege('tripmind_admin_api','tripmind.home_features','UPDATE')",Boolean.class)).isTrue();
    }

    private String accountToken() throws Exception {
        String email = UUID.randomUUID() + "@example.invalid";
        mvc.perform(post(API + "/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email",email,"password",PASSWORD,"displayName","Minh Anh"))))
                .andExpect(status().isCreated());
        var result = mvc.perform(post(API + "/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email",email,"password",PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private static Connection migrator() throws Exception {
        return DriverManager.getConnection(url(),"tripmind_test_migrator",System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"));
    }

    private static String url() {
        return "jdbc:postgresql://127.0.0.1:" + Integer.parseInt(System.getenv("TRIPMIND_PG_IT_PORT"))
                + "/tripmind_phase02_upgrade";
    }
}
