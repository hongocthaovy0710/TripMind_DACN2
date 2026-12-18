package com.travelplanner.user.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class TripRequests {
    public record VisitChange(@NotNull Boolean visited) {}
    public record CopyTrip(@NotNull LocalDate startDate, @NotNull UUID clientRequestId) {}
    private TripRequests() {}

    public enum Status { DRAFT, PLANNED, IN_PROGRESS, COMPLETED, CANCELLED }
    public enum PartyType { SOLO, COUPLE, FRIENDS, FAMILY, OTHER }
    public enum Style { RELAXED, BALANCED, PACKED }
    public enum Transport { WALK, BIKE, CAR, MOTORBIKE, PUBLIC_TRANSIT, OTHER }
    public enum ActivityStatus { PLANNED, DONE, SKIPPED }

    public record TripInput(@NotBlank @Size(max=180) String title, @NotNull LocalDate startDate, LocalDate endDate,
            @Min(1) @Max(100) int partySize, PartyType partyType, @Size(max=99) List<@NotBlank @Size(max=100) String> companions,
            @Size(max=90) List<@NotNull @Positive Long> regionIds, @Size(max=50) List<@NotNull @Positive Long> interestIds,
            Style travelStyle, Transport transportMode,
            @PositiveOrZero @Digits(integer=15, fraction=4) BigDecimal budgetAmount, @Pattern(regexp="[A-Z]{3}") String currencyCode,
            @Size(max=4000) String notes, UUID sourceTemplateId, UUID clientRequestId, @PositiveOrZero Long version,
            @Size(max=24) List<@NotNull @Valid PlaceRef> places) {}

    public record PlaceRef(UUID placeId, @Pattern(regexp="[a-f0-9]{16,512}") String externalId) {}
    public record AddPlace(@NotNull @Valid PlaceRef place, UUID dayId) {}
    public record Destinations(@NotEmpty @Size(max=90) List<@NotNull @Positive Long> regionIds) {}
    public record StatusChange(@NotNull Status status) {}
    public record ArchiveChange(@NotNull Boolean archived) {}
    public record DayChange(@NotNull @Positive Long regionId, @Size(max=180) String title) {}
    public record ActivityInput(@NotBlank @Size(max=180) String title, UUID placeId, UUID externalPlaceId,
            LocalTime startsAt, LocalTime endsAt, @Min(1) @Max(1440) Integer durationMinutes,
            @Min(0) @Max(32767) Integer travelMinutes, Transport transportMode,
            @PositiveOrZero @Digits(integer=15, fraction=4) BigDecimal estimatedCost, @Pattern(regexp="[A-Z]{3}") String currencyCode,
            @Size(max=4000) String notes, ActivityStatus status) {}
    public record ActivityOrder(@NotNull @Size(max=100) List<@NotNull UUID> activityIds) {}
    public record ActivityMove(@NotNull UUID dayId) {}
    public record CompanionInput(@NotBlank @Size(max=100) String name) {}
}
