package com.travelplanner.user.controller;

import com.travelplanner.user.dto.response.CatalogResponses.*;
import com.travelplanner.user.service.EditorialCatalogService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class EditorialCatalogController {
    private final EditorialCatalogService catalog;

    public EditorialCatalogController(EditorialCatalogService catalog) { this.catalog = catalog; }

    @GetMapping("/home")
    public Home home(@RequestParam(required = false) Long regionId, @RequestParam(required = false) Integer month) {
        return catalog.home(regionId,month);
    }

    @GetMapping("/places")
    public Page<Place> places(@RequestParam(required = false) Long regionId, @RequestParam(defaultValue = "") String kind,
                              @RequestParam(defaultValue = "") String q, @RequestParam(required = false) Long categoryId,
                              @RequestParam(required = false) Integer month, @RequestParam(defaultValue = "name") String sort,
                              @RequestParam(defaultValue = "0") int page,
                              @RequestParam(defaultValue = "12") int size) {
        return catalog.places(regionId,kind,q,categoryId,month,sort,page,size);
    }

    @GetMapping("/places/{key}")
    public Place place(@PathVariable String key) { return catalog.place(key); }

    @GetMapping("/places/filters")
    public PlaceFilters filters(@RequestParam(defaultValue = "ATTRACTION") String kind) { return catalog.filters(kind); }

    @GetMapping("/places/{key}/guide")
    public PlaceGuide guide(@PathVariable String key) { return catalog.guide(key); }

    @GetMapping("/travel-interests")
    public Page<Interest> interests(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "30") int size) {
        return catalog.interests(page, size);
    }

    @GetMapping("/destinations/seasonal")
    public List<Place> seasonal(@RequestParam int month, @RequestParam(required = false) Long regionId) {
        return catalog.seasonal(month,regionId);
    }

    @GetMapping("/destinations/featured")
    public List<Place> featured(@RequestParam(required = false) Long regionId) {
        return catalog.featured(regionId);
    }

    @GetMapping("/destinations/suggested")
    public List<Place> suggested(@RequestParam(required = false) Long regionId) {
        return catalog.suggested(regionId);
    }

    @GetMapping("/itinerary-templates/curated")
    public List<Template> curated(@RequestParam(required = false) Long regionId) {
        return catalog.curated(regionId);
    }

    @GetMapping("/itinerary-templates")
    public Page<Template> templates(@RequestParam(required = false) Long regionId, @RequestParam(defaultValue = "") String q,
                                    @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "12") int size) {
        return catalog.templates(regionId,q,page,size);
    }

    @GetMapping("/itinerary-templates/{key}")
    public TemplateDetail template(@PathVariable String key) { return catalog.template(key); }

    @GetMapping("/recommendations/personalized")
    public ResponseEntity<Recommendations> personalized(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(catalog.personalized(UUID.fromString(jwt.getSubject())));
    }
}
