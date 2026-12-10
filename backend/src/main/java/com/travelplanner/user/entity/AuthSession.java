package com.travelplanner.user.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SourceType;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(schema = "tripmind", name = "auth_sessions")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AuthSession {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false, updatable = false)
    private Account account;

    @Getter(AccessLevel.NONE)
    @Column(name = "refresh_token_hash", nullable = false, columnDefinition = "bytea")
    private byte[] refreshTokenHash;

    @CreationTimestamp(source = SourceType.DB)
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    public AuthSession(Account account, byte[] refreshTokenHash, Instant expiresAt) {
        this(UUID.randomUUID(), account, refreshTokenHash, expiresAt);
    }

    public AuthSession(UUID id, Account account, byte[] refreshTokenHash, Instant expiresAt) {
        this.id = Objects.requireNonNull(id);
        this.account = Objects.requireNonNull(account);
        this.refreshTokenHash = refreshTokenHash.clone();
        this.expiresAt = Objects.requireNonNull(expiresAt);
    }

    public boolean accepts(byte[] hash) {
        return java.security.MessageDigest.isEqual(refreshTokenHash, hash);
    }

    public void rotate(byte[] hash) {
        refreshTokenHash = hash.clone();
    }

    public void revoke(Instant time) {
        revokedAt = time;
    }
}
