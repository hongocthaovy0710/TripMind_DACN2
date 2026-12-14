package com.travelplanner.user.service;

import com.travelplanner.user.dto.request.AuthRequests.*;
import com.travelplanner.user.dto.response.AuthResponses.*;
import com.travelplanner.user.entity.*;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.repository.*;
import com.travelplanner.user.security.TokenService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {
    private final AccountRepository accounts;
    private final UserProfileRepository profiles;
    private final AuthSessionRepository sessions;
    private final PasswordResetTokenRepository resets;
    private final TravelInterestRepository interests;
    private final UserInterestRepository selections;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final AuthenticationManager authentication;
    private final TokenService tokens;
    private final ApplicationEventPublisher events;
    private final long resetSeconds;
    private final EmailOutboxService emailOutbox;
    private final boolean emailNotificationsEnabled;

    public AuthService(AccountRepository accounts, UserProfileRepository profiles, AuthSessionRepository sessions,
                       PasswordResetTokenRepository resets, TravelInterestRepository interests,
                       UserInterestRepository selections, JdbcTemplate jdbc, PasswordEncoder passwords,
                       AuthenticationManager authentication, TokenService tokens,
                       ApplicationEventPublisher events,
                       @Value("${tripmind.auth.reset-seconds}") long resetSeconds,
                       EmailOutboxService emailOutbox,
                       @Value("${tripmind.mail.notifications-enabled:false}") boolean emailNotificationsEnabled) {
        if (resetSeconds <= 0 || resetSeconds > 3600) throw new IllegalArgumentException("Invalid reset token duration");
        this.accounts = accounts;
        this.profiles = profiles;
        this.sessions = sessions;
        this.resets = resets;
        this.interests = interests;
        this.selections = selections;
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.authentication = authentication;
        this.tokens = tokens;
        this.events = events;
        this.resetSeconds = resetSeconds;
        this.emailOutbox = emailOutbox;
        this.emailNotificationsEnabled = emailNotificationsEnabled;
    }

    public static String email(String value) {
        return value.strip().toLowerCase(Locale.ROOT);
    }

    @Transactional
    public Profile register(Register request) {
        validatePassword(request.password());
        String email = email(request.email());
        String displayName = displayName(request.displayName());
        if (accounts.insertUser(email, passwords.encode(request.password()), emailNotificationsEnabled) == 0) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_IN_USE", "Email này đã được sử dụng.");
        }
        Account account = accounts.findByEmail(email).orElseThrow();
        Profile result = profile(profiles.save(new UserProfile(account, displayName, null, null)), account);
        if (emailNotificationsEnabled) emailOutbox.enqueue(account.getId(), null, "EMAIL_VERIFICATION", "verify:" + UUID.randomUUID());
        return result;
    }

    @Transactional
    public Tokens login(Login request) {
        tokens.requireConfigured();
        if (utf8Bytes(request.password()) > 72) throw ApiException.invalidCredentials();
        String email = email(request.email());
        jdbc.queryForList("SELECT id FROM tripmind.accounts WHERE email = ? FOR UPDATE", UUID.class, email);
        try {
            authentication.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, request.password()));
        } catch (AuthenticationException error) {
            throw ApiException.invalidCredentials();
        }
        Account account = accounts.findByEmail(email).filter(AuthService::eligible).orElseThrow(ApiException::invalidCredentials);
        if (emailNotificationsEnabled && !emailVerifiedForNewAccount(account.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "EMAIL_NOT_VERIFIED", "Hãy xác minh email trước khi đăng nhập.");
        }
        Instant now = Instant.now();
        UUID sessionId = UUID.randomUUID();
        String refresh = tokens.refreshToken(sessionId);
        Instant expiry = now.plus(tokens.refreshDuration());
        sessions.save(new AuthSession(sessionId, account, tokens.digest(refresh), expiry));
        return pair(account.getId(), sessionId, refresh, now, expiry);
    }

    @Transactional
    public Tokens refresh(String presentedToken) {
        tokens.requireConfigured();
        UUID sessionId = tokens.verifiedRefreshSession(presentedToken);
        if (sessionId == null) return null;
        UUID owner = sessionOwner(sessionId);
        if (owner == null) return null;

        lockAccount(owner);
        AuthSession session = sessions.findById(sessionId).orElse(null);
        Account account = accounts.findById(owner).orElse(null);
        Instant now = Instant.now();
        if (!eligible(account) || session == null || session.getRevokedAt() != null || !session.getExpiresAt().isAfter(now)) return null;
        if (!session.accepts(tokens.digest(presentedToken))) {
            session.revoke(now);
            return null;
        }
        String replacement = tokens.refreshToken(sessionId);
        session.rotate(tokens.digest(replacement));
        return pair(owner, sessionId, replacement, now, session.getExpiresAt());
    }

    @Transactional
    public void logout(String refreshToken, UUID accountId, UUID accessSessionId) {
        UUID refreshSession = tokens.verifiedRefreshSession(refreshToken);
        if (accountId != null) {
            if (refreshToken != null && !accessSessionId.equals(refreshSession)) throw ApiException.invalidSession();
            revokeSession(accountId, accessSessionId);
        } else if (refreshSession != null) {
            UUID owner = sessionOwner(refreshSession);
            if (owner != null) revokeSession(owner, refreshSession);
        }
    }

    @Transactional(readOnly = true)
    public Profile getProfile(UUID accountId) {
        Account account = activeAccount(accountId);
        return profile(requiredProfile(accountId), account);
    }

    @Transactional
    public void verifyEmail(String token) { emailOutbox.verifyEmail(token); }

    @Transactional
    public void resendVerification(String email) {
        if (emailNotificationsEnabled) emailOutbox.enqueueVerificationForEmail(email(email));
    }

    @Transactional(readOnly = true)
    public NotificationPreferences notificationPreferences(UUID accountId) { return emailOutbox.preferences(accountId); }

    @Transactional
    public NotificationPreferences updateNotificationPreferences(UUID accountId, NotificationPreferences value) {
        return emailOutbox.updatePreferences(accountId, value);
    }

    @Transactional
    public Profile updateProfile(UUID accountId, UpdateProfile patch) {
        lockAccount(accountId);
        Account account = activeAccount(accountId);
        UserProfile profile = requiredProfile(accountId);
        String name = patch.hasDisplayName() ? displayName(patch.displayName()) : profile.getDisplayName();
        String bio = patch.hasBio() ? patch.bio() : profile.getBio();
        String avatar = patch.hasAvatarUrl() ? patch.avatarUrl() : profile.getAvatarUrl();
        if (bio != null && bio.length() > 500) throw ApiException.validation("Giới thiệu tối đa 500 ký tự.");
        if (avatar != null && !validAvatar(avatar)) throw ApiException.validation("Ảnh đại diện phải dùng URL HTTPS hợp lệ.");
        profile.updateDetails(name, avatar, bio);
        return profile(profile, account);
    }

    @Transactional
    public Profile replaceInterests(UUID accountId, List<String> interestIds) {
        lockAccount(accountId);
        Account account = activeAccount(accountId);
        UserProfile profile = requiredProfile(accountId);
        List<TravelInterest> requested;
        try {
            requested = interestIds.stream().map(Long::parseLong).distinct()
                    .map(id -> interests.findById(id).filter(TravelInterest::isActive)
                            .orElseThrow(() -> ApiException.validation("Sở thích đã chọn không hợp lệ.")))
                    .toList();
        } catch (NumberFormatException error) {
            throw ApiException.validation("Mã sở thích không hợp lệ.");
        }
        var existing = selections.findAllByIdAccountId(accountId);
        var requestedIds = requested.stream().map(TravelInterest::getId).collect(java.util.stream.Collectors.toSet());
        var existingIds = existing.stream().map(selection -> selection.getId().getInterestId()).collect(java.util.stream.Collectors.toSet());
        selections.deleteAll(existing.stream().filter(selection -> !requestedIds.contains(selection.getId().getInterestId())).toList());
        for (TravelInterest interest : requested) {
            if (!existingIds.contains(interest.getId())) selections.save(new UserInterest(profile, interest));
        }
        selections.flush();
        return profile(profile, account);
    }

    @Transactional(readOnly = true)
    public List<Session> listSessions(UUID accountId, UUID currentId) {
        return sessions.findAllByAccount_IdAndRevokedAtIsNullAndExpiresAtAfterOrderByCreatedAtDesc(accountId, Instant.now())
                .stream().map(session -> new Session(session.getId(), session.getCreatedAt(), session.getExpiresAt(),
                        session.getId().equals(currentId))).toList();
    }

    @Transactional
    public void deleteSession(UUID accountId, UUID sessionId) {
        if (!revokeSession(accountId, sessionId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "SESSION_NOT_FOUND", "Không tìm thấy phiên đăng nhập.");
        }
    }

    @Transactional
    public void changePassword(UUID accountId, ChangePassword request) {
        validatePassword(request.newPassword());
        lockAccount(accountId);
        Account account = activeAccount(accountId);
        if (utf8Bytes(request.currentPassword()) > 72 || !passwords.matches(request.currentPassword(), account.getPasswordHash())) {
            throw ApiException.invalidCredentials();
        }
        replacePassword(accountId, request.newPassword());
        notifyPasswordChanged(account);
    }

    @Transactional
    public String issueResetToken(String normalizedEmail) {
        var accountsForEmail = jdbc.queryForList("SELECT id FROM tripmind.accounts WHERE email = ? FOR UPDATE", UUID.class, normalizedEmail);
        if (accountsForEmail.isEmpty()) return null;
        UUID id = accountsForEmail.get(0);
        Account account = accounts.findById(id).orElse(null);
        if (!eligible(account)) return null;
        invalidateResetTokens(id);
        String token = tokens.randomToken();
        resets.save(new PasswordResetToken(account, tokens.digest(token), Instant.now().plusSeconds(resetSeconds)));
        return token;
    }

    @Transactional
    public void resetPassword(Reset request) {
        validatePassword(request.newPassword());
        if (!request.token().matches("[A-Za-z0-9_-]{43}")) throw invalidReset();
        byte[] digest = tokens.digest(request.token());
        var owners = jdbc.queryForList("SELECT account_id FROM tripmind.password_reset_tokens WHERE token_hash = ?",
                UUID.class, digest);
        if (owners.isEmpty()) throw invalidReset();
        UUID id = owners.get(0);
        lockAccount(id);
        if (!eligible(accounts.findById(id).orElse(null))) throw invalidReset();
        int consumed = jdbc.update("""
                UPDATE tripmind.password_reset_tokens SET used_at = clock_timestamp()
                WHERE token_hash = ? AND used_at IS NULL AND expires_at > clock_timestamp()
                """, digest);
        if (consumed != 1) throw invalidReset();
        replacePassword(id, request.newPassword());
        notifyPasswordChanged(accounts.findById(id).orElseThrow());
    }

    private void notifyPasswordChanged(Account account) {
        String name = profiles.findById(account.getId()).map(UserProfile::getDisplayName).orElse("bạn");
        if (emailNotificationsEnabled) emailOutbox.enqueue(account.getId(), null, "PASSWORD_CHANGED", "password-changed:" + UUID.randomUUID());
        else events.publishEvent(new PasswordChangedEvent(account.getEmail(), name));
    }

    private Tokens pair(UUID owner, UUID session, String refresh, Instant now, Instant expiry) {
        return new Tokens(tokens.accessToken(owner, session, now, expiry), refresh, "Bearer", tokens.expiresIn(now, expiry));
    }

    private Account activeAccount(UUID accountId) {
        return accounts.findById(accountId).filter(AuthService::eligible).orElseThrow(ApiException::invalidSession);
    }

    private UserProfile requiredProfile(UUID id) {
        return profiles.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                "PROFILE_NOT_FOUND", "Không tìm thấy hồ sơ."));
    }

    private Profile profile(UserProfile profile, Account account) {
        List<String> interestIds = selections.findAllByIdAccountId(account.getId()).stream()
                .map(selection -> selection.getId().getInterestId()).sorted().map(String::valueOf).toList();
        boolean required = emailNotificationsEnabled && emailVerificationRequired(account.getId());
        boolean verified = emailNotificationsEnabled && emailVerified(account.getId());
        return new Profile(account.getId(), account.getEmail(), profile.getDisplayName(), profile.getAvatarUrl(),
                profile.getBio(), account.getRole(), account.getStatus(), interestIds, verified, required);
    }

    private boolean emailVerifiedForNewAccount(UUID id) {
        return jdbc.queryForObject("SELECT NOT email_verification_required OR email_verified_at IS NOT NULL FROM tripmind.accounts WHERE id=?", Boolean.class, id);
    }
    private boolean emailVerificationRequired(UUID id) {
        return jdbc.queryForObject("SELECT email_verification_required FROM tripmind.accounts WHERE id=?", Boolean.class, id);
    }
    private boolean emailVerified(UUID id) {
        return jdbc.queryForObject("SELECT email_verified_at IS NOT NULL FROM tripmind.accounts WHERE id=?", Boolean.class, id);
    }

    private UUID sessionOwner(UUID sessionId) {
        var owners = jdbc.queryForList("SELECT account_id FROM tripmind.auth_sessions WHERE id = ?", UUID.class, sessionId);
        return owners.isEmpty() ? null : owners.get(0);
    }

    private void lockAccount(UUID id) {
        jdbc.queryForList("SELECT id FROM tripmind.accounts WHERE id = ? FOR UPDATE", UUID.class, id);
    }

    private boolean revokeSession(UUID owner, UUID session) {
        lockAccount(owner);
        return jdbc.update("""
                UPDATE tripmind.auth_sessions SET revoked_at = clock_timestamp()
                WHERE id = ? AND account_id = ? AND revoked_at IS NULL
                """, session, owner) != 0;
    }

    private void invalidateResetTokens(UUID id) {
        jdbc.update("UPDATE tripmind.password_reset_tokens SET used_at = clock_timestamp() WHERE account_id = ? AND used_at IS NULL", id);
    }

    private void replacePassword(UUID id, String newPassword) {
        jdbc.update("UPDATE tripmind.accounts SET password_hash = ?, updated_at = clock_timestamp() WHERE id = ?",
                passwords.encode(newPassword), id);
        jdbc.update("UPDATE tripmind.auth_sessions SET revoked_at = clock_timestamp() WHERE account_id = ? AND revoked_at IS NULL", id);
        invalidateResetTokens(id);
    }

    private static String displayName(String name) {
        if (name == null || name.isBlank() || name.strip().length() > 100 || name.codePoints().anyMatch(Character::isISOControl)) {
            throw ApiException.validation("Họ và tên phải có từ 1 đến 100 ký tự.");
        }
        return name.strip();
    }

    private static boolean validAvatar(String value) {
        try {
            URI uri = URI.create(value);
            return value.length() <= 2048 && "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null && uri.getUserInfo() == null;
        } catch (IllegalArgumentException error) { return false; }
    }

    private static boolean eligible(Account account) {
        return account != null && account.getRole() == Account.Role.USER && account.getStatus() == Account.Status.ACTIVE;
    }

    private static void validatePassword(String value) {
        if (value.codePointCount(0, value.length()) < 8 || utf8Bytes(value) > 72) {
            throw ApiException.validation("Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.");
        }
    }

    private static int utf8Bytes(String value) { return value.getBytes(StandardCharsets.UTF_8).length; }

    private static ApiException invalidReset() {
        return ApiException.validation("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
    }
}
