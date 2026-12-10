package com.travelplanner.user.repository;

import com.travelplanner.user.entity.Account;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

public interface AccountRepository extends Repository<Account, UUID> {

    Optional<Account> findById(UUID id);

    Optional<Account> findByEmail(String normalizedEmail);

    // Keep the INSERT column list aligned with the runtime role's grants.
    @Modifying
    @Transactional
    @Query(value = """
            INSERT INTO tripmind.accounts (email, password_hash)
            VALUES (:email, :passwordHash)
            ON CONFLICT (email) DO NOTHING
            """, nativeQuery = true)
    int insertUser(@Param("email") String normalizedEmail, @Param("passwordHash") String passwordHash);
}
