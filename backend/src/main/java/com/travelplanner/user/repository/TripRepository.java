package com.travelplanner.user.repository;

import com.travelplanner.user.entity.Trip;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

public interface TripRepository extends Repository<Trip, UUID> {
    @Query(value = """
            SELECT id FROM tripmind.trips WHERE id = :id AND owner_id = :owner AND deleted_at IS NULL FOR UPDATE
            """, nativeQuery = true)
    Optional<UUID> lockOwned(@Param("id") UUID id, @Param("owner") UUID owner);
}
