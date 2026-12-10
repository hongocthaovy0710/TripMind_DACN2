package com.travelplanner.user.controller;

import com.travelplanner.user.dto.response.ExternalPlace;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.place.GeoapifyClient;
import com.travelplanner.user.service.place.PlaceProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/places")
public class ExternalPlaceController {
    private final PlaceProvider provider;

    public ExternalPlaceController(PlaceProvider provider) { this.provider = provider; }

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
