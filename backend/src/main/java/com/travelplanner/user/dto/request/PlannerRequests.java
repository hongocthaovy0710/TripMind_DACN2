package com.travelplanner.user.dto.request;

import com.travelplanner.user.dto.request.TripRequests.Style;
import com.travelplanner.user.service.place.RoutingProvider.Mode;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class PlannerRequests {
    private PlannerRequests() {}

    public record Preferences(@NotBlank @Size(max = 180) String title,
                              @NotNull @Positive Long regionId,
                              @NotNull LocalDate startDate, @NotNull LocalDate endDate,
                              @Min(1) @Max(100) int partySize, @NotNull Style travelStyle, @NotNull Mode transportMode,
                              @Size(max = 100) List<@NotNull @Positive Long> interestIds,
                              @PositiveOrZero @Digits(integer = 15, fraction = 0) BigDecimal budgetAmount) {}

    public record Generate(@NotNull UUID batchId, @NotEmpty @Size(max = 49)
                           List<@NotNull @Positive Integer> candidateIds) {}
    public record Save(@NotNull @Size(max = 49) List<@NotNull @Positive Integer> visitedCandidateIds) {}
}
