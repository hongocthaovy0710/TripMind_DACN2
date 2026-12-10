package com.travelplanner.user.repository;

import com.travelplanner.user.entity.AuthSession;
import com.travelplanner.user.entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AuthSessionRepository extends JpaRepository<AuthSession, UUID> {

    Optional<AuthSession> findByRefreshTokenHashAndRevokedAtIsNullAndExpiresAtAfter(byte[] digest, Instant now);

    boolean existsByIdAndAccount_IdAndAccount_RoleAndAccount_StatusAndRevokedAtIsNullAndExpiresAtAfter(
            UUID id, UUID accountId, Account.Role role, Account.Status status, Instant now);

    List<AuthSession> findAllByAccount_IdAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(UUID accountId, Instant now);
}
