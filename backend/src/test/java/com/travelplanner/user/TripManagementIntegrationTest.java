package com.travelplanner.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.service.EmailOutboxService;
import com.travelplanner.user.service.EmailService;
import com.travelplanner.user.service.TripService;
import com.travelplanner.user.service.planner.AiProvider;
import com.travelplanner.user.service.place.PlaceProvider;
import com.travelplanner.user.service.place.RouteMatrixProvider;
import com.travelplanner.user.service.place.RoutingProvider;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import com.travelplanner.user.service.place.RoutingProvider.Geometry;
import com.travelplanner.user.service.place.RoutingProvider.Leg;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import com.travelplanner.user.service.place.RoutingProvider.Route;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"debug=false","tripmind.geoapify.enabled=false"})
@AutoConfigureMockMvc
@ActiveProfiles("schema-validate")
@EnabledIfEnvironmentVariable(named="TRIPMIND_PG_IT_TRIPS",matches="true")
class TripManagementIntegrationTest {
    private static final String API="/api/v1/trips";
    private static final String EXTERNAL="0123456789abcdef";
    private static final java.util.concurrent.atomic.AtomicInteger FIXTURE_IP = new java.util.concurrent.atomic.AtomicInteger(1);
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired TripService trips;
    @MockitoBean PlaceProvider provider;
    @MockitoBean RoutingProvider routing;
    @MockitoBean RouteMatrixProvider matrix;
    @MockitoBean AiProvider ai;

    @DynamicPropertySource
    static void local(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",TripManagementIntegrationTest::url);
        registry.add("spring.datasource.username",()->"tripmind_test_user");
        registry.add("spring.datasource.password",()->System.getenv("TRIPMIND_PG_IT_USER_PASSWORD"));
        registry.add("spring.flyway.enabled",()->false);
        registry.add("tripmind.auth.secret",()->{
            var bytes=new byte[32];
            new SecureRandom().nextBytes(bytes);
            return Base64.getEncoder().encodeToString(bytes);
        });
    }

    @BeforeAll
    static void provision() throws Exception {
        var flyway=Flyway.configure().dataSource(url(),"tripmind_test_migrator",System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"))
                .schemas("tripmind").defaultSchema("tripmind").target("005").load();
        flyway.migrate();
        try(var connection=migrator();var statement=connection.createStatement();
            var seed=TripManagementIntegrationTest.class.getResourceAsStream("/db/seed/phase05_vietnam_catalog.sql")) {
            assertThat(seed).isNotNull();
            statement.execute(new String(seed.readAllBytes(),StandardCharsets.UTF_8));
        }
        flyway=Flyway.configure().dataSource(url(),"tripmind_test_migrator",System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"))
                .schemas("tripmind").defaultSchema("tripmind").target("005.1").load();
        assertThat(flyway.migrate().migrationsExecuted).isOne();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("005.1");
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
        flyway=Flyway.configure().dataSource(url(),"tripmind_test_migrator",System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"))
                .schemas("tripmind").defaultSchema("tripmind").target("012").load();
        flyway.migrate();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("012");
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
    }

    @Test
    void plannerValidatesCatalogMatrixAndOwnershipAndSavesOnlyOnce() throws Exception {
        final String planner = "/api/v1/ai-planner";
        String owner=token(), stranger=token();
        Long region=db.queryForObject("SELECT id FROM tripmind.regions WHERE code='TM-DA-NANG'",Long.class);
        var prefs=Map.of("title","Lịch trình riêng tư","regionId",region,"startDate","2026-12-15","endDate","2026-12-15",
                "partySize",2,"travelStyle","BALANCED","transportMode","WALK","budgetAmount",250000);
        send(post(planner+"/candidates"),null,prefs,401);
        try(var c=migrator();var setup=c.createStatement()){
            setup.execute("UPDATE tripmind.places SET latitude=16.075625,longitude=108.246878 WHERE slug='bien-my-khe'");
            try {
                when(provider.search("","Đà Nẵng, VN","")).thenReturn(List.of(external(EXTERNAL,"Cầu Rồng",new Coordinate(16.0611,108.2282))));
                var batch=body(send(post(planner+"/candidates"),owner,prefs,200));
                assertThat(batch.path("candidates")).hasSize(2);
                assertThat(batch.at("/candidates/0/source").asText()).isEqualTo("tripmind");
                assertThat(batch.at("/candidates/1/source").asText()).isEqualTo("geoapify");
                String batchId=batch.path("id").asText();
                String path=planner+"/proposals";
                var request=Map.of("batchId",batchId,"candidateIds",List.of(1,2));
                send(post(path),stranger,request,404);
                send(post(path),owner,Map.of("batchId",batchId,"candidateIds",List.of(1,999)),400);
                verifyNoInteractions(ai, matrix);
                when(matrix.matrix(anyList(),anyList(),eq(Mode.WALK))).thenReturn(List.of(
                        new RouteMatrixProvider.Cell(1,0,RouteMatrixProvider.Status.AVAILABLE,950.0,91.0)), List.of(
                        new RouteMatrixProvider.Cell(0,0,RouteMatrixProvider.Status.AVAILABLE,950.0,91.0)));
                when(ai.plan(any())).thenReturn(new AiProvider.Layout(List.of(new AiProvider.ProposedDay(1,List.of(1,2)))),
                        new AiProvider.Layout(List.of(new AiProvider.ProposedDay(1,List.of(2,1)))));
                send(post(path),owner,request,502);
                var generated=body(send(post(path),owner,request,200));
                assertThat(generated.at("/days/0/stops/1/travelMinutes").asInt()).isEqualTo(2);
                assertThat(generated.at("/days/0/stops/1/distanceMeters").asInt()).isEqualTo(950);
                assertThat(generated.at("/days/0/stops/1/startsAt").asText()).startsWith("10:02");
                send(post(path),owner,request,429);
                String savePath=path+"/"+generated.path("id").asText()+"/save";
                send(post(savePath),stranger,null,404);
                setup.execute("UPDATE tripmind.places SET latitude=16.076000 WHERE slug='bien-my-khe'");
                send(post(savePath),owner,null,409);
                assertThat(db.queryForObject("SELECT count(*) FROM tripmind.trips WHERE title='Lịch trình riêng tư'",Integer.class)).isZero();
                setup.execute("UPDATE tripmind.places SET latitude=16.075625 WHERE slug='bien-my-khe'");
                var external=generated.at("/days/0/stops/0/place");
                when(provider.verify(EXTERNAL)).thenReturn(external(EXTERNAL,"Cầu Rồng",new Coordinate(16.0611,108.2282)));
                send(put("/api/v1/me/favorites/geoapify/"+external.path("externalId").asText()),owner,Map.of("favorite",true),200);
                assertThat(body(send(get("/api/v1/me/favorites"),owner,null,200))).hasSize(1);
                var marked=Map.of("visitedCandidateIds",List.of(external.path("id").asInt()));
                var trip=body(send(post(savePath),owner,marked,200));
                assertThat(body(send(post(savePath),owner,marked,200)).at("/trip/id")).isEqualTo(trip.at("/trip/id"));
                assertThat(trip.at("/days/0/activities")).hasSize(2);
                assertThat(trip.at("/days/0/activities/0/source").asText()).isEqualTo("AI");
                assertThat(trip.at("/days/0/activities/0/externalPlaceId").isTextual()).isTrue();
                assertThat(trip.at("/days/0/activities/0/status").asText()).isEqualTo("DONE");
                assertThat(trip.at("/days/0/activities/0/visitedAt").isTextual()).isTrue();
                assertThat(trip.at("/trip/visited").asInt()).isOne();
                assertThat(trip.at("/days/0/activities/1/travelMinutes").asInt()).isEqualTo(2);
                send(get(API+"/"+id(trip)),stranger,null,404);
            } finally {
                setup.execute("UPDATE tripmind.places SET latitude=NULL,longitude=NULL WHERE slug='bien-my-khe'");
            }
        }
    }

    @Test
    void expandsPrivateProfileTripBudgetPackingAndCopyWithoutCopyingCompletion() throws Exception {
        String owner=token(), stranger=token();
        send(patch("/api/v1/me"),owner,Map.of("phoneNumber","not a phone"),400);
        send(patch("/api/v1/me"),owner,Map.of("phoneNumber","+12025550123","residence","Hà Nội","preferredLanguage","vi"),200);
        var profile=body(send(get("/api/v1/me"),owner,null,200));
        assertThat(profile.path("phoneNumber").asText()).isEqualTo("+12025550123");
        assertThat(profile.path("joinedAt").isTextual()).isTrue();
        assertThat(body(send(get("/api/v1/me"),stranger,null,200)).path("phoneNumber").isNull()).isTrue();
        var interests = db.queryForList("SELECT id::text FROM tripmind.travel_interests WHERE is_active ORDER BY id LIMIT 13",String.class);
        assertThat(interests).hasSize(13);
        send(put("/api/v1/me/interests"),owner,Map.of("interestIds",interests),400);
        assertThat(body(send(put("/api/v1/me/interests"),owner,Map.of("interestIds",interests.subList(0,12)),200))
                .path("interestIds")).hasSize(12);

        var tripInput=trip("Chuyến thử riêng","2026-12-11","2026-12-11");
        tripInput.put("budgetAmount",100);
        var created=body(send(post(API),owner,tripInput,201));
        var id=id(created);
        var path=API+"/"+id;
        var day=created.at("/days/0/id").asText();
        var place=db.queryForObject("SELECT id FROM tripmind.places WHERE slug='trang-an'",UUID.class);
        var activity=body(send(post(path(id,day)),owner,Map.of("title","Ghé Tràng An","placeId",place,"status","DONE"),201));
        assertThat(activity.at("/trip/visited").asInt()).isOne();
        assertThat(activity.at("/days/0/activities/0/address").asText()).isNotBlank();
        var map = body(send(get(API+"/visited-places"),owner,null,200));
        assertThat(map.at("/places/totalElements").asInt()).isOne();
        assertThat(map.at("/places/items/0/trips/0/id").asText()).isEqualTo(id);
        assertThat(map.at("/countries/0").asText()).isEqualTo("Việt Nam");
        assertThat(body(send(get(API+"/visited-places"),stranger,null,200)).at("/places/items")).isEmpty();
        send(get(API+"/visited-places"),null,null,401);
        long category=db.queryForObject("SELECT id FROM tripmind.expense_categories WHERE code='FOOD'",Long.class);
        var expensePath=path+"/expenses/"+UUID.randomUUID();
        var expense=Map.of("categoryId",category,"description","Bữa trưa","amount","120.50","spentOn","2026-12-11","notes","Ghi chú riêng");
        send(put(expensePath),owner,expense,200);
        var spending=body(send(put(expensePath),owner,expense,200));
        assertThat(spending.path("items")).hasSize(1);
        assertThat(spending.path("total").asText()).isEqualTo("120.5");
        assertThat(spending.path("overBudget").asText()).isEqualTo("20.5");
        assertThat(spending.at("/breakdown/0/percent").asInt()).isEqualTo(100);
        send(get(path+"/expenses"),stranger,null,404);
        send(delete(expensePath),stranger,null,404);
        tripInput.put("version",activity.at("/trip/version").asLong());
        tripInput.put("currencyCode","USD");
        send(patch(path),owner,tripInput,409);

        long packingCategory=db.queryForObject("SELECT id FROM tripmind.packing_categories WHERE code='DOCUMENTS'",Long.class);
        var packingId=UUID.randomUUID();
        var packing=Map.of("id",packingId,"categoryId",packingCategory,"name","Hộ chiếu","quantity",1);
        send(post(path+"/packing"),owner,packing,200);
        send(patch(path+"/packing/"+packingId),stranger,Map.of("packed",true),404);
        assertThat(body(send(patch(path+"/packing/"+packingId),owner,Map.of("packed",true),200)).at("/items/0/packed").asBoolean()).isTrue();

        var copy=Map.of("startDate","2027-01-01","clientRequestId",UUID.randomUUID());
        send(post(path+"/copy"),owner,Map.of("startDate","1850-01-01","clientRequestId",UUID.randomUUID()),400);
        send(post(path+"/copy"),stranger,copy,404);
        var copied=body(send(post(path+"/copy"),owner,copy,201));
        assertThat(id(copied)).isNotEqualTo(id);
        assertThat(copied.at("/trip/status").asText()).isEqualTo("DRAFT");
        assertThat(copied.at("/days/0/travelDate").asText()).isEqualTo("2027-01-01");
        assertThat(copied.at("/days/0/activities/0/status").asText()).isEqualTo("PLANNED");
        assertThat(id(body(send(post(path+"/copy"),owner,copy,201)))).isEqualTo(id(copied));
        assertThat(body(send(get(API+"/"+id(copied)+"/expenses"),owner,null,200)).path("items")).isEmpty();
        send(delete(expensePath),owner,null,204);
        send(delete(path+"/packing/"+packingId),owner,null,204);
    }

    @Test
    void scopesFavoritesVisitsAndEmailPreferencesToTheAccount() throws Exception {
        String owner=token(), stranger=token();
        String favorites="/api/v1/me/favorites";
        String email="/api/v1/me/notification-preferences";
        var place=db.queryForObject("SELECT id FROM tripmind.places WHERE slug='trang-an'",UUID.class);
        var favorite=Map.of("favorite",true);
        send(get(favorites),null,null,401);
        send(put(favorites+"/tripmind/"+place),owner,favorite,200);
        send(put(favorites+"/tripmind/"+place),owner,favorite,200);
        assertThat(body(send(get(favorites),owner,null,200))).hasSize(1);
        assertThat(body(send(get(favorites),stranger,null,200))).isEmpty();
        send(put(favorites+"/tripmind/"+place),stranger,Map.of("favorite",false),200);
        assertThat(body(send(get(favorites),owner,null,200))).hasSize(1);

        var data=body(send(post(API),owner,trip("Tham quan thử","2026-12-12","2026-12-12"),201));
        String trip=id(data);
        String activityPath=path(trip,data.at("/days/0/id").asText());
        send(post(activityPath),owner,Map.of("title","Tham quan 1","placeId",place),201);
        send(post(activityPath),owner,Map.of("title","Tham quan 2","placeId",place),201);
        data=body(send(post(activityPath),owner,Map.of("title","Nghỉ"),201));
        var first=data.at("/days/0/activities/0/id").asText();
        String visit=activityPath+"/"+first+"/visit";
        send(put(visit),stranger,Map.of("visited",true),404);
        var visited=body(send(put(visit),owner,Map.of("visited",true),200));
        assertThat(visited.at("/trip/visitable").asInt()).isEqualTo(2);
        assertThat(visited.at("/trip/visited").asInt()).isOne();
        assertThat(visited.at("/days/0/activities/0/visitedAt").isTextual()).isTrue();
        assertThat(visited.at("/days/0/activities/1/status").asText()).isEqualTo("PLANNED");
        assertThat(body(send(get(API+"/"+trip),owner,null,200)).at("/trip/visited").asInt()).isOne();
        assertThat(body(send(get(API+"/statistics"),owner,null,200)).path("visitedPlaces").asInt()).isOne();
        assertThat(body(send(put(visit),owner,Map.of("visited",false),200)).at("/trip/visited").asInt()).isZero();
        send(patch(API+"/"+trip+"/status"),owner,Map.of("status","COMPLETED"),200);
        assertThat(body(send(get(API).param("filter","COMPLETED"),owner,null,200)).path("totalElements").asInt()).isOne();

        var defaults=Map.of("itineraryUpdatesEnabled",false,"travelRemindersEnabled",false,
                "weatherAlertsEnabled",false,"reviewInvitesEnabled",false);
        for (String field : List.of("itineraryUpdatesEnabled","travelRemindersEnabled","reviewInvitesEnabled")) {
            var enabled=new HashMap<>(defaults);
            enabled.put(field,true);
            send(put(email),owner,enabled,200);
            assertThat(body(send(get(email),owner,null,200)).path(field).asBoolean()).isTrue();
            assertThat(body(send(get(email),stranger,null,200)).path(field).asBoolean()).isFalse();
            send(put(email),owner,defaults,200);
            assertThat(body(send(get(email),owner,null,200)).path(field).asBoolean()).isFalse();
        }
        send(patch(email),owner,Map.of(),400);
        send(patch(email),owner,Map.of("travelRemindersEnabled",true),200);
        var merged=body(send(patch(email),owner,Map.of("reviewInvitesEnabled",true),200));
        assertThat(merged.path("travelRemindersEnabled").asBoolean()).isTrue();
        assertThat(merged.path("reviewInvitesEnabled").asBoolean()).isTrue();
        send(patch(email),owner,Map.of("travelRemindersEnabled",false),200);
        assertThat(body(send(get(email),owner,null,200)).path("reviewInvitesEnabled").asBoolean()).isTrue();
        assertThat(body(send(get(email),stranger,null,200)).path("reviewInvitesEnabled").asBoolean()).isFalse();
        send(put(favorites+"/tripmind/"+place),owner,Map.of("favorite",false),200);
        assertThat(body(send(get(favorites),owner,null,200))).isEmpty();
    }

    @Test
    void schedulesOnlyOptedInJourneyEmailsAndRetriesWithoutAddingDuplicateJobs() throws Exception {
        String owner=token();
        var start=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(2).toString();
        var trip=body(send(post(API),owner,trip("Email thử",start,start),201));
        String id=id(trip);
        UUID tripId=UUID.fromString(id);
        send(patch(API+"/"+id+"/status"),owner,Map.of("status","PLANNED"),200);
        send(put("/api/v1/me/notification-preferences"),owner,Map.of("itineraryUpdatesEnabled",false,
                "travelRemindersEnabled",true,"weatherAlertsEnabled",false,"reviewInvitesEnabled",true),200);

        var transport=mock(EmailService.class);
        when(transport.available()).thenReturn(true);
        var beans=new StaticListableBeanFactory();
        beans.addBean("jdbc",db);
        var outbox=new EmailOutboxService(beans.getBeanProvider(JdbcTemplate.class),transport,trips,true,"http://localhost:18081");
        outbox.scheduleJourneyEmails();
        outbox.scheduleJourneyEmails();
        assertThat(db.queryForList("SELECT event_type FROM tripmind.email_outbox WHERE trip_id=? AND status='PENDING'",
                String.class,tripId)).containsExactlyInAnyOrder("TRIP_REMINDER_24H","TRIP_DEPARTURE");

        send(patch(API+"/"+id+"/status"),owner,Map.of("status","COMPLETED"),200);
        outbox.scheduleJourneyEmails();
        outbox.scheduleJourneyEmails();
        assertThat(db.queryForList("SELECT event_type FROM tripmind.email_outbox WHERE trip_id=? AND status='PENDING'",
                String.class,tripId)).containsExactlyInAnyOrder("TRIP_THANK_YOU","TRIP_REVIEW_INVITE");
        var thanks=db.queryForObject("SELECT id FROM tripmind.email_outbox WHERE trip_id=? AND event_type='TRIP_THANK_YOU'",
                UUID.class,tripId);
        db.update("""
            UPDATE tripmind.email_outbox SET available_at=CURRENT_TIMESTAMP,
                scheduled_for=CURRENT_TIMESTAMP-INTERVAL '1 minute',expires_at=CURRENT_TIMESTAMP+INTERVAL '2 hours'
            WHERE id=?
            """,thanks);
        doThrow(new IllegalStateException("Mock SMTP unavailable")).doNothing()
                .when(transport).sendTripEvent(eq("TRIP_THANK_YOU"),any(),any());
        outbox.drain();
        assertThat(db.queryForObject("SELECT status FROM tripmind.email_outbox WHERE id=?",String.class,thanks)).isEqualTo("PENDING");
        db.update("UPDATE tripmind.email_outbox SET available_at=CURRENT_TIMESTAMP WHERE id=?",thanks);
        outbox.drain();
        outbox.scheduleJourneyEmails();
        assertThat(db.queryForObject("SELECT status FROM tripmind.email_outbox WHERE id=?",String.class,thanks)).isEqualTo("SENT");
        assertThat(db.queryForList("SELECT outcome FROM tripmind.email_delivery_attempts WHERE outbox_id=? ORDER BY attempt_number",
                String.class,thanks)).containsExactly("RETRYABLE_FAILURE","SENT");
        verify(transport,times(2)).sendTripEvent(eq("TRIP_THANK_YOU"),any(),any());
        send(put("/api/v1/me/notification-preferences"),owner,Map.of("itineraryUpdatesEnabled",false,
                "travelRemindersEnabled",true,"weatherAlertsEnabled",false,"reviewInvitesEnabled",false),200);
        outbox.scheduleJourneyEmails();
        assertThat(db.queryForObject("SELECT status FROM tripmind.email_outbox WHERE trip_id=? AND event_type='TRIP_REVIEW_INVITE'",
                String.class,tripId)).isEqualTo("CANCELLED");
    }

    @Test
    void createsOneDayAndRetriesWithoutDuplicating() throws Exception {
        String token=token();
        var input=trip("Một ngày", "2026-12-15", "2026-12-15");
        var created=body(send(post(API),token,input,201));
        var retry=body(send(post(API),token,input,201));
        assertThat(created.path("trip").path("id")).isEqualTo(retry.path("trip").path("id"));
        assertThat(created.path("days").size()).isEqualTo(1);
        assertThat(created.path("days").get(0).path("travelDate").asText()).isEqualTo("2026-12-15");
        input.put("title","Khác nội dung");
        send(post(API),token,input,409);
        mvc.perform(get(API).header("Authorization","Bearer "+token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void rejectsInvalidDatesPartySizeBudgetAndOwnerField() throws Exception {
        String token=token();
        var input=trip("Ngày sai", "2026-12-20", "2026-12-19");
        send(post(API),token,input,400);
        input.put("endDate","2026-12-21");
        input.put("partySize",0);
        send(post(API),token,input,400);
        input.put("partySize",2);
        input.put("budgetAmount","-1");
        send(post(API),token,input,400);
        input.remove("budgetAmount");
        input.put("ownerId",UUID.randomUUID());
        send(post(API),token,input,400);
        mvc.perform(get(API)).andExpect(status().isUnauthorized());
    }

    @Test
    void keepsTripsAndSubresourcesPrivate() throws Exception {
        String owner=token(), stranger=token();
        var data=body(send(post(API),owner,trip("Riêng tư","2026-12-15","2026-12-16"),201));
        String id=id(data), day=data.path("days").get(0).path("id").asText();
        mvc.perform(get(API).header("Authorization","Bearer "+stranger))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        send(get(API+"/"+id),stranger,null,404);
        send(post(path(id,day)),stranger,Map.of("title","Không có quyền"),404);
        send(patch(API+"/"+id+"/status"),stranger,Map.of("status","COMPLETED"),404);
        send(delete(API+"/"+id),stranger,null,404);
        assertThat(db.queryForObject("SELECT has_table_privilege('tripmind_admin_api','tripmind.trips','SELECT')",Boolean.class)).isFalse();
        assertThat(db.queryForObject("SELECT has_table_privilege('tripmind_admin_api','tripmind.trip_external_places','SELECT')",Boolean.class)).isFalse();
    }

    @Test
    void routesOnlyOwnedDayInCurrentItineraryOrderAndDoesNotBridgeMissingCoordinates() throws Exception {
        String owner=token(), stranger=token();
        var trip=body(send(post(API),owner,trip("Tuyến đường riêng","2026-12-15","2026-12-16"),201));
        var other=body(send(post(API),owner,trip("Chuyến khác","2026-12-15","2026-12-15"),201));
        String id=id(trip), day=trip.path("days").get(0).path("id").asText();
        String secondDay=trip.path("days").get(1).path("id").asText();
        String base=API+"/"+id, dayBase=base+"/days/"+day, route=dayBase+"/route";
        long originalVersion=trip.path("trip").path("version").asLong();
        var request=Map.of("mode","CAR","version",originalVersion);
        send(get(base+"/map"),null,null,401);
        send(get(base+"/map"),stranger,null,404);
        send(post(route),stranger,request,404);
        send(get(base+"/days/"+other.path("days").get(0).path("id").asText()+"/map"),owner,null,404);
        send(post(route),owner,Map.of("mode","BUS","version",originalVersion),400);
        send(post(route),owner,Map.of("mode",0,"version",originalVersion),400);
        send(post(route),owner,Map.of("mode","CAR","version",originalVersion,"waypoints",List.of()),400);
        assertThat(body(send(post(route),owner,request,200)).path("status").asText()).isEqualTo("INSUFFICIENT_COORDINATES");

        String second = "0123456789abcd01", third = "0123456789abcd02";
        var a = new Coordinate(16.06,108.22);
        var b = new Coordinate(16.07,108.23);
        var c = new Coordinate(16.08,108.24);
        when(provider.verify(EXTERNAL)).thenReturn(external(EXTERNAL,"Điểm A",a));
        when(provider.verify(second)).thenReturn(external(second,"Điểm B",b));
        when(provider.verify(third)).thenReturn(external(third,"Điểm C",c));
        String saved=base+"/saved-places";
        send(post(saved),owner,Map.of("place",Map.of("externalId",EXTERNAL),"dayId",day),200);
        var single=body(send(get(dayBase+"/map"),owner,null,200));
        assertThat(single.path("day").path("stops").get(0).path("latitude").asDouble()).isEqualTo(a.latitude());
        assertThat(body(send(post(route),owner,Map.of("mode","CAR","version",single.path("version").asLong()),200))
                .path("status").asText()).isEqualTo("INSUFFICIENT_COORDINATES");
        send(post(saved),owner,Map.of("place",Map.of("externalId",second),"dayId",day),200);
        send(post(path(id,day)),owner,Map.of("title","Điểm thiếu tọa độ"),201);
        send(post(saved),owner,Map.of("place",Map.of("externalId",third),"dayId",day),200);
        send(post(path(id,secondDay)),owner,Map.of("title","Ngày thứ hai"),201);

        var snapshot=body(send(get(base+"/map"),owner,null,200));
        var stops=snapshot.path("days").get(0).path("stops");
        assertThat(stops).hasSize(4);
        assertThat(stops.get(2).path("latitude").isNull()).isTrue();
        var ordered=List.of(stops.get(1).path("id").asText(),stops.get(0).path("id").asText(),
                stops.get(2).path("id").asText(),stops.get(3).path("id").asText());
        var updated=body(send(put(dayBase+"/activity-order"),owner,Map.of("activityIds",ordered),200));
        send(post(route),owner,Map.of("mode","BIKE","version",snapshot.path("version").asLong()),409);
        verifyNoInteractions(routing);

        when(routing.route(List.of(b,a),Mode.BIKE)).thenReturn(new Route(1500,420,List.of(new Leg(1500,420)),
                new Geometry("MultiLineString",List.of(List.of(List.of(b.longitude(),b.latitude()),List.of(a.longitude(),a.latitude()))))));
        var result=body(send(post(route),owner,Map.of("mode","BIKE","version",updated.path("trip").path("version").asLong()),200));
        assertThat(result.path("status").asText()).isEqualTo("PARTIAL");
        assertThat(result.path("geometry").path("coordinates").size()).isOne();
        assertThat(result.path("legs").get(0).path("fromId").asText()).isEqualTo(ordered.get(0));
        assertThat(result.path("legs").get(0).path("toId").asText()).isEqualTo(ordered.get(1));
        assertThat(result.path("gaps").size()).isEqualTo(2);
        assertThat(result.path("distanceMeters").asDouble()).isEqualTo(1500);
        assertThat(result.path("durationSeconds").asDouble()).isEqualTo(420);
        verify(routing).route(List.of(b,a),Mode.BIKE);
        verifyNoMoreInteractions(routing);
    }

    private ExternalPlace external(String id, String name, Coordinate point) {
        return new ExternalPlace("geoapify",id,name,"Đà Nẵng","Đà Nẵng",point.latitude(),point.longitude(),
                List.of("tourism.sights"),null,null,null,"OpenStreetMap","https://www.openstreetmap.org/copyright","Việt Nam","vn","Asia/Ho_Chi_Minh");
    }

    @Test
    void movesDatesByOrdinalAndBlocksLosingActivities() throws Exception {
        String user=token();
        var input=trip("Hành trình dài","2026-12-15","2026-12-18");
        var data=body(send(post(API),user,input,201));
        assertThat(data.path("days").size()).isEqualTo(4);
        assertThat(data.path("destinations").size()).isEqualTo(2);
        String id=id(data), occupied=data.path("days").get(3).path("id").asText();
        data=body(send(post(path(id,occupied)),user,Map.of("title","Giữ lại"),201));
        input.put("version",data.path("trip").path("version").asLong());
        input.put("endDate","2026-12-17");
        send(patch(API+"/"+id),user,input,409);
        input.put("title","Hành trình cập nhật");
        input.put("startDate","2026-12-16");
        input.put("endDate","2026-12-20");
        var edited=body(send(patch(API+"/"+id),user,input,200));
        assertThat(edited.path("days").size()).isEqualTo(5);
        assertThat(edited.path("days").get(3).path("id").asText()).isEqualTo(occupied);
        assertThat(edited.path("days").get(3).path("travelDate").asText()).isEqualTo("2026-12-19");
        assertThat(edited.path("days").get(3).path("activities").get(0).path("title").asText()).isEqualTo("Giữ lại");
        send(patch(API+"/"+id),user,input,409);
        String firstDay=edited.path("days").get(0).path("id").asText();
        String activity=edited.path("days").get(3).path("activities").get(0).path("id").asText();
        var moved=body(send(put(path(id,occupied)+"/"+activity+"/day"),user,Map.of("dayId",firstDay),200));
        assertThat(moved.path("days").get(0).path("activities").get(0).path("id").asText()).isEqualTo(activity);
        assertThat(moved.path("days").get(3).path("activities").isEmpty()).isTrue();
    }

    @Test
    void verifiesExternalPlacesDeduplicatesSavedStopsAndAllowsRepeatedVisits() throws Exception {
        String user=token();
        var data=body(send(post(API),user,trip("Địa điểm","2026-12-15","2026-12-15"),201));
        String id=id(data),day=data.path("days").get(0).path("id").asText();
        var internal=db.queryForObject("SELECT id FROM tripmind.places WHERE slug='trang-an'",UUID.class);
        String saved=API+"/"+id+"/saved-places";
        send(post(saved),user,Map.of("place",Map.of("placeId",internal)),200);
        var repeated=body(send(post(saved),user,Map.of("place",Map.of("placeId",internal)),200));
        assertThat(repeated.path("savedPlaces").size()).isEqualTo(1);
        when(provider.verify(EXTERNAL)).thenReturn(new ExternalPlace("geoapify",EXTERNAL+"00","Địa điểm đã xác minh","Đà Nẵng",
                "Đà Nẵng",16.0,108.0,List.of(),null,null,null,"OpenStreetMap","https://www.openstreetmap.org/copyright"));
        var external=Map.of("externalId",EXTERNAL);
        send(post(saved),user,Map.of("place",external),200);
        send(post(saved),user,Map.of("place",external,"dayId",day),200);
        var withStops=body(send(post(saved),user,Map.of("place",external,"dayId",day),200));
        assertThat(withStops.path("savedPlaces").size()).isEqualTo(2);
        assertThat(withStops.path("days").get(0).path("activities").size()).isEqualTo(2);
        verify(provider,times(1)).verify(EXTERNAL);
        var externalRow=withStops.path("days").get(0).path("activities").get(0).path("externalPlaceId").asText();
        send(delete(saved+"/"+externalRow),user,null,200);
        var reloaded=body(send(get(API+"/"+id),user,null,200));
        assertThat(reloaded.path("savedPlaces").size()).isEqualTo(1);
        assertThat(reloaded.path("days").get(0).path("activities").size()).isEqualTo(2);
    }

    @Test
    void editsOrdersAndDeletesActivitiesWithOverlapWarning() throws Exception {
        String user=token();
        var data=body(send(post(API),user,trip("Hoạt động","2026-12-15","2026-12-15"),201));
        String id=id(data), day=data.path("days").get(0).path("id").asText(), path=path(id,day);
        send(post(path),user,Map.of("title","Giờ sai","startsAt","10:00","endsAt","09:00"),400);
        send(post(path),user,Map.of("title","Ghé điểm một","startsAt","08:00","endsAt","10:00","durationMinutes",120),201);
        var overlaps=body(send(post(path),user,Map.of("title","Ghé điểm hai","startsAt","09:00","endsAt","10:30"),201));
        var activities=overlaps.path("days").get(0).path("activities");
        assertThat(activities.get(0).path("overlaps").asBoolean()).isTrue();
        assertThat(activities.get(1).path("overlaps").asBoolean()).isTrue();
        String a=activities.get(0).path("id").asText(), b=activities.get(1).path("id").asText();
        var edited=body(send(patch(path+"/"+b),user,Map.of("title","Hoạt động mới","startsAt","11:00","endsAt","12:00"),200));
        assertThat(edited.path("days").get(0).path("activities").get(1).path("overlaps").asBoolean()).isFalse();
        var ordered=body(send(put(API+"/"+id+"/days/"+day+"/activity-order"),user,Map.of("activityIds",List.of(b,a)),200));
        assertThat(ordered.path("days").get(0).path("activities").get(0).path("id").asText()).isEqualTo(b);
        assertThat(body(send(delete(path+"/"+b),user,null,200)).path("days").get(0).path("activities").size()).isEqualTo(1);
    }

    @Test
    void copiesPublishedTemplateAndRollsBackWhenReferencedPlaceIsHidden() throws Exception {
        String user=token();
        var template=db.queryForObject("SELECT id FROM tripmind.itinerary_templates WHERE slug='ninh-binh-hai-ngay'",UUID.class);
        var input=trip("Từ mẫu","2026-12-15","2026-12-16");
        input.put("sourceTemplateId",template);
        var copy=body(send(post(API),user,input,201));
        var days=copy.path("days");
        assertThat(days.size()).isEqualTo(2);
        var activity=days.get(0).path("activities").get(0);
        assertThat(activity.path("source").asText()).isEqualTo("TEMPLATE");
        send(patch(path(id(copy),days.get(0).path("id").asText())+"/"+activity.path("id").asText()),user,Map.of("title","Bản riêng"),200);
        assertThat(db.queryForObject("SELECT count(*) FROM tripmind.template_activities WHERE title='Bản riêng'",Integer.class)).isZero();
        try(var conn=migrator();var sql=conn.createStatement()) {
            sql.execute("UPDATE tripmind.places SET status='ARCHIVED' WHERE slug='trang-an'");
            try {
                input.put("clientRequestId",UUID.randomUUID());
                send(post(API),user,input,409);
                mvc.perform(get(API).header("Authorization","Bearer "+user))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
            } finally {
                sql.execute("UPDATE tripmind.places SET status='PUBLISHED' WHERE slug='trang-an'");
            }
        }
    }

    @Test
    void storesCompanionsStatusBudgetArchiveAndSoftDelete() throws Exception {
        String token=token();
        var input=trip("Gia đình","2026-12-15","2026-12-16");
        input.put("partyType","FAMILY");
        input.put("partySize",3);
        input.put("companions",List.of("An"));
        input.put("budgetAmount","1200000.25");
        input.put("travelStyle","RELAXED");
        input.put("interestIds",db.queryForList("SELECT id FROM tripmind.travel_interests WHERE is_active LIMIT 2",Long.class));
        var data=body(send(post(API),token,input,201));
        String id=id(data);
        assertThat(data.path("trip").path("budgetAmount").asText()).isEqualTo("1200000.25");
        assertThat(data.path("interests").size()).isEqualTo(2);
        assertThat(body(send(post(API+"/"+id+"/companions"),token,Map.of("name","Bình"),200)).path("companions").size()).isEqualTo(2);
        send(delete(API+"/"+id+"/companions/2"),token,null,200);
        send(patch(API+"/"+id+"/status"),token,Map.of("status","COMPLETED"),200);
        send(put(API+"/"+id+"/archive"),token,Map.of("archived",true),200);
        mvc.perform(get(API).param("filter","ARCHIVED").header("Authorization","Bearer "+token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        send(delete(API+"/"+id),token,null,204);
        send(get(API+"/"+id),token,null,404);
        assertThat(db.queryForObject("SELECT deleted_at IS NOT NULL FROM tripmind.trips WHERE id=?",Boolean.class,UUID.fromString(id))).isTrue();
    }

    private Map<String,Object> trip(String title, String start, String end) {
        return new HashMap<>(Map.of("title",title,"startDate",start,"endDate",end,"partySize",2,"clientRequestId",UUID.randomUUID(),
                "regionIds",db.queryForList("SELECT id FROM tripmind.regions WHERE is_active ORDER BY id LIMIT 2",Long.class)));
    }
    private String token() throws Exception {
        String email=UUID.randomUUID()+"@example.invalid";
        String pass="TripIdentity9#fixture";
        String ip="127.0.0."+FIXTURE_IP.getAndIncrement();
        org.springframework.test.web.servlet.request.RequestPostProcessor address = request -> {
            request.setRemoteAddr(ip);
            return request;
        };
        send(post("/api/v1/auth/register").with(address),null,Map.of("email",email,"password",pass,"displayName","Người dùng kiểm thử"),201);
        return body(send(post("/api/v1/auth/login").with(address),null,Map.of("email",email,"password",pass),200)).path("accessToken").asText();
    }
    private MvcResult send(MockHttpServletRequestBuilder request,String token,Object body,int code) throws Exception {
        if (token!=null) request.header("Authorization","Bearer "+token);
        if (body!=null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        return mvc.perform(request).andExpect(status().is(code)).andReturn();
    }
    private JsonNode body(MvcResult result) throws Exception {return json.readTree(result.getResponse().getContentAsByteArray());}
    private static String id(JsonNode data) {return data.path("trip").path("id").asText();}
    private static String path(String id,String day) {return API+"/"+id+"/days/"+day+"/activities";}
    private static Connection migrator() throws Exception {
        return DriverManager.getConnection(url(),"tripmind_test_migrator",System.getenv("TRIPMIND_PG_IT_MIGRATOR_PASSWORD"));
    }
    private static String url() {
        return "jdbc:postgresql://127.0.0.1:"+Integer.parseInt(System.getenv("TRIPMIND_PG_IT_PORT"))+"/tripmind_phase07_test";
    }
}
