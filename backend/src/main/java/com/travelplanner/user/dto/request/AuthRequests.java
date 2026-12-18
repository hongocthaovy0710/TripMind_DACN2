package com.travelplanner.user.dto.request;

import com.fasterxml.jackson.annotation.JsonSetter;
import jakarta.validation.constraints.*;
import java.util.List;

public final class AuthRequests {
    private AuthRequests() {}

    public record Register(@NotBlank @Email @Size(max = 254) String email,
                           @NotBlank @Size(min = 8, max = 72) String password,
                           @NotBlank @Size(max = 100) String displayName) {
        public Register { if (email != null) email = email.strip(); }
        @Override public String toString() { return "Register[redacted]"; }
    }

    public record Login(@NotBlank @Email @Size(max = 254) String email,
                        @NotBlank @Size(max = 72) String password) {
        public Login { if (email != null) email = email.strip(); }
        @Override public String toString() { return "Login[redacted]"; }
    }

    public record Refresh(@Size(max = 200) String refreshToken) {
        @Override public String toString() { return "Refresh[redacted]"; }
    }

    public record Forgot(@NotBlank @Email @Size(max = 254) String email) {
        public Forgot { if (email != null) email = email.strip(); }
    }

    public record Reset(@NotBlank @Size(max = 100) String token,
                        @NotBlank @Size(min = 8, max = 72) String newPassword) {
        @Override public String toString() { return "Reset[redacted]"; }
    }

    public record ChangePassword(@NotBlank @Size(max = 72) String currentPassword,
                                 @NotBlank @Size(min = 8, max = 72) String newPassword) {
        @Override public String toString() { return "ChangePassword[redacted]"; }
    }

    public record Interests(@NotNull @Size(max = 12) List<@NotBlank @Pattern(regexp = "[1-9][0-9]{0,18}") String> interestIds) {}

    public record NotificationPreferencePatch(Boolean itineraryUpdatesEnabled, Boolean travelRemindersEnabled,
                                              Boolean weatherAlertsEnabled, Boolean reviewInvitesEnabled) {}

    public static final class UpdateProfile {
        private String displayName;
        private String avatarUrl;
        private String bio;
        private String phoneNumber;
        private String residence;
        private String preferredLanguage;
        private boolean hasDisplayName;
        private boolean hasAvatarUrl;
        private boolean hasBio;
        private boolean hasPhoneNumber;
        private boolean hasResidence;
        private boolean hasPreferredLanguage;

        @JsonSetter public void setDisplayName(String value) { displayName = value; hasDisplayName = true; }
        @JsonSetter public void setAvatarUrl(String value) { avatarUrl = value; hasAvatarUrl = true; }
        @JsonSetter public void setBio(String value) { bio = value; hasBio = true; }
        @JsonSetter public void setPhoneNumber(String value) { phoneNumber = value; hasPhoneNumber = true; }
        @JsonSetter public void setResidence(String value) { residence = value; hasResidence = true; }
        @JsonSetter public void setPreferredLanguage(String value) { preferredLanguage = value; hasPreferredLanguage = true; }

        public String displayName() { return displayName; }
        public String avatarUrl() { return avatarUrl; }
        public String bio() { return bio; }
        public boolean hasDisplayName() { return hasDisplayName; }
        public boolean hasAvatarUrl() { return hasAvatarUrl; }
        public boolean hasBio() { return hasBio; }
        public String phoneNumber() { return phoneNumber; }
        public String residence() { return residence; }
        public String preferredLanguage() { return preferredLanguage; }
        public boolean hasPhoneNumber() { return hasPhoneNumber; }
        public boolean hasResidence() { return hasResidence; }
        public boolean hasPreferredLanguage() { return hasPreferredLanguage; }
    }
}
