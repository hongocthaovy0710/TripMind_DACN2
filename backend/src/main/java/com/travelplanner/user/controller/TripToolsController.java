package com.travelplanner.user.controller;

import com.travelplanner.user.service.TripToolsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/trips/{trip}")
public class TripToolsController {
    public record ExpenseInput(@NotNull @Positive Long categoryId, @NotBlank @Size(max=180) String description,
                               @NotNull @Positive @Digits(integer=15, fraction=4) BigDecimal amount,
                               @NotNull LocalDate spentOn, @Size(max=500) String notes) {}
    public record PackingInput(@NotNull UUID id, @NotNull @Positive Long categoryId, @NotBlank @Size(max=140) String name,
                               @NotNull @Min(1) @Max(32767) Integer quantity) {}
    public record PackedChange(@NotNull Boolean packed) {}

    private final TripToolsService tools;

    public TripToolsController(TripToolsService tools) { this.tools = tools; }

    @GetMapping("/expenses")
    public TripToolsService.Spending spending(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip) {
        return tools.spending(owner(jwt), trip);
    }

    @PutMapping("/expenses/{item}")
    public TripToolsService.Spending addExpense(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip, @PathVariable UUID item,
                                                @Valid @RequestBody ExpenseInput body) {
        return expense(jwt,trip,item,body,true);
    }

    @PatchMapping("/expenses/{item}")
    public TripToolsService.Spending editExpense(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip, @PathVariable UUID item,
                                                 @Valid @RequestBody ExpenseInput body) {
        return expense(jwt,trip,item,body,false);
    }

    @DeleteMapping("/expenses/{item}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeExpense(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip, @PathVariable UUID item) {
        tools.removeExpense(owner(jwt),trip,item);
    }

    @GetMapping("/packing")
    public TripToolsService.Packing packing(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip) {
        return tools.packing(owner(jwt),trip);
    }

    @PostMapping("/packing")
    public TripToolsService.Packing addPacking(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip,
                                              @Valid @RequestBody PackingInput body) {
        return tools.addPacking(owner(jwt),trip,body.id(),body.categoryId(),body.name(),body.quantity());
    }

    @PatchMapping("/packing/{item}")
    public TripToolsService.Packing setPacked(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip, @PathVariable UUID item,
                                             @Valid @RequestBody PackedChange body) {
        return tools.setPacked(owner(jwt),trip,item,body.packed());
    }

    @DeleteMapping("/packing/{item}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removePacking(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID trip, @PathVariable UUID item) {
        tools.removePacking(owner(jwt),trip,item);
    }

    private TripToolsService.Spending expense(Jwt jwt, UUID trip, UUID item, ExpenseInput body, boolean create) {
        return tools.saveExpense(owner(jwt),trip,item,create,body.categoryId(),body.description(),body.amount(),body.spentOn(),body.notes());
    }

    private static UUID owner(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
}
