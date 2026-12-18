package com.travelplanner.user.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travelplanner.user.dto.request.TripRequests.*;
import com.travelplanner.user.dto.response.CatalogResponses.Page;
import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.dto.response.TripResponses.*;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.EditorialCatalogRepository;
import com.travelplanner.user.repository.TripDataRepository;
import com.travelplanner.user.repository.TripRepository;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.PlaceProvider;
import com.travelplanner.user.service.place.RoutingProvider.Coordinate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class TripService {
    private static final Set<String> FILTERS = Set.of("ALL","ACTIVE","ARCHIVED","DRAFT","PLANNED","PLANNING","UPCOMING","IN_PROGRESS","COMPLETED","CANCELLED");
    private final TripDataRepository data;
    private final TripRepository ownership;
    private final EditorialCatalogRepository catalog;
    private final PlaceProvider provider;
    private final ObjectMapper json;
    private final EmailOutboxService emailOutbox;

    public TripService(TripDataRepository data, TripRepository ownership, EditorialCatalogRepository catalog,
                       PlaceProvider provider, ObjectMapper json, EmailOutboxService emailOutbox) {
        this.data = data;
        this.ownership = ownership;
        this.catalog = catalog;
        this.provider = provider;
        this.json = json;
        this.emailOutbox=emailOutbox;
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Page<Summary> list(UUID owner, String q, String filter, String sort, int page, int size) {
        if (q.length() > 120 || !FILTERS.contains(filter) || !Set.of("updated","date","title").contains(sort)
                || page < 0 || page > 1000 || size < 1 || size > 30)
            throw ApiException.validation("Bộ lọc hoặc phân trang chuyến đi không hợp lệ.");
        requireReady();
        return data.page(owner,q,filter,sort,page,size);
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Details get(UUID owner, UUID id) {
        requireReady();
        return data.details(owner,id);
    }

    @Transactional(readOnly = true)
    public Statistics statistics(UUID owner, Long favorites) {
        requireReady();
        return data.statistics(owner, favorites);
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public TravelMap travelMap(UUID owner, int page) {
        if (page < 0 || page > 1000) throw ApiException.validation("Trang bản đồ không hợp lệ.");
        requireReady();
        return data.travelMap(owner,page);
    }

    @Transactional
    public Details create(UUID owner, TripInput input) {
        return create(owner, input, null);
    }

    @Transactional
    public Details copy(UUID owner, UUID sourceId, CopyTrip input) {
        requireReady();
        var request = input.clientRequestId();
        String fingerprint = hash(List.of("copy", sourceId, input.startDate()));
        data.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))").param("key",owner + ":" + request)
                .query((r,n) -> true).single();
        var existing = data.sql("SELECT id,request_hash FROM tripmind.trips WHERE owner_id=:owner AND client_request_id=:request")
                .param("owner",owner).param("request",request)
                .query((r,n) -> Map.entry(r.getObject(1,UUID.class),r.getString(2))).optional();
        if (existing.isPresent()) {
            var prior = existing.get();
            if (!fingerprint.equals(prior.getValue())) throw conflict("TRIP_REQUEST_REUSED", "Mã yêu cầu đã được dùng cho chuyến khác.");
            return data.details(owner,prior.getKey());
        }
        var source = lock(owner,sourceId);
        int days = duration(source.trip().startDate(),source.trip().endDate());
        LocalDate newEnd = checkedStart(input.startDate()).plusDays(days-1L);
        duration(input.startDate(),newEnd);
        UUID trip = data.sql("""
                INSERT INTO tripmind.trips(owner_id,source_template_id,title,start_date,end_date,party_size,party_type,
                    travel_style,transport_mode,currency_code,budget_amount,notes,client_request_id,request_hash)
                SELECT owner_id,source_template_id,left(title,168)||' (bản sao)',:start,:end,party_size,party_type,
                    travel_style,transport_mode,currency_code,budget_amount,notes,:request,:hash
                FROM tripmind.trips WHERE id=:source RETURNING id
                """).param("start",input.startDate()).param("end",newEnd).param("request",request)
                .param("hash",fingerprint).param("source",sourceId).query(UUID.class).single();
        data.sql("INSERT INTO tripmind.trip_destinations(trip_id,region_id,position) SELECT :trip,region_id,position FROM tripmind.trip_destinations WHERE trip_id=:source")
                .param("trip",trip).param("source",sourceId).update();
        data.sql("INSERT INTO tripmind.trip_interests(trip_id,interest_id) SELECT :trip,interest_id FROM tripmind.trip_interests WHERE trip_id=:source")
                .param("trip",trip).param("source",sourceId).update();
        data.sql("INSERT INTO tripmind.trip_saved_places(trip_id,place_id,notes) SELECT :trip,place_id,notes FROM tripmind.trip_saved_places WHERE trip_id=:source")
                .param("trip",trip).param("source",sourceId).update();
        boolean externalCountry = data.hasExternalCountry();
        String countryColumn = externalCountry ? ",country_code" : "";
        data.sql("""
                INSERT INTO tripmind.trip_external_places(trip_id,provider,external_id,name,region,address,latitude,longitude,
                    attribution,attribution_url,is_saved%s)
                SELECT :trip,provider,external_id,name,region,address,latitude,longitude,attribution,attribution_url,
                    is_saved%s FROM tripmind.trip_external_places WHERE trip_id=:source
                """.formatted(countryColumn, countryColumn)).param("trip",trip).param("source",sourceId).update();
        for (var day : source.days()) {
            var date = input.startDate().plusDays(ChronoUnit.DAYS.between(source.trip().startDate(),day.travelDate()));
            UUID newDay = insertDay(trip,date,day.regionId(),day.timeZone(),day.title());
            data.sql("""
                    INSERT INTO tripmind.itinerary_activities(trip_id,trip_day_id,place_id,external_place_id,title,position,
                        source,starts_at,ends_at,duration_minutes,travel_minutes,transport_mode,estimated_cost,currency_code,notes)
                    SELECT :trip,:day,a.place_id,cloned.id,a.title,a.position,'MANUAL',a.starts_at,a.ends_at,a.duration_minutes,
                        a.travel_minutes,a.transport_mode,a.estimated_cost,a.currency_code,a.notes
                    FROM tripmind.itinerary_activities a
                    LEFT JOIN tripmind.trip_external_places original ON original.id=a.external_place_id AND original.trip_id=a.trip_id
                    LEFT JOIN tripmind.trip_external_places cloned ON cloned.trip_id=:trip
                        AND cloned.provider=original.provider AND cloned.external_id=original.external_id
                    WHERE a.trip_id=:source AND a.trip_day_id=:sourceDay
                    """).param("trip",trip).param("day",newDay).param("source",sourceId).param("sourceDay",day.id()).update();
        }
        return data.details(owner,trip);
    }

    public record PlannedStop(int candidateId, UUID placeId, ExternalPlace external, Coordinate coordinate, String title,
                              java.time.LocalTime start, java.time.LocalTime end, int visitMinutes, Integer travelMinutes,
                              boolean visited) {
        public PlannedStop withVisited(boolean value) {
            return new PlannedStop(candidateId, placeId, external, coordinate, title, start, end, visitMinutes, travelMinutes, value);
        }
    }

    @Transactional
    public Details createFromPlanner(UUID owner, TripInput input, List<List<PlannedStop>> plan) {
        return create(owner, input, plan);
    }

    private Details create(UUID owner, TripInput input, List<List<PlannedStop>> plan) {
        requireReady();
        if (input.clientRequestId() == null) throw ApiException.validation("Thiếu mã yêu cầu tạo chuyến đi.");
        String fingerprint = hash(plan == null ? input : List.of(input, plan));
        data.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))")
                .param("key", owner + ":" + input.clientRequestId()).query((r,n) -> true).single();
        var existing = data.sql("SELECT id, request_hash FROM tripmind.trips WHERE owner_id=:owner AND client_request_id=:request")
                .param("owner", owner).param("request", input.clientRequestId())
                .query((r,n) -> Map.entry(r.getObject(1,UUID.class),r.getString(2))).optional();
        if (existing.isPresent()) {
            var prior = existing.get();
            if (!prior.getValue().equals(fingerprint)) throw conflict("TRIP_REQUEST_REUSED", "Mã yêu cầu đã được dùng với dữ liệu khác.");
            return data.details(owner,prior.getKey());
        }

        TemplatePlan template = input.sourceTemplateId() == null ? null : template(input.sourceTemplateId());
        List<Region> regions = data.regions(template == null ? regionIds(input.regionIds()) : template.regions());
        LocalDate end = template == null ? input.endDate() : checkedStart(input.startDate()).plusDays(template.days().size()-1L);
        int count = duration(input.startDate(),end);
        if (plan != null && (plan.size() != count || template != null))
            throw ApiException.validation("Lịch trình AI không phù hợp với ngày đi.");
        if (template != null && input.endDate() != null && !input.endDate().equals(end))
            throw ApiException.validation("Ngày kết thúc phải khớp số ngày của lịch trình mẫu.");
        var selected = validateCompanions(input);
        UUID id = data.sql("""
                INSERT INTO tripmind.trips(owner_id, source_template_id, title, start_date, end_date, party_size,
                 party_type, travel_style, transport_mode, currency_code, budget_amount, notes, client_request_id, request_hash)
                VALUES (:owner,:template,:title,:start,:end,:size,:party,:style,:transport,:currency,:budget,:notes,:request,:hash)
                RETURNING id
                """).params(fields(input,end)).param("owner",owner).param("template",input.sourceTemplateId())
                .param("request",input.clientRequestId()).param("hash",fingerprint).query(UUID.class).single();
        replaceRegions(id,regions);
        replaceInterests(id,input.interestIds());
        replaceCompanions(id,selected);
        for (int offset=0; offset<count; offset++) {
            var source = template == null ? null : template.days().get(offset);
            var region = regions.get(0);
            UUID day = insertDay(id,input.startDate().plusDays(offset),source == null ? region.id() : source.region(),
                    source == null ? region.timeZone() : source.zone(),source == null ? null : source.title());
            if (source != null) copyActivities(id,day,source.id());
            if (plan != null) writePlannedDay(id, day, region.id(), input.transportMode(), plan.get(offset));
        }
        for (PlaceRef place : listOrEmpty(input.places())) savePlace(id,place,null);
        return data.details(owner,id);
    }

    private void writePlannedDay(UUID trip, UUID day, long region, Transport mode, List<PlannedStop> stops) {
        for (int i = 0; i < stops.size(); i++) {
            var stop = stops.get(i);
            UUID external = null;
            if (stop.placeId() != null) {
                var coordinates = stop.coordinate();
                catalog.place(stop.placeId().toString()).filter(p -> p.regionId() == region && p.latitude() != null
                        && p.longitude() != null && p.latitude().doubleValue() == coordinates.latitude()
                        && p.longitude().doubleValue() == coordinates.longitude()).orElseThrow(() ->
                        conflict("AI_CANDIDATE_CHANGED", "Một địa điểm đã thay đổi. Hãy tạo lại lịch trình."));
            } else {
                var place = stop.external();
                external = storeExternalPlace(trip, place.externalId(), place, false);
            }
            var input = new ActivityInput(shortTitle(stop.title()), stop.placeId(), external, stop.start(), stop.end(),
                    stop.visitMinutes(), stop.travelMinutes(), mode, null, null, null, stop.visited() ? ActivityStatus.DONE : null);
            writeActivity(trip, day, null, i + 1, "AI", input);
        }
    }

    @Transactional
    public Details update(UUID owner, UUID id, TripInput input) {
        var current = lock(owner,id);
        if (input.version() == null || input.version() != current.trip().version())
            throw conflict("TRIP_VERSION", "Chuyến đi đã thay đổi. Hãy tải lại trước khi lưu.");
        int count = duration(input.startDate(),input.endDate());
        if (!current.trip().currencyCode().equals(currency(input.currencyCode())) && current.tripToolsAvailable()) {
            data.sql("SELECT set_config('tripmind.account_id',:owner,true)").param("owner",owner.toString()).query(String.class).single();
            if (data.sql("SELECT EXISTS (SELECT 1 FROM tripmind.trip_expenses WHERE trip_id=:id)")
                    .param("id",id).query(Boolean.class).single()) {
                throw conflict("TRIP_CURRENCY_IN_USE", "Chuyến đi đã có chi tiêu thực tế, không thể đổi loại tiền.");
            }
        }
        var regions = data.regions(regionIds(input.regionIds()));
        var regionIds = regions.stream().map(Region::id).toList();
        var companions = validateCompanions(input);
        var days = current.days();
        for (int i=0; i<days.size(); i++) {
            var day = days.get(i);
            if (!day.activities().isEmpty() && (i >= count || !regionIds.contains(day.regionId())))
                throw conflict("TRIP_DAYS_IN_USE", "Hãy chuyển hoặc xóa hoạt động của ngày hoặc khu vực bị loại trước khi lưu.");
        }
        data.sql("""
                UPDATE tripmind.trips SET title=:title,start_date=:start,end_date=:end,party_size=:size,
                party_type=:party,travel_style=:style,transport_mode=:transport,currency_code=:currency,
                budget_amount=:budget,notes=:notes,updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=:id
                """).params(fields(input,input.endDate())).param("id",id).update();
        resizeDays(id,days,regions,input.startDate(),count);
        replaceRegions(id,regions);
        replaceInterests(id,input.interestIds());
        replaceCompanions(id,companions);
        emailOutbox.enqueueTripIfOptedIn(owner,id,"TRIP_UPDATED");
        return data.details(owner,id);
    }

    @Transactional
    public Details destinations(UUID owner, UUID id, Destinations input) {
        var current = lock(owner,id);
        var regions = data.regions(regionIds(input.regionIds()));
        var regionIds = regions.stream().map(Region::id).toList();
        if (current.days().stream().anyMatch(d -> !regionIds.contains(d.regionId()) && !d.activities().isEmpty()))
            throw conflict("TRIP_DAYS_IN_USE", "Hãy đổi khu vực của ngày có hoạt động trước khi bỏ điểm đến.");
        resizeDays(id,current.days(),regions,current.trip().startDate(),current.days().size());
        replaceRegions(id,regions);
        return changed(owner,id);
    }

    @Transactional
    public Details status(UUID owner, UUID id, Status value) {
        Details current=lock(owner,id);
        if(current.trip().status().equals(value.name())) return current;
        data.sql("""
                UPDATE tripmind.trips SET status=:status,
                completed_at=CASE WHEN :status='COMPLETED' THEN COALESCE(completed_at,CURRENT_TIMESTAMP) ELSE NULL END
                WHERE id=:id
                """).param("id",id).param("status",value.name()).update();
        if(value==Status.CANCELLED) emailOutbox.enqueueTripIfOptedIn(owner,id,"TRIP_CANCELLED");
        return changed(owner,id);
    }

    @Transactional
    public Details archive(UUID owner, UUID id, boolean archived) {
        lock(owner,id);
        data.sql("UPDATE tripmind.trips SET archived_at=CASE WHEN :archived THEN COALESCE(archived_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE id=:id")
                .param("id",id).param("archived",archived).update();
        return changed(owner,id);
    }

    @Transactional
    public void delete(UUID owner, UUID id) {
        lock(owner,id);
        data.sql("UPDATE tripmind.trips SET deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP, version=version+1 WHERE id=:id")
                .param("id",id).update();
    }

    @Transactional
    public Details day(UUID owner, UUID id, UUID dayId, DayChange input) {
        var current = lock(owner,id);
        day(current,dayId);
        var region = current.destinations().stream().filter(r -> r.id()==input.regionId()).findFirst()
                .orElseThrow(() -> ApiException.validation("Ngày phải thuộc một khu vực của chuyến đi."));
        data.sql("UPDATE tripmind.trip_days SET region_id=:region,time_zone=:zone,title=:title WHERE trip_id=:id AND id=:day")
                .param("region",region.id()).param("zone",region.timeZone()).param("title",blankToNull(input.title()))
                .param("id",id).param("day",dayId).update();
        return changed(owner,id);
    }

    @Transactional
    public Details addCompanion(UUID owner, UUID id, String name) {
        var current = lock(owner,id);
        var names = new ArrayList<>(current.companions().stream().map(Companion::name).toList());
        if (names.size() >= current.trip().partySize()-1)
            throw ApiException.validation("Hãy tăng tổng số người trước khi thêm người đồng hành.");
        names.add(name.strip());
        replaceCompanions(id,names);
        return changed(owner,id);
    }

    @Transactional
    public Details removeCompanion(UUID owner, UUID id, int position) {
        lock(owner,id);
        int count = data.sql("DELETE FROM tripmind.trip_companions WHERE trip_id=:id AND position=:position")
                .param("id",id).param("position",position).update();
        if (count == 0) throw TripDataRepository.missing();
        return changed(owner,id);
    }

    @Transactional
    public Details addPlace(UUID owner, UUID id, AddPlace input) {
        var current = lock(owner,id);
        Day day = input.dayId() == null ? null : day(current,input.dayId());
        savePlace(id,input.place(),day);
        return changed(owner,id);
    }

    @Transactional
    public Details unsavePlace(UUID owner, UUID id, UUID place) {
        lock(owner,id);
        data.sql("DELETE FROM tripmind.trip_saved_places WHERE trip_id=:id AND place_id=:place")
                .param("id",id).param("place",place).update();
        data.sql("UPDATE tripmind.trip_external_places SET is_saved=false WHERE trip_id=:id AND id=:place AND is_saved")
                .param("id",id).param("place",place).update();
        return changed(owner,id);
    }

    @Transactional
    public Details activity(UUID owner, UUID id, UUID dayId, UUID activityId, ActivityInput input) {
        var day = day(lock(owner,id),dayId);
        Activity old = activityId == null ? null : item(day,activityId);
        if (input.placeId() != null && (old == null || !input.placeId().equals(old.placeId()))) publicPlace(input.placeId());
        if (input.externalPlaceId() != null) {
            boolean exists = data.sql("SELECT EXISTS(SELECT 1 FROM tripmind.trip_external_places WHERE trip_id=:id AND id=:place)")
                    .param("id",id).param("place",input.externalPlaceId()).query(Boolean.class).single();
            if (!exists) throw TripDataRepository.missing();
        }
        writeActivity(id,day,old,input);
        return changed(owner,id);
    }

    @Transactional
    public Details removeActivity(UUID owner, UUID id, UUID dayId, UUID activityId) {
        var removed = item(day(lock(owner,id),dayId),activityId);
        data.sql("DELETE FROM tripmind.itinerary_activities WHERE id=:activity AND trip_id=:id AND trip_day_id=:day")
                .param("activity",activityId).param("id",id).param("day",dayId).update();
        compactPositions(id,dayId,removed.position());
        return changed(owner,id);
    }

    @Transactional
    public Details visit(UUID owner, UUID id, UUID dayId, UUID activityId, boolean visited) {
        var current = lock(owner, id);
        var activity = item(day(current, dayId), activityId);
        if (activity.placeId() == null && activity.externalPlaceId() == null)
            throw ApiException.validation("Chỉ hoạt động có địa điểm mới có thể đánh dấu đã ghé thăm.");
        if ("CANCELLED".equals(current.trip().status()))
            throw conflict("TRIP_VISIT_UNAVAILABLE", "Chuyến đi đã hủy không thể cập nhật lượt ghé thăm.");
        if (visited == "DONE".equals(activity.status())) return current;
        if ("SKIPPED".equals(activity.status()))
            throw conflict("TRIP_VISIT_SKIPPED", "Hãy đưa hoạt động đã bỏ qua trở lại lịch trình trước.");
        data.sql("""
            UPDATE tripmind.itinerary_activities SET status=:status,updated_at=CURRENT_TIMESTAMP
            WHERE trip_id=:trip AND trip_day_id=:day AND id=:activity
            """).param("status", visited ? "DONE" : "PLANNED").param("trip", id)
                .param("day", dayId).param("activity", activityId).update();
        return changed(owner, id);
    }

    @Transactional
    public Details moveActivity(UUID owner, UUID id, UUID dayId, UUID activityId, UUID targetId) {
        var trip = lock(owner,id);
        var activity = item(day(trip,dayId),activityId);
        var target = day(trip,targetId);
        if (dayId.equals(targetId)) return trip;
        if (target.activities().size() >= 100) throw ApiException.validation("Một ngày tối đa 100 hoạt động.");
        data.sql("""
                UPDATE tripmind.itinerary_activities SET trip_day_id=:target,position=:position,updated_at=CURRENT_TIMESTAMP
                WHERE id=:activity AND trip_id=:id AND trip_day_id=:day
                """).param("target",targetId).param("position",nextPosition(target)).param("activity",activityId)
                .param("id",id).param("day",dayId).update();
        compactPositions(id,dayId,activity.position());
        return changed(owner,id);
    }

    private void compactPositions(UUID trip, UUID day, int vacant) {
        data.sql("SET CONSTRAINTS tripmind.itinerary_activities_trip_day_id_position_key DEFERRED").update();
        data.sql("UPDATE tripmind.itinerary_activities SET position=position-1 WHERE trip_id=:trip AND trip_day_id=:day AND position>:vacant")
                .param("trip",trip).param("day",day).param("vacant",vacant).update();
    }

    @Transactional
    public Details order(UUID owner, UUID id, UUID dayId, List<UUID> order) {
        var day = day(lock(owner,id),dayId);
        var current = new HashSet<>(day.activities().stream().map(Activity::id).toList());
        if (order.size() != current.size() || !current.equals(new HashSet<>(order)))
            throw conflict("TRIP_ACTIVITY_ORDER", "Thứ tự phải gồm đúng các hoạt động hiện tại của ngày.");
        data.sql("SET CONSTRAINTS tripmind.itinerary_activities_trip_day_id_position_key DEFERRED").update();
        for (int i=0; i<order.size(); i++) {
            data.sql("UPDATE tripmind.itinerary_activities SET position=:position,updated_at=CURRENT_TIMESTAMP WHERE trip_id=:id AND trip_day_id=:day AND id=:activity")
                    .param("position",i+1).param("id",id).param("day",dayId).param("activity",order.get(i)).update();
        }
        return changed(owner,id);
    }

    private void savePlace(UUID id, PlaceRef ref, Day day) {
        if ((ref.placeId() == null) == (ref.externalId() == null))
            throw ApiException.validation("Chọn đúng một địa điểm TripMind hoặc Geoapify.");
        UUID externalId = null;
        String name;
        if (ref.placeId() != null) {
            name = publicPlace(ref.placeId());
            if (day == null) data.sql("""
                    INSERT INTO tripmind.trip_saved_places(trip_id,place_id) VALUES(:id,:place)
                    ON CONFLICT(trip_id,place_id) DO NOTHING
                    """).param("id",id).param("place",ref.placeId()).update();
        } else {
            if (!GeoapifyClient.validId(ref.externalId())) throw ApiException.validation("Mã Geoapify không hợp lệ.");
            record Stored(UUID id, String name) {}
            var existing = data.sql("SELECT id,name FROM tripmind.trip_external_places WHERE trip_id=:id AND provider='geoapify' AND external_id=:external")
                    .param("id",id).param("external",ref.externalId())
                    .query((r,n) -> new Stored(r.getObject(1,UUID.class),r.getString(2))).optional();
            if (existing.isPresent()) {
                externalId = existing.get().id();
                name = existing.get().name();
                if (day == null) data.sql("UPDATE tripmind.trip_external_places SET is_saved=true WHERE trip_id=:id AND id=:place")
                        .param("id",id).param("place",externalId).update();
            } else {
                ExternalPlace place = provider.verify(ref.externalId());
                externalId = storeExternalPlace(id, ref.externalId(), place, day == null);
                name = place.name();
            }
        }
        if (day != null) writeActivity(id,day,null,new ActivityInput(shortTitle(name),ref.placeId(),externalId,
                null,null,null,null,null,null,null,null,null));
    }

    private UUID storeExternalPlace(UUID trip, String providerId, ExternalPlace place, boolean saved) {
        if (!"geoapify".equals(place.provider()) || !GeoapifyClient.validId(place.externalId())
                || place.name() == null || place.name().isBlank())
            throw ApiException.validation("Không thể xác minh địa điểm Geoapify.");
        boolean coordinates = Coordinate.valid(place.latitude(), place.longitude());
        boolean countrySupported = data.hasExternalCountry();
        String country = place.countryCode() == null ? null : place.countryCode().toUpperCase(Locale.ROOT);
        String sql = """
                INSERT INTO tripmind.trip_external_places(trip_id,provider,external_id,name,address,region,latitude,longitude,
                    attribution,attribution_url,is_saved%s)
                VALUES(:id,'geoapify',:external,:name,:address,:region,:lat,:lon,:attribution,:url,:saved%s) RETURNING id
                """.formatted(countrySupported ? ",country_code" : "", countrySupported ? ",:country" : "");
        return data.sql(sql).param("id",trip).param("external",providerId).param("name",place.name())
                .param("address",place.address()).param("region",place.region())
                .param("lat",coordinates ? place.latitude() : null).param("lon",coordinates ? place.longitude() : null)
                .param("attribution",place.attribution()).param("url",place.attributionUrl())
                .param("saved",saved).param("country",country != null && country.matches("[A-Z]{2}") ? country : null)
                .query(UUID.class).single();
    }

    private void writeActivity(UUID id, Day day, Activity old, ActivityInput input) {
        if (old == null && day.activities().size() >= 100)
            throw ApiException.validation("Một ngày tối đa 100 hoạt động.");
        writeActivity(id, day.id(), old, old == null ? nextPosition(day) : old.position(), "MANUAL", input);
    }

    private void writeActivity(UUID id, UUID day, Activity old, int position, String source, ActivityInput input) {
        if (input.placeId() != null && input.externalPlaceId() != null)
            throw ApiException.validation("Hoạt động chỉ có thể liên kết một địa điểm.");
        if ((input.startsAt() == null) != (input.endsAt() == null) ||
                (input.startsAt() != null && !input.endsAt().isAfter(input.startsAt())))
            throw ApiException.validation("Nhập đủ hai giờ và chọn giờ kết thúc sau giờ bắt đầu.");
        String sql = old == null ? """
                INSERT INTO tripmind.itinerary_activities(trip_id,trip_day_id,place_id,external_place_id,title,position,source,
                 starts_at,ends_at,duration_minutes,travel_minutes,transport_mode,estimated_cost,currency_code,notes,status)
                VALUES(:trip,:day,:place,:external,:title,:position,:source,:starts,:ends,:duration,:travel,:transport,:cost,:currency,:notes,:status)
                """ : """
                UPDATE tripmind.itinerary_activities SET place_id=:place,external_place_id=:external,title=:title,
                 starts_at=:starts,ends_at=:ends,duration_minutes=:duration,travel_minutes=:travel,transport_mode=:transport,
                 estimated_cost=:cost,currency_code=:currency,notes=:notes,status=:status,updated_at=CURRENT_TIMESTAMP
                WHERE trip_id=:trip AND trip_day_id=:day AND id=:activity
                """;
        data.sql(sql).param("trip",id).param("day",day).param("place",input.placeId()).param("external",input.externalPlaceId())
                .param("title",input.title().strip()).param("position",position).param("source",source).param("activity",old == null ? null : old.id())
                .param("starts",input.startsAt()).param("ends",input.endsAt()).param("duration",input.durationMinutes())
                .param("travel",input.travelMinutes()).param("transport",enumName(input.transportMode())).param("cost",input.estimatedCost())
                .param("currency",input.estimatedCost()==null ? null : currency(input.currencyCode())).param("notes",blankToNull(input.notes()))
                .param("status",input.status()==null ? (old == null ? "PLANNED" : old.status()) : input.status().name()).update();
    }

    private String publicPlace(UUID id) {
        return catalog.place(id.toString()).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND,"TRIP_PLACE_NOT_FOUND","Địa điểm này không còn công khai.")).name();
    }

    private static int nextPosition(Day day) {
        return day.activities().stream().mapToInt(Activity::position).max().orElse(0)+1;
    }

    private record TemplateDay(UUID id, long region, int number, String zone, String title) {}
    private record TemplatePlan(List<Long> regions, List<TemplateDay> days) {}

    private TemplatePlan template(UUID template) {
        var summary = catalog.template(template.toString()).orElseThrow(() ->
                new ApiException(HttpStatus.NOT_FOUND,"TRIP_TEMPLATE_NOT_FOUND","Lịch trình mẫu này không còn công khai."));
        var days = data.sql("""
                SELECT id,region_id,day_number,time_zone,title FROM tripmind.template_days WHERE template_id=:id ORDER BY day_number
                """).param("id",template).query((r,n) -> new TemplateDay(r.getObject(1,UUID.class),r.getLong(2),r.getInt(3),r.getString(4),r.getString(5))).list();
        if (days.isEmpty() || days.size()>90) throw invalidTemplate();
        var regions = new LinkedHashSet<Long>();
        regions.add(summary.primaryRegionId());
        for (int i=0; i<days.size(); i++) {
            if (days.get(i).number()!=i+1) throw invalidTemplate();
            regions.add(days.get(i).region());
        }
        return new TemplatePlan(List.copyOf(regions),days);
    }

    private void copyActivities(UUID trip, UUID day, UUID source) {
        int copied = data.sql("""
                INSERT INTO tripmind.itinerary_activities (trip_id,trip_day_id,place_id,source,title,position,starts_at,ends_at,
                    travel_minutes,transport_mode,estimated_cost,currency_code,notes)
                SELECT :trip,:day,a.place_id,'TEMPLATE',a.title,row_number() OVER (ORDER BY a.position),a.starts_at,a.ends_at,
                    a.travel_minutes,a.transport_mode,a.estimated_cost,a.currency_code,a.notes
                FROM tripmind.template_activities a
                WHERE a.template_day_id=:source AND (a.place_id IS NULL OR EXISTS (
                    SELECT 1 FROM tripmind.places p JOIN tripmind.regions r ON r.id=p.region_id
                    JOIN tripmind.place_categories c ON c.id=p.category_id
                    WHERE p.id=a.place_id AND p.status='PUBLISHED' AND r.is_active AND c.is_active))
                """).param("trip",trip).param("day",day).param("source",source).update();
        int expected = data.sql("SELECT count(*) FROM tripmind.template_activities WHERE template_day_id=:source")
                .param("source",source).query(Integer.class).single();
        if (copied != expected || copied > 100) throw invalidTemplate();
    }

    private void resizeDays(UUID id, List<Day> existing, List<Region> regions, LocalDate start, int count) {
        var available = new HashSet<>(regions.stream().map(Region::id).toList());
        var primary = regions.get(0);
        for (int i=count; i<existing.size(); i++) {
            data.sql("DELETE FROM tripmind.trip_days WHERE trip_id=:id AND id=:day")
                    .param("id",id).param("day",existing.get(i).id()).update();
        }
        int kept = Math.min(count,existing.size());
        boolean moveForward = kept > 0 && existing.get(0).travelDate().isBefore(start);
        for (int n=0; n<kept; n++) {
            int i = moveForward ? kept-1-n : n;
            var day = existing.get(i);
            boolean keepRegion = available.contains(day.regionId());
            data.sql("UPDATE tripmind.trip_days SET travel_date=:date,region_id=:region,time_zone=:zone WHERE trip_id=:id AND id=:day")
                    .param("date",start.plusDays(i)).param("region",keepRegion?day.regionId():primary.id())
                    .param("zone",keepRegion?day.timeZone():primary.timeZone()).param("id",id).param("day",day.id()).update();
        }
        for (int i=kept; i<count; i++) insertDay(id,start.plusDays(i),primary.id(),primary.timeZone(),null);
    }

    private UUID insertDay(UUID id, LocalDate date, long region, String zone, String title) {
        return data.sql("""
                INSERT INTO tripmind.trip_days(trip_id,region_id,travel_date,time_zone,title)
                VALUES(:id,:region,:date,:zone,:title) RETURNING id
                """).param("id",id).param("region",region).param("date",date).param("zone",zone).param("title",title).query(UUID.class).single();
    }

    private void replaceRegions(UUID id, List<Region> regions) {
        data.sql("DELETE FROM tripmind.trip_destinations WHERE trip_id=:id").param("id",id).update();
        for (int i=0; i<regions.size(); i++) {
            data.sql("INSERT INTO tripmind.trip_destinations(trip_id,region_id,position) VALUES(:id,:region,:position)")
                    .param("id",id).param("region",regions.get(i).id()).param("position",i+1).update();
        }
    }

    private void replaceInterests(UUID id, List<Long> interests) {
        data.sql("DELETE FROM tripmind.trip_interests WHERE trip_id=:id").param("id",id).update();
        var ids = new LinkedHashSet<>(listOrEmpty(interests));
        if (ids.isEmpty()) return;
        int inserted = data.sql("""
                INSERT INTO tripmind.trip_interests(trip_id,interest_id)
                SELECT :id,i.id FROM tripmind.travel_interests i WHERE i.id IN (:ids) AND i.is_active
                """).param("id",id).param("ids",ids).update();
        if (inserted!=ids.size()) throw ApiException.validation("Sở thích đã chọn không còn khả dụng.");
    }

    private void replaceCompanions(UUID id, List<String> names) {
        data.sql("DELETE FROM tripmind.trip_companions WHERE trip_id=:id").param("id",id).update();
        for (int i=0; i<names.size(); i++) {
            data.sql("INSERT INTO tripmind.trip_companions(trip_id,position,name) VALUES(:id,:position,:name)")
                    .param("id",id).param("position",i+1).param("name",names.get(i)).update();
        }
    }

    private Details lock(UUID owner, UUID id) {
        requireReady();
        ownership.lockOwned(id,owner).orElseThrow(TripDataRepository::missing);
        return data.details(owner,id);
    }

    private Details changed(UUID owner, UUID id) {
        data.sql("UPDATE tripmind.trips SET updated_at=CURRENT_TIMESTAMP,version=version+1 WHERE id=:id").param("id",id).update();
        return data.details(owner,id);
    }

    private void requireReady() {
        if (!data.ready()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"TRIP_MIGRATION_PENDING",
                "Tính năng chuyến đi đang chờ cập nhật cơ sở dữ liệu.");
    }

    private static Day day(Details current, UUID day) {
        return current.days().stream().filter(item -> item.id().equals(day)).findFirst().orElseThrow(TripDataRepository::missing);
    }

    private static Activity item(Day day, UUID id) {
        return day.activities().stream().filter(item -> item.id().equals(id)).findFirst().orElseThrow(TripDataRepository::missing);
    }

    private static List<Long> regionIds(List<Long> ids) {
        if (ids == null || ids.isEmpty() || new HashSet<>(ids).size()!=ids.size())
            throw ApiException.validation("Hãy chọn ít nhất một khu vực và không chọn trùng.");
        return ids;
    }

    private static List<String> validateCompanions(TripInput input) {
        var names = listOrEmpty(input.companions()).stream().map(String::strip).toList();
        if (names.size()>=input.partySize()) throw ApiException.validation("Số người đồng hành phải ít hơn tổng số người.");
        if (input.partyType()==PartyType.SOLO && input.partySize()!=1 || input.partyType()==PartyType.COUPLE && input.partySize()!=2)
            throw ApiException.validation("Số người chưa phù hợp với kiểu nhóm đã chọn.");
        return names;
    }

    private static int duration(LocalDate start, LocalDate end) {
        checkedStart(start);
        if (end == null || end.isBefore(start) || ChronoUnit.DAYS.between(start,end)>=90 || end.getYear()>9999)
            throw ApiException.validation("Thời lượng chuyến đi phải từ 1 đến 90 ngày.");
        return (int) ChronoUnit.DAYS.between(start,end)+1;
    }

    private static LocalDate checkedStart(LocalDate start) {
        if (start == null || start.getYear()<1900 || start.getYear()>9999)
            throw ApiException.validation("Ngày bắt đầu không hợp lệ.");
        return start;
    }

    private String hash(Object request) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(request)));
        } catch (JsonProcessingException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("Cannot hash trip creation input",error);
        }
    }

    private static Map<String,Object> fields(TripInput input, LocalDate end) {
        var map = new HashMap<String,Object>();
        map.put("title",input.title().strip());
        map.put("start",input.startDate());
        map.put("end",end);
        map.put("size",input.partySize());
        map.put("party",enumName(input.partyType()));
        map.put("style",enumName(input.travelStyle()));
        map.put("transport",enumName(input.transportMode()));
        map.put("currency",currency(input.currencyCode()));
        map.put("budget",input.budgetAmount());
        map.put("notes",blankToNull(input.notes()));
        return map;
    }

    private static <T> List<T> listOrEmpty(List<T> values) { return values == null ? List.of() : values; }
    private static String currency(String value) { return value == null ? "VND" : value; }
    private static String enumName(Enum<?> item) { return item == null ? null : item.name(); }
    private static String blankToNull(String value) { return value == null || value.isBlank() ? null : value.strip(); }
    private static String shortTitle(String name) {
        return name.codePointCount(0,name.length())<=180 ? name : name.substring(0,name.offsetByCodePoints(0,180));
    }
    private static ApiException invalidTemplate() {
        return conflict("TRIP_TEMPLATE_INCOMPLETE","Lịch trình mẫu có ngày hoặc địa điểm không còn hợp lệ. Chuyến đi chưa được tạo.");
    }
    private static ApiException conflict(String code, String message) { return new ApiException(HttpStatus.CONFLICT,code,message); }
}
