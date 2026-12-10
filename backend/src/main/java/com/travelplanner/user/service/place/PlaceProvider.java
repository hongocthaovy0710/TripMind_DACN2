package com.travelplanner.user.service.place;

import com.travelplanner.user.dto.response.ExternalPlace;
import java.util.List;

public interface PlaceProvider {
    List<ExternalPlace> search(String term, String area, String category);
    List<ExternalPlace> autocomplete(String term);
    ExternalPlace details(String id);
    ExternalPlace verify(String id);
}
