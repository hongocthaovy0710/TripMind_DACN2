package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.CatalogResponses.*;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.EditorialCatalogRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.DateTimeException;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class EditorialCatalogService {
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> PLACE_KINDS = Set.of("", "ATTRACTION", "HOTEL", "RESTAURANT");
    private final EditorialCatalogRepository catalog;

    public EditorialCatalogService(EditorialCatalogRepository catalog) { this.catalog = catalog; }

    public Home home(Long region, Integer requestedMonth) {
        validateRegion(region);
        int month = requestedMonth == null ? ZonedDateTime.now(zone(region)).getMonthValue() : month(requestedMonth);
        var suggested = suggested(region);
        if (!catalog.available()) return new Home(false, month, List.of(), List.of(), List.of(), suggested,
                List.of(), List.of(), List.of());
        return new Home(true, month, catalog.features(region), catalog.featuredPlaces(region, 6),
                catalog.seasonal(month, region, 6), suggested, curated(region), List.of(), List.of());
    }

    public List<Place> featured(Long region) {
        validateRegion(region);
        requireCatalog();
        return catalog.featuredPlaces(region, 6);
    }

    public List<Place> suggested(Long region) {
        validateRegion(region);
        return catalog.places(region, "ATTRACTION", "", 0, 6).items();
    }

    public List<Template> curated(Long region) {
        validateRegion(region);
        requireCatalog();
        var selection = catalog.curatedTemplates(region, 8);
        return selection.isEmpty() ? catalog.templates(region, "", 0, 8).items() : selection;
    }

    public Page<Place> places(Long region, String kind, String q, int page, int size) {
        return places(region, kind, q, null, null, "name", page, size);
    }

    public Page<Place> places(Long region, String kind, String q, Long category, Integer season, String sort,
                              int page, int size) {
        validateRegion(region);
        pagination(page,size);
        if (!PLACE_KINDS.contains(kind)) throw ApiException.validation("Loại địa điểm không hợp lệ.");
        if (category != null && category <= 0) throw ApiException.validation("Danh mục không hợp lệ.");
        if (season != null) month(season);
        if (!Set.of("name", "relevance", "featured").contains(sort))
            throw ApiException.validation("Kiểu sắp xếp không hợp lệ.");
        String term = query(q);
        if (season != null || sort.equals("featured")) requireCatalog();
        return catalog.places(region, kind, term, category, season, sort, page, size);
    }

    public Place place(String key) { return catalog.place(key).orElseThrow(EditorialCatalogService::notFound); }

    public PlaceFilters filters(String kind) {
        if (!PLACE_KINDS.contains(kind)) throw ApiException.validation("Loại địa điểm không hợp lệ.");
        return catalog.filters(kind);
    }

    public PlaceGuide guide(String key) { return catalog.guide(place(key), catalog.available()); }

    public Page<Interest> interests(int page, int size) {
        pagination(page, size);
        return catalog.interests(page, size);
    }

    public List<Place> seasonal(int month, Long region) {
        validateRegion(region);
        month(month);
        requireCatalog();
        return catalog.seasonal(month,region,24);
    }

    public Page<Template> templates(Long region, String q, int page, int size) {
        validateRegion(region);
        pagination(page,size);
        String term = query(q);
        requireCatalog();
        return catalog.templates(region,term,page,size);
    }

    public TemplateDetail template(String key) {
        requireCatalog();
        var summary = catalog.template(key).orElseThrow(EditorialCatalogService::notFound);
        return new TemplateDetail(summary, catalog.templateDays(summary.id()));
    }

    public Recommendations personalized(UUID owner) {
        requireCatalog();
        var matches = catalog.recommendations(owner,6);
        return matches.isEmpty() ? new Recommendations(false,catalog.places(null,"ATTRACTION","",0,6).items())
                : new Recommendations(true,matches);
    }

    private void requireCatalog() {
        if (!catalog.available()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CATALOG_PENDING",
                "Danh mục du lịch đang được chuẩn bị.");
    }

    private ZoneId zone(Long region) {
        if (region != null) {
            var value = catalog.timeZone(region);
            if (value.isPresent()) {
                try { return ZoneId.of(value.get()); } catch (DateTimeException ignored) { return VIETNAM; }
            }
        }
        return VIETNAM;
    }

    private static int month(int value) {
        if (value < 1 || value > 12) throw ApiException.validation("Tháng phải từ 1 đến 12.");
        return value;
    }

    private static String query(String value) {
        if (value.length() > 120) throw ApiException.validation("Từ khóa dài tối đa 120 ký tự.");
        return value.strip();
    }

    private static void pagination(int page,int size) {
        if (page < 0 || page > 1000 || size < 1 || size > 30)
            throw ApiException.validation("Trang phải từ 0 đến 1000, kích thước từ 1 đến 30.");
    }

    private static void validateRegion(Long region) {
        if (region != null && region <= 0) throw ApiException.validation("Khu vực không hợp lệ.");
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND,"CONTENT_NOT_FOUND","Nội dung hiện không khả dụng.");
    }
}
