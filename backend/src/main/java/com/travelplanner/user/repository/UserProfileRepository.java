package com.travelplanner.user.repository;

import com.travelplanner.user.entity.UserProfile;
import org.springframework.data.repository.Repository;

import java.util.Optional;
import java.util.UUID;

public interface UserProfileRepository extends Repository<UserProfile, UUID> {

    Optional<UserProfile> findById(UUID accountId);

    UserProfile save(UserProfile profile);

    void flush();
}
