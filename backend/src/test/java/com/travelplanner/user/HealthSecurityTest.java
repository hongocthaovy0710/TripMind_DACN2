package com.travelplanner.user;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.travelplanner.user.repository.AccountRepository;
import com.travelplanner.user.repository.AuthSessionRepository;
import com.travelplanner.user.repository.EditorialCatalogRepository;
import com.travelplanner.user.repository.TripDataRepository;
import com.travelplanner.user.service.AuthService;
import com.travelplanner.user.service.FavoriteService;
import com.travelplanner.user.service.TripService;
import com.travelplanner.user.service.TripToolsService;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "debug=false",
        "spring.autoconfigure.exclude="
                + "org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
                + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration",
        "tripmind.cors.allowed-origins=http://localhost:8081"
})
@AutoConfigureMockMvc
class HealthSecurityTest {

    @MockitoBean private AccountRepository accounts;
    @MockitoBean private AuthSessionRepository sessions;
    @MockitoBean private EditorialCatalogRepository catalog;
    @MockitoBean private AuthService auth;
    @MockitoBean private TripDataRepository tripData;
    @MockitoBean private TripService trips;
    @MockitoBean private FavoriteService favorites;
    @MockitoBean private TripToolsService tripTools;

    @Autowired
    private MockMvc mvc;

    @Test
    void healthIsPublicAndDetailsAreHidden() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components").doesNotExist());
    }

    @Test
    void legacyLivenessEndpointStillWorks() throws Exception {
        mvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void acceptsPreflightFromConfiguredExpoOrigin() throws Exception {
        mvc.perform(options("/actuator/health")
                        .header("Origin", "http://localhost:8081")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:8081"));
        mvc.perform(get("/actuator/health").header("Origin", "http://localhost:8081"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:8081"));
    }

    @Test
    void rejectsOtherOriginsAndEndpoints() throws Exception {
        mvc.perform(get("/actuator/health").header("Origin", "https://unexpected.example"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        mvc.perform(get("/actuator/env")).andExpect(status().isForbidden());
        mvc.perform(get("/api/trips")).andExpect(status().isForbidden());
    }

    @Test
    void destinationResolutionRequiresAnAuthenticatedUser() throws Exception {
        mvc.perform(post("/api/v1/places/destination").contentType("application/json")
                        .content("{\"externalId\":\"0123456789abcdef\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void tripEmailConfirmationRequiresAnAuthenticatedUser() throws Exception {
        mvc.perform(post("/api/v1/trips/20000000-0000-4000-8000-000000000001/email-confirmation"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }
}
