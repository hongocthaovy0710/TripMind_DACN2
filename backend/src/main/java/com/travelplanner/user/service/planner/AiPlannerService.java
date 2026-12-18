package com.travelplanner.user.service.planner;

import com.travelplanner.user.dto.request.PlannerRequests.Generate;
import com.travelplanner.user.dto.request.PlannerRequests.Preferences;
import com.travelplanner.user.dto.request.TripRequests.Transport;
import com.travelplanner.user.dto.request.TripRequests.TripInput;
import com.travelplanner.user.dto.response.PlannerResponses.Batch;
import com.travelplanner.user.dto.response.PlannerResponses.Proposal;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.TripService;
import com.travelplanner.user.service.TripService.PlannedStop;
import com.travelplanner.user.service.place.RouteMatrixProvider;
import com.travelplanner.user.service.place.RouteMatrixProvider.Cell;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.Semaphore;

@Service
public class AiPlannerService {
    private static final Duration TTL = Duration.ofMinutes(30);
    private final PlannerCandidateCollector collector;
    private final RouteMatrixProvider matrix;
    private final AiProvider provider;
    private final ItineraryValidator validator;
    private final TripService trips;
    private final Semaphore generationSlots = new Semaphore(2);
    private final Drafts<PlannerCandidateCollector.Prepared> batches = new Drafts<>();
    private final Drafts<Ready> proposals = new Drafts<>();
    private record Ready(Preferences prefs, List<List<PlannedStop>> days) {}

    public AiPlannerService(PlannerCandidateCollector collector, RouteMatrixProvider matrix, AiProvider provider,
                            ItineraryValidator validator, TripService trips) {
        this.collector = collector;
        this.matrix = matrix;
        this.provider = provider;
        this.validator = validator;
        this.trips = trips;
    }

    public Batch collect(UUID owner, Preferences prefs) {
        dayCount(prefs);
        var prepared = collector.collect(prefs);
        var id = UUID.randomUUID();
        var expires = Instant.now().plus(TTL);
        batches.put(id, owner, expires, prepared);
        return new Batch(id, expires, prepared.candidates().stream().map(PlannerCandidateCollector.Entry::view).toList(),
                prepared.notices());
    }

    public Proposal generate(UUID owner, Generate request) {
        var batch = batches.get(request.batchId(), owner);
        var prefs = batch.preferences();
        int days = dayCount(prefs);
        var requested = new HashSet<>(request.candidateIds());
        var chosen = batch.candidates().stream().filter(entry -> requested.contains(entry.view().id())).toList();
        if (requested.size() != request.candidateIds().size() || chosen.size() != requested.size())
            throw ApiException.validation("Danh sách điểm ghé không hợp lệ. Hãy chọn từ kết quả của chuyến đi này.");
        if (chosen.size() < days)
            throw ApiException.validation("Hãy chọn ít nhất một điểm ghé cho mỗi ngày.");
        if (chosen.size() > PlannerCandidateCollector.maximumSelectedStops(days, prefs.travelStyle()))
            throw ApiException.validation("Số điểm đã chọn vượt nhịp độ phù hợp. Hãy bỏ bớt điểm hoặc chọn lịch trình nhiều hoạt động hơn.");
        provider.checkAvailable();
        if (!generationSlots.tryAcquire())
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "AI_BUSY", "Đang có nhiều yêu cầu tạo lịch trình. Hãy thử lại sau.");
        try {
            var places = chosen.stream().map(entry -> new AiProvider.Place(entry.view().id(), entry.view().name(),
                    entry.view().category(), entry.visitMinutes(), entry.view().latitude(), entry.view().longitude())).toList();
            var layout = provider.plan(new AiProvider.Input(days, prefs.travelStyle(), prefs.transportMode(),
                    prefs.partySize(), prefs.budgetAmount(), batch.interests(), places));
            List<Cell> routes = routeEdges(chosen, layout, days, prefs.travelStyle(), prefs.transportMode());
            var validated = validator.validate(prefs, days, chosen, routes, layout);
            var index = new HashMap<Integer, PlannerCandidateCollector.Entry>();
            chosen.forEach(entry -> index.put(entry.view().id(), entry));
            var saved = validated.stream().map(day -> day.stops().stream().map(stop -> {
                var entry = index.get(stop.place().id());
                return new PlannedStop(stop.place().id(), entry.placeId(), entry.external(), entry.coordinate(), stop.place().name(),
                        stop.startsAt(), stop.endsAt(), stop.visitMinutes(), stop.travelMinutes(), false);
            }).toList()).toList();
            var id = UUID.randomUUID();
            var expires = Instant.now().plus(TTL);
            proposals.put(id, owner, expires, new Ready(prefs, saved));
            return new Proposal(id, expires, validated, prefs.budgetAmount(), batch.notices());
        } finally {
            generationSlots.release();
        }
    }

    public Details save(UUID owner, UUID proposalId, List<Integer> visitedIds) {
        var proposal = proposals.get(proposalId, owner);
        var visited = Set.copyOf(visitedIds);
        var candidates = proposal.days().stream().flatMap(List::stream).map(PlannedStop::candidateId).toList();
        if (!candidates.containsAll(visited))
            throw ApiException.validation("Chỉ có thể đánh dấu điểm ghé thuộc lịch trình này.");
        var plan = proposal.days().stream().map(day -> day.stream()
                .map(stop -> stop.withVisited(visited.contains(stop.candidateId()))).toList()).toList();
        var prefs = proposal.prefs();
        var input = new TripInput(prefs.title(), prefs.startDate(), prefs.endDate(), prefs.partySize(), null, List.of(),
                List.of(prefs.regionId()), prefs.interestIds(), prefs.travelStyle(), Transport.valueOf(prefs.transportMode().name()),
                prefs.budgetAmount(), "VND", null, null, proposalId, null, List.of());
        return trips.createFromPlanner(owner, input, plan);
    }

    private static int dayCount(Preferences prefs) {
        long days = ChronoUnit.DAYS.between(prefs.startDate(), prefs.endDate()) + 1;
        if (prefs.startDate().getYear() < 1900 || prefs.endDate().getYear() > 9999 || days < 1 || days > 7)
            throw ApiException.validation("Hãy chọn khoảng ngày hợp lệ từ 1 đến 7 ngày.");
        return (int) days;
    }

    private List<Cell> routeEdges(List<PlannerCandidateCollector.Entry> selected, AiProvider.Layout layout,
                                  int days, com.travelplanner.user.dto.request.TripRequests.Style style,
                                  com.travelplanner.user.service.place.RoutingProvider.Mode mode) {
        if (layout == null || layout.days() == null || layout.days().size() != days) throw invalidLayout();
        int stopsPerDay = switch (style) { case RELAXED -> 3; case BALANCED -> 5; case PACKED -> 7; };
        var selectedIndex = new HashMap<Integer, Integer>();
        for (int i = 0; i < selected.size(); i++) selectedIndex.put(selected.get(i).view().id(), i);
        var used = new HashSet<Integer>();
        var dayIndices = new ArrayList<List<Integer>>();
        for (int day = 0; day < days; day++) {
            var proposed = layout.days().get(day);
            if (proposed == null || proposed.day() != day + 1 || proposed.candidateIds() == null
                    || proposed.candidateIds().isEmpty() || proposed.candidateIds().size() > stopsPerDay)
                throw invalidLayout();
            var indices = new ArrayList<Integer>();
            for (Integer candidateId : proposed.candidateIds()) {
                Integer index = candidateId == null ? null : selectedIndex.get(candidateId);
                if (index == null || !used.add(candidateId)) throw invalidLayout();
                indices.add(index);
            }
            dayIndices.add(List.copyOf(indices));
        }
        if (used.size() != selected.size()) throw invalidLayout();

        var routes = new ArrayList<Cell>();
        for (var indices : dayIndices) {
            if (indices.size() < 2) continue;
            var sources = indices.subList(0, indices.size() - 1).stream()
                    .map(index -> selected.get(index).coordinate()).toList();
            var targets = indices.subList(1, indices.size()).stream()
                    .map(index -> selected.get(index).coordinate()).toList();
            var dayMatrix = matrix.matrix(sources, targets, mode);
            for (int stop = 0; stop < indices.size() - 1; stop++) {
                final int diagonal = stop;
                Cell edge = dayMatrix.stream().filter(cell -> cell.sourceIndex() == diagonal
                        && cell.targetIndex() == diagonal).findFirst().orElse(null);
                if (edge == null) throw invalidLayout();
                routes.add(new Cell(indices.get(stop), indices.get(stop + 1), edge.status(),
                        edge.distanceMeters(), edge.durationSeconds()));
            }
        }
        return List.copyOf(routes);
    }

    private static ApiException invalidLayout() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "AI_ITINERARY_INVALID",
                "AI chưa sắp xếp được các điểm trong thời gian phù hợp. Hãy giảm số điểm đã chọn hoặc điều chỉnh nhịp độ.");
    }

    private static final class Drafts<T> {
        private record Owned<T>(UUID owner, Instant expires, T value) {}
        private final LinkedHashMap<UUID, Owned<T>> entries = new LinkedHashMap<>();

        synchronized void put(UUID id, UUID owner, Instant expires, T value) {
            entries.values().removeIf(entry -> !entry.expires().isAfter(Instant.now()));
            entries.put(id, new Owned<>(owner, expires, value));
            if (entries.size() > 128) {
                var oldest = entries.keySet().iterator();
                if (oldest.hasNext()) entries.remove(oldest.next());
            }
        }

        synchronized T get(UUID id, UUID owner) {
            var item = entries.get(id);
            if (item == null || !item.owner().equals(owner) || !item.expires().isAfter(Instant.now()))
                throw new ApiException(HttpStatus.NOT_FOUND, "AI_DRAFT_UNAVAILABLE",
                        "Bản chuẩn bị đã hết hạn hoặc không còn khả dụng. Hãy tìm lại các điểm ghé.");
            return item.value();
        }
    }
}
