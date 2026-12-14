package com.travelplanner.user.service.planner;

import com.travelplanner.user.dto.request.PlannerRequests.Preferences;
import com.travelplanner.user.dto.request.TripRequests.Style;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class PlannerCandidateCollectorTest {
    @Test
    void deduplicatesDiacriticsPunctuationAndNotreDameTowerVariants() {
        var north = PlannerCandidateCollector.nameKey("Notre-Dame de Paris — Tour Nord");
        var south = PlannerCandidateCollector.nameKey("Notre Dame de Paris, Tour Sud");
        assertEquals(north, south);
    }

    @Test
    void keepsDistinctPlacesThatOnlyShareADirectionWord() {
        var north = PlannerCandidateCollector.nameKey("North Beach");
        var south = PlannerCandidateCollector.nameKey("South Beach");
        assertNotEquals(north, south);
    }

    @Test
    void normalizesCaseAndAccentedCharacters() {
        assertEquals("cafe de flore", PlannerCandidateCollector.nameKey("CAFÉ de Flore"));
    }

    @Test
    void candidateTargetScalesWithTripLengthAndPace() {
        assertEquals(12, PlannerCandidateCollector.candidateTarget(preferences(1, Style.RELAXED)));
        assertEquals(16, PlannerCandidateCollector.candidateTarget(preferences(1, Style.BALANCED)));
        assertEquals(20, PlannerCandidateCollector.candidateTarget(preferences(1, Style.PACKED)));
        assertEquals(46, PlannerCandidateCollector.candidateTarget(preferences(5, Style.RELAXED)));
        assertEquals(54, PlannerCandidateCollector.candidateTarget(preferences(5, Style.PACKED)));
        assertEquals(56, PlannerCandidateCollector.candidateTarget(preferences(6, Style.RELAXED)));
        assertEquals(70, PlannerCandidateCollector.candidateTarget(preferences(7, Style.PACKED)));
    }

    @Test
    void selectedStopCapacityFollowsDailyTravelPace() {
        assertEquals(3, PlannerCandidateCollector.maximumSelectedStops(1, Style.RELAXED));
        assertEquals(15, PlannerCandidateCollector.maximumSelectedStops(3, Style.BALANCED));
        assertEquals(49, PlannerCandidateCollector.maximumSelectedStops(7, Style.PACKED));
        assertEquals(21, PlannerCandidateCollector.defaultSelectedStops(7, Style.BALANCED));
    }

    private Preferences preferences(int days, Style style) {
        LocalDate start = LocalDate.of(2026, 1, 1);
        return new Preferences("Test", 1L, start, start.plusDays(days - 1L), 1, style, Mode.WALK, List.of(), null);
    }
}
