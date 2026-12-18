package com.travelplanner.user.dto.response;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class PlannerResponses {
    private PlannerResponses() {}

    public record Candidate(int id, String name, String address, String source, String category,
                            double latitude, double longitude, String attribution, UUID placeId, String externalId) {}
    public record Batch(UUID id, Instant expiresAt, List<Candidate> candidates, List<String> notices) {}
    public record Stop(Candidate place, LocalTime startsAt, LocalTime endsAt, int visitMinutes,
                       Integer travelMinutes, Double distanceMeters) {}
    public record Day(LocalDate date, List<Stop> stops) {}
    public record Proposal(UUID id, Instant expiresAt, List<Day> days, BigDecimal budgetAmount, List<String> notices) {}
}
