package com.travelplanner.user.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.travelplanner.user.entity.Account;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AuthResponses {
    private AuthResponses() {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Tokens(String accessToken, String refreshToken, String tokenType, long accessExpiresIn) {
        @Override public String toString() { return "Tokens[redacted]"; }
    }

    public record Profile(UUID id, String email, String displayName, String avatarUrl, String bio,
                          Account.Role role, Account.Status status, List<String> interestIds,
                          boolean emailVerified, boolean emailVerificationRequired) {
        public Profile(UUID id,String email,String displayName,String avatarUrl,String bio,Account.Role role,
                       Account.Status status,List<String> interestIds) {
            this(id,email,displayName,avatarUrl,bio,role,status,interestIds,false,false);
        }
    }

    public record NotificationPreferences(boolean itineraryUpdatesEnabled, boolean travelRemindersEnabled,
                                          boolean weatherAlertsEnabled, boolean reviewInvitesEnabled) {}

    public record Session(UUID id, Instant createdAt, Instant expiresAt, boolean current) {}
}
