package com.travelplanner.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.dto.response.ExternalPlace;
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
                when(provider.search("","Đà Nẵng","")).thenReturn(List.of(external(EXTERNAL,"Cầu Rồng",new Coordinate(16.0611,108.2282))));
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
                        new RouteMatrixProvider.Cell(1,0,RouteMatrixProvider.Status.AVAILABLE,950.0,91.0)));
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
                var trip=body(send(post(savePath),owner,null,200));
                assertThat(body(send(post(savePath),owner,null,200)).at("/trip/id")).isEqualTo(trip.at("/trip/id"));
                assertThat(trip.at("/days/0/activities")).hasSize(2);
                assertThat(trip.at("/days/0/activities/0/source").asText()).isEqualTo("AI");
                assertThat(trip.at("/days/0/activities/0/externalPlaceId").isTextual()).isTrue();
                assertThat(trip.at("/days/0/activities/1/travelMinutes").asInt()).isEqualTo(2);
                send(get(API+"/"+id(trip)),stranger,null,404);
            } finally {
                setup.execute("UPDATE tripmind.places SET latitude=NULL,longitude=NULL WHERE slug='bien-my-khe'");
            }
        }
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
                List.of(),null,null,null,"OpenStreetMap","https://www.openstreetmap.org/copyright");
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
