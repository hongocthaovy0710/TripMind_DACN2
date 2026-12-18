package com.travelplanner.user;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.service.EmailOutboxService;
import com.travelplanner.user.service.EmailProvider;
import org.eclipse.angus.mail.smtp.SMTPAddressFailedException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@EnabledIfEnvironmentVariable(named = "TRIPMIND_PG_IT_PORT", matches = "[0-9]{1,5}")
@SpringBootTest(properties = {
        "debug=false",
        "tripmind.auth.secret=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        "tripmind.mail.notifications-enabled=false",
        "tripmind.mail.worker-delay=3600000",
        "CRM_EMAIL_SEND_ENABLED=true"
})
@AutoConfigureMockMvc
class CrmPostgresIntegrationTest {
    private static final String EMAIL = "/internal/v1/crm/email";
    private static final String CRM = "/internal/v1/crm";
    private static final String PROFILE = "/api/v1/me";
    private static final String PREFERENCES = "/api/v1/me/email-preferences";
    private static final String EMAIL_KEY = "fixture-email-service-key-0123456789";
    private static final String READ_KEY = "fixture-read-service-key-0123456789";
    private static final String CONTACT_KEY = "fixture-contact-service-key-0123456789";
    private static final String ACTOR = "test-admin%40tripmind.invalid";
    private static final String PASSWORD = "Local.test.Password1";

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EmailOutboxService worker;
    @MockitoBean private EmailProvider transport;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        String url = "jdbc:postgresql://127.0.0.1:" + Integer.parseInt(System.getenv("TRIPMIND_PG_IT_PORT"))
                + "/tripmind_crm_backend_test";
        registry.add("spring.datasource.url", () -> url);
        registry.add("spring.datasource.username", () -> "tripmind_test_user");
        registry.add("spring.datasource.password", () -> System.getenv("TRIPMIND_PG_IT_USER_PASSWORD"));
        registry.add("spring.flyway.enabled", () -> true);
        registry.add("spring.flyway.url", () -> url);
        registry.add("spring.flyway.user", () -> "tripmind_test_migrator");
        registry.add("spring.flyway.password", () -> System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"));
        registry.add("CRM_EMAIL_SERVICE_KEY", () -> EMAIL_KEY);
        registry.add("CRM_READ_SERVICE_KEY", () -> READ_KEY);
        registry.add("CRM_CONTACT_SERVICE_KEY", () -> CONTACT_KEY);
    }

    @Test
    void persistsContactAcrossLoginAndSeparatesReadScopes() throws Exception {
        Account first = account("Hồ sơ thử");
        Account second = account("Người dùng khác");
        mvc.perform(patch(PROFILE).header("Authorization", bearer(first.token()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"phoneNumber":"0912 345 678","residence":"Việt Nam","preferredLanguage":"vi"}
                                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").value("+84912345678"))
                .andExpect(jsonPath("$.residence").value("Việt Nam"))
                .andExpect(jsonPath("$.extendedProfileAvailable").value(true));
        mvc.perform(get(PROFILE).header("Authorization", bearer(login(first.email()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").value("+84912345678"));
        mvc.perform(get(PROFILE).header("Authorization", bearer(second.token())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").isEmpty());
        mvc.perform(patch(PROFILE).header("Authorization", bearer(first.token()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"phoneNumber\":\"+84 0912\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PHONE_NUMBER"));
        mvc.perform(get(CRM + "/customers/" + first.id()).header("Authorization", bearer(first.token())))
                .andExpect(status().isUnauthorized());
        mvc.perform(service(get(CRM + "/customers/" + first.id()), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.customer.id").value(first.id().toString()))
                .andExpect(jsonPath("$.customer.maskedPhone").value("••••5678"))
                .andExpect(jsonPath("$.customer.email").doesNotExist()).andExpect(jsonPath("$.trips.total").value(0));
        mvc.perform(service(get(CRM + "/customers/" + first.id() + "/contact"), READ_KEY))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CRM_SCOPE_REQUIRED"));
        mvc.perform(service(get(CRM + "/customers/" + first.id() + "/contact"), CONTACT_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").value("+84912345678"))
                .andExpect(jsonPath("$.phoneVerified").value(false)).andExpect(jsonPath("$.email").value(first.email()));
        mvc.perform(patch(PROFILE).header("Authorization", bearer(first.token()))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"phoneNumber\":null}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.phoneNumber").isEmpty())
                .andExpect(jsonPath("$.preferredLanguage").value("vi"));
    }

    @Test
    void checksConsentPerCategoryAndKeepsAnIdempotentOutboxAudit() throws Exception {
        Account optedIn = account("Tên thử CRM");
        Account optedOut = account("Bỏ nhận");
        verifyAddress(optedIn);
        verifyAddress(optedOut);
        mvc.perform(get(PREFERENCES).header("Authorization", bearer(optedIn.token())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.customerCareEnabled").value(false));
        setConsent(optedIn, "{\"customerCareEnabled\":true}");
        mvc.perform(service(get(EMAIL + "/capabilities"), EMAIL_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.send").value(true)).andExpect(jsonPath("$.history").value(true));
        mvc.perform(service(post(EMAIL + "/check"), EMAIL_KEY).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerIds\":[\"" + optedIn.id() + "\"],\"templateId\":\"maintenance\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.checkId").isEmpty())
                .andExpect(jsonPath("$.excludedIds[0]").value(optedIn.id().toString()));

        UUID check = check(optedIn, optedOut);
        setConsent(optedIn, "{\"customerCareEnabled\":false}");
        mvc.perform(service(post(EMAIL + "/" + check + "/enqueue"), EMAIL_KEY))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("CRM_RECHECK_REQUIRED"));
        setConsent(optedIn, "{\"customerCareEnabled\":true}");
        check = check(optedIn, optedOut);
        for (int repeat = 0; repeat < 2; repeat++) {
            mvc.perform(service(post(EMAIL + "/" + check + "/enqueue"), EMAIL_KEY))
                    .andExpect(status().isAccepted()).andExpect(jsonPath("$.jobId").value(check.toString()))
                    .andExpect(jsonPath("$.queuedCount").value(1));
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tripmind.email_outbox WHERE crm_check_id=?", Integer.class, check))
                .isEqualTo(1);
        mvc.perform(service(get(EMAIL + "/history").param("status", "PENDING"), EMAIL_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.items[0].actor").value("test-admin@tripmind.invalid"));
        verify(transport, never()).send(anyString(), anyString(), anyString(), anyString());

        setConsent(optedIn, "{\"customerCareEnabled\":false}");
        when(transport.available()).thenReturn(true);
        worker.drain();
        mvc.perform(service(get(EMAIL + "/history").param("status", "SKIPPED"), EMAIL_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].status").value("SKIPPED"));
        verify(transport, never()).send(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void boundedRetryUsesExistingWorkerAndReportsSmtpAcceptance() throws Exception {
        Account recipient = account("Khách thử SMTP");
        verifyAddress(recipient);
        setConsent(recipient, "{\"serviceNoticeEnabled\":true}");
        var checked = mvc.perform(service(post(EMAIL + "/check"), EMAIL_KEY).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"customerIds\":[\"" + recipient.id() + "\"],\"templateId\":\"maintenance\"}"))
                .andExpect(status().isOk()).andReturn();
        String check = json.readTree(checked.getResponse().getContentAsString()).path("checkId").asText();
        mvc.perform(service(post(EMAIL + "/" + check + "/enqueue"), EMAIL_KEY)).andExpect(status().isAccepted());
        when(transport.available()).thenReturn(true);
        doThrow(new MailSendException("fixture", new SMTPAddressFailedException(
                new jakarta.mail.internet.InternetAddress(recipient.email()), "RCPT", 451, "fixture")))
                .doNothing().when(transport).send(eq(recipient.email()), anyString(), anyString(), anyString());
        worker.drain();
        assertThat(jdbc.queryForObject("SELECT status FROM tripmind.email_outbox WHERE crm_check_id=?", String.class, UUID.fromString(check)))
                .isEqualTo("PENDING");
        jdbc.update("UPDATE tripmind.email_outbox SET available_at=CURRENT_TIMESTAMP WHERE crm_check_id=?", UUID.fromString(check));
        worker.drain();
        assertThat(jdbc.queryForObject("SELECT attempt_count FROM tripmind.email_outbox WHERE crm_check_id=?", Integer.class, UUID.fromString(check)))
                .isEqualTo(2);
        mvc.perform(service(get(EMAIL + "/history").param("status", "ACCEPTED_BY_SMTP"), EMAIL_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].status").value("ACCEPTED_BY_SMTP"));
    }

    @Test
    @Transactional
    void totalsAndProgressUseTripFactsAndFilters() throws Exception {
        Account customer = account("Người đi thử");
        var other = account("Chuyến của người khác");
        var today = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        UUID trip = trip(customer.id(), today, "PLANNED", "VND");
        trip(customer.id(), today.minusDays(9), "COMPLETED", "USD");
        trip(other.id(), today, "PLANNED", "VND");
        UUID place = jdbc.queryForObject("""
                INSERT INTO tripmind.trip_external_places(trip_id,provider,external_id,name,region,country_code)
                VALUES (?, 'geoapify', '0bad0080ca5e00aa', 'Điểm thử', 'Vùng thử', 'VN') RETURNING id
                """, UUID.class, trip);
        jdbc.update("INSERT INTO tripmind.countries(code,name) VALUES ('VN','Việt Nam') ON CONFLICT DO NOTHING");
        Long region = jdbc.queryForObject("""
                INSERT INTO tripmind.regions(country_code,kind,code,name,time_zone)
                VALUES ('VN','LOCALITY','CRM-FIXTURE','Vùng thử','Asia/Ho_Chi_Minh') RETURNING id
                """, Long.class);
        jdbc.update("INSERT INTO tripmind.trip_destinations(trip_id,region_id,position) VALUES (?,?,1)", trip, region);
        UUID day = jdbc.queryForObject("""
                INSERT INTO tripmind.trip_days(trip_id,region_id,travel_date,time_zone)
                VALUES (?,?,?,'Asia/Ho_Chi_Minh') RETURNING id
                """, UUID.class, trip, region, today);
        jdbc.update("""
                INSERT INTO tripmind.itinerary_activities(trip_id,trip_day_id,external_place_id,title,position,status,source)
                VALUES (?,?,?,'Đã ghé',1,'DONE','AI'), (?,?,?,'Chưa ghé',2,'PLANNED','MANUAL')
                """, trip, day, place, trip, day, place);
        jdbc.queryForObject("SELECT set_config('tripmind.account_id', ?::text, true)", String.class, customer.id().toString());
        jdbc.update("""
                INSERT INTO tripmind.favorite_places(account_id,external_id,external_place)
                VALUES (?, '0bad0080ca5e00aa', '{"name":"Điểm thử"}')
                """, customer.id());
        mvc.perform(service(get(CRM + "/customers/" + customer.id() + "/trips").param("size", "1"), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].completionPercent").value(50))
                .andExpect(jsonPath("$.items[0].origin").value("AI"))
                .andExpect(jsonPath("$.items[0].displayStatus").value("IN_PROGRESS"));
        mvc.perform(service(get(CRM + "/customers/" + customer.id() + "/trips").param("status", "COMPLETED"), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].currencyCode").value("USD"));
        mvc.perform(service(get(CRM + "/customers/" + customer.id()), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.trips.total").value(2))
                .andExpect(jsonPath("$.trips.completed").value(1))
                .andExpect(jsonPath("$.travelHistory.visitedPlaces").value(1))
                .andExpect(jsonPath("$.travelHistory.favorites").value(1))
                .andExpect(jsonPath("$.plannedBudgets.length()").value(2));
        mvc.perform(service(get(CRM + "/dashboard").param("from", today.toString()).param("to", today.toString()), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.signupGrowth.length()").value(1))
                .andExpect(jsonPath("$.visitedActivities").value(1))
                .andExpect(jsonPath("$.popularCities[0].name").value("Vùng thử"))
                .andExpect(jsonPath("$.popularVisitedPlaces[0].name").value("Điểm thử"))
                .andExpect(jsonPath("$.favorites").value(1)).andExpect(jsonPath("$.crmSchemaAvailable").value(true));
        mvc.perform(service(get(CRM + "/system/health"), READ_KEY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.components.postgresql.status").value("HEALTHY"))
                .andExpect(jsonPath("$.components.smtp.status").value("DISABLED"));
    }

    private Account account(String name) throws Exception {
        String email = UUID.randomUUID() + "@example.invalid";
        var result = mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email, "password", PASSWORD, "displayName", name))))
                .andExpect(status().isCreated()).andReturn();
        return new Account(UUID.fromString(json.readTree(result.getResponse().getContentAsString()).path("id").asText()),
                email, login(email));
    }

    private String login(String email) throws Exception {
        var result = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email, "password", PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).path("accessToken").asText();
    }

    private void verifyAddress(Account account) {
        jdbc.update("UPDATE tripmind.accounts SET email_verified_at=CURRENT_TIMESTAMP WHERE id=?", account.id());
    }

    private void setConsent(Account account, String patch) throws Exception {
        mvc.perform(patch(PREFERENCES).header("Authorization", bearer(account.token()))
                        .contentType(MediaType.APPLICATION_JSON).content(patch)).andExpect(status().isOk());
    }

    private UUID check(Account optedIn, Account optedOut) throws Exception {
        var result = mvc.perform(service(post(EMAIL + "/check"), EMAIL_KEY).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("customerIds", java.util.List.of(optedIn.id(), optedOut.id()),
                                "subject", "Bản thử", "body", "Dữ liệu thử."))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.eligibleIds[0]").value(optedIn.id().toString()))
                .andExpect(jsonPath("$.excludedIds[0]").value(optedOut.id().toString())).andReturn();
        return UUID.fromString(json.readTree(result.getResponse().getContentAsString()).path("checkId").asText());
    }

    private UUID trip(UUID owner, LocalDate start, String status, String currency) {
        return jdbc.queryForObject("""
                INSERT INTO tripmind.trips(owner_id, title, start_date, end_date, status, currency_code, budget_amount, completed_at)
                VALUES (?, 'Fixture', ?, ?, ?, ?, 100, CASE WHEN ?='COMPLETED' THEN CURRENT_TIMESTAMP END)
                RETURNING id
                """, UUID.class, owner, start, start.plusDays(1), status, currency, status);
    }

    private static MockHttpServletRequestBuilder service(MockHttpServletRequestBuilder request, String key) {
        return request.header("X-TripMind-CRM-Key", key).header("X-TripMind-CRM-Actor", ACTOR);
    }

    private static String bearer(String token) { return "Bearer " + token; }
    private record Account(UUID id, String email, String token) {}
}
