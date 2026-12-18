package com.travelplanner.user.controller;

import com.travelplanner.user.service.FavoriteService;
import com.travelplanner.user.service.FavoriteService.Change;
import com.travelplanner.user.service.FavoriteService.Favorite;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me/favorites")
public class FavoriteController {
    public record Input(@NotNull Boolean favorite) {}
    private final FavoriteService favorites;

    public FavoriteController(FavoriteService favorites) { this.favorites = favorites; }

    @GetMapping
    public ResponseEntity<List<Favorite>> list(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(favorites.list(UUID.fromString(jwt.getSubject())));
    }

    @PutMapping("/{provider}/{id}")
    public Change set(@AuthenticationPrincipal Jwt jwt, @PathVariable String provider, @PathVariable String id,
                      @Valid @RequestBody Input input) {
        return favorites.set(UUID.fromString(jwt.getSubject()), provider, id, input.favorite());
    }
}
