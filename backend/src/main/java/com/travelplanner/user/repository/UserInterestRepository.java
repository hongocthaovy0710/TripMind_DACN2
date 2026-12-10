package com.travelplanner.user.repository;

import com.travelplanner.user.entity.UserInterest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface UserInterestRepository extends JpaRepository<UserInterest, UserInterest.Key> {

    List<UserInterest> findAllByIdAccountId(UUID accountId);
}
