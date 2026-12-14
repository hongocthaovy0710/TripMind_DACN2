package com.travelplanner.user.dto.response;

import java.util.List;

public record ExternalPlace(String provider, String externalId, String name, String address, String region,
                            Double latitude, Double longitude, List<String> categories, String openingHours,
                            String website, String phone, String attribution, String attributionUrl,
                            String country, String countryCode, String timeZone) {
    public ExternalPlace(String provider, String externalId, String name, String address, String region,
                         Double latitude, Double longitude, List<String> categories, String openingHours,
                         String website, String phone, String attribution, String attributionUrl) {
        this(provider, externalId, name, address, region, latitude, longitude, categories, openingHours,
                website, phone, attribution, attributionUrl, null, null, null);
    }
}
