package com.travelplanner.user.repository;

import com.travelplanner.user.entity.TravelInterest;
import org.springframework.data.repository.Repository;

import java.util.List;
import java.util.Optional;

public interface TravelInterestRepository extends Repository<TravelInterest, Long> {

    Optional<TravelInterest> findById(Long id);

    List<TravelInterest> findAllByActiveTrueOrderByCodeAsc();
}
