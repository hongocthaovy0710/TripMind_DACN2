package com.travelplanner.user.service;

import com.travelplanner.user.dto.request.AuthRequests.NotificationPreferencePatch;
import com.travelplanner.user.dto.response.AuthResponses.NotificationPreferences;
import com.travelplanner.user.dto.response.AuthResponses.Profile;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.TripService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.*;
import java.sql.Timestamp;
import java.util.*;

/** Durable notification queue. Secret tokens are minted only after a worker claims a row. */
@Service
public class EmailOutboxService {
    private static final Logger LOG = LoggerFactory.getLogger(EmailOutboxService.class);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Set<String> EVENT_TYPES = Set.of("EMAIL_VERIFICATION", "WELCOME", "PASSWORD_RESET",
            "PASSWORD_CHANGED", "TRIP_CONFIRMATION", "TRIP_UPDATED", "TRIP_CANCELLED", "TRIP_REMINDER_24H",
            "TRIP_DEPARTURE", "TRIP_THANK_YOU", "TRIP_REVIEW_INVITE");
    private final JdbcTemplate jdbc;
    private final EmailService emails;
    private final TripService trips;
    private final boolean enabled;
    private final String webUrl;
    private final CrmEmailService crm;
    private final boolean crmEnabled;
    private volatile WorkerObservation workerObservation;

    public EmailOutboxService(ObjectProvider<JdbcTemplate> jdbcProvider, EmailService emails, @Lazy TripService trips,
                              boolean enabled, String webUrl) {
        this(jdbcProvider, emails, trips, enabled, webUrl, null, false);
    }

    @Autowired
    public EmailOutboxService(ObjectProvider<JdbcTemplate> jdbcProvider, EmailService emails, @Lazy TripService trips,
                              @Value("${tripmind.mail.notifications-enabled:false}") boolean enabled,
                              @Value("${tripmind.mail.web-url}") String webUrl, CrmEmailService crm,
                              @Value("${CRM_EMAIL_SEND_ENABLED:false}") boolean crmEnabled) {
        this.jdbc = jdbcProvider.getIfAvailable(); this.emails = emails; this.trips = trips;
        this.enabled = enabled; this.webUrl = webUrl.replaceFirst("/$", "");
        this.crm = crm; this.crmEnabled = crmEnabled;
        if ((enabled || crmEnabled) && this.jdbc == null) throw new IllegalStateException("Email notifications require a configured database");
    }

    public boolean workerEnabled() { return enabled || crmEnabled; }
    public WorkerObservation workerObservation() { return workerObservation; }
    public record WorkerObservation(Instant checkedAt, boolean healthy) {}

    @Transactional
    public void enqueue(UUID account, UUID trip, String event, String dedupeKey) {
        if (!enabled) return;
        if (!EVENT_TYPES.contains(event)) throw new IllegalArgumentException("Unsupported email event");
        jdbc.update("""
                INSERT INTO tripmind.email_outbox(account_id,trip_id,event_type,dedupe_key,payload,scheduled_for,available_at)
                VALUES (?,?,?,?,'{}'::jsonb,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
                ON CONFLICT (dedupe_key) DO NOTHING
                """, account, trip, event, dedupeKey);
    }

    @Transactional
    public void enqueueVerificationForEmail(String email) {
        if (!enabled) return;
        var account = jdbc.query("""
                SELECT a.id FROM tripmind.accounts a WHERE a.email=? AND a.role='USER'
                  AND a.status='ACTIVE' AND a.email_verified_at IS NULL
                """, (r,n) -> r.getObject(1, UUID.class), email);
        if (!account.isEmpty()) enqueue(account.get(0), null, "EMAIL_VERIFICATION", "verify:" + UUID.randomUUID());
    }

    @Transactional
    public void enqueuePasswordReset(String email) {
        if (!enabled) return;
        var account = jdbc.query("SELECT id FROM tripmind.accounts WHERE email=? AND role='USER' AND status='ACTIVE' AND (NOT email_verification_required OR email_verified_at IS NOT NULL)", (r,n) -> r.getObject(1, UUID.class), email);
        if (!account.isEmpty()) enqueue(account.get(0), null, "PASSWORD_RESET", "password-reset:" + UUID.randomUUID());
    }

    @Transactional
    public void enqueueTripIfOptedIn(UUID account,UUID trip,String event) {
        if (!enabled) return;
        String column = switch(event) {
            case "TRIP_UPDATED", "TRIP_CANCELLED" -> "itinerary_updates_enabled";
            case "TRIP_REVIEW_INVITE" -> "review_invites_enabled";
            default -> "travel_reminders_enabled";
        };
        Boolean allowed=jdbc.query("SELECT "+column+" FROM tripmind.notification_preferences WHERE account_id=?",
                rs -> rs.next()?rs.getBoolean(1):false,account);
        if (allowed) enqueue(account,trip,event,"user-trip:"+trip+":"+event+":"+UUID.randomUUID());
    }

    @Transactional
    public void verifyEmail(String token) {
        requireEnabled();
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw invalidVerification();
        byte[] hash = digest(token);
        var rows = jdbc.query("""
                SELECT account_id FROM tripmind.email_verification_tokens
                WHERE token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP FOR UPDATE
                """, (r,n) -> r.getObject(1,UUID.class), hash);
        if (rows.isEmpty()) throw invalidVerification();
        UUID account = rows.get(0);
        int consumed = jdbc.update("UPDATE tripmind.email_verification_tokens SET used_at=CURRENT_TIMESTAMP WHERE token_hash=? AND used_at IS NULL", hash);
        if (consumed != 1) throw invalidVerification();
        var verified = jdbc.query("""
                UPDATE tripmind.accounts SET email_verified_at=CURRENT_TIMESTAMP
                WHERE id=? AND role='USER' AND status='ACTIVE' AND email_verified_at IS NULL
                RETURNING email_verification_required
                """, (row, index) -> row.getBoolean(1), account);
        if (!verified.isEmpty() && verified.getFirst()) enqueue(account, null, "WELCOME", "welcome:" + account);
    }

    @Transactional
    public NotificationPreferences preferences(UUID account) {
        requirePreferenceStorage();
        jdbc.update("""
                INSERT INTO tripmind.notification_preferences(account_id) VALUES (?)
                ON CONFLICT(account_id) DO NOTHING
                """, account);
        var rows = jdbc.query("SELECT itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled FROM tripmind.notification_preferences WHERE account_id=?",
                (r,n) -> new NotificationPreferences(r.getBoolean(1),r.getBoolean(2),r.getBoolean(3),r.getBoolean(4)), account);
        return rows.isEmpty() ? new NotificationPreferences(false,false,false,false) : rows.get(0);
    }

    @Transactional
    public NotificationPreferences updatePreferences(UUID account, NotificationPreferences value) {
        requirePreferenceStorage();
        if (value == null) throw ApiException.validation("Thiếu lựa chọn nhận thông báo.");
        jdbc.update("""
                INSERT INTO tripmind.notification_preferences(account_id,itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled)
                VALUES (?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET
                itinerary_updates_enabled=EXCLUDED.itinerary_updates_enabled,travel_reminders_enabled=EXCLUDED.travel_reminders_enabled,
                weather_alerts_enabled=EXCLUDED.weather_alerts_enabled,review_invites_enabled=EXCLUDED.review_invites_enabled,updated_at=CURRENT_TIMESTAMP
                """, account, value.itineraryUpdatesEnabled(),value.travelRemindersEnabled(),value.weatherAlertsEnabled(),value.reviewInvitesEnabled());
        return value;
    }

    @Transactional
    public NotificationPreferences patchPreferences(UUID account, NotificationPreferencePatch patch) {
        Boolean itinerary = patch.itineraryUpdatesEnabled();
        Boolean reminders = patch.travelRemindersEnabled();
        Boolean weather = patch.weatherAlertsEnabled();
        Boolean reviews = patch.reviewInvitesEnabled();
        if (itinerary == null && reminders == null && weather == null && reviews == null) {
            throw ApiException.validation("Thiếu lựa chọn nhận thông báo.");
        }
        requirePreferenceStorage();
        return jdbc.queryForObject("""
                INSERT INTO tripmind.notification_preferences AS p
                    (account_id,itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled)
                VALUES (?,COALESCE(?,false),COALESCE(?,false),COALESCE(?,false),COALESCE(?,false))
                ON CONFLICT(account_id) DO UPDATE SET
                    itinerary_updates_enabled=COALESCE(?,p.itinerary_updates_enabled),
                    travel_reminders_enabled=COALESCE(?,p.travel_reminders_enabled),
                    weather_alerts_enabled=COALESCE(?,p.weather_alerts_enabled),
                    review_invites_enabled=COALESCE(?,p.review_invites_enabled),
                    updated_at=CURRENT_TIMESTAMP
                RETURNING itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled
                """, (r, n) -> new NotificationPreferences(r.getBoolean(1), r.getBoolean(2), r.getBoolean(3), r.getBoolean(4)),
                account, itinerary, reminders, weather, reviews, itinerary, reminders, weather, reviews);
    }

    private void requirePreferenceStorage() {
        if (jdbc == null || !Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT to_regclass('tripmind.notification_preferences') IS NOT NULL", Boolean.class)))
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "EMAIL_PREFERENCES_SCHEMA_PENDING",
                    "Cài đặt email đang chờ cập nhật cơ sở dữ liệu.");
    }

    @Scheduled(fixedDelayString = "${tripmind.mail.worker-delay:5000}")
    public void drain() {
        if (!workerEnabled() || !emails.available()) return;
        try {
            recoverLeases();
            for (int i = 0; i < 10; i++) {
                Job job = claim();
                if (job == null) break;
                if ("CRM_MESSAGE".equals(job.event)) deliverCrm(job);
                else deliver(job);
            }
            workerObservation = new WorkerObservation(Instant.now(), true);
        } catch (RuntimeException error) {
            workerObservation = new WorkerObservation(Instant.now(), false);
            LOG.warn("Email outbox worker failed (code={})", error.getClass().getSimpleName());
        }
    }

    private void recoverLeases() {
        jdbc.update("""
                WITH recovered AS (
                    UPDATE tripmind.email_outbox
                    SET status = CASE WHEN event_type = 'CRM_MESSAGE' THEN 'UNKNOWN'
                                      WHEN attempt_count >= max_attempts THEN 'FAILED' ELSE 'PENDING' END,
                        lease_started_at = NULL, available_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP,
                        last_error_code = 'WORKER_LEASE_EXPIRED'
                    WHERE status = 'PROCESSING' AND lease_started_at < CURRENT_TIMESTAMP - INTERVAL '5 minutes'
                    RETURNING id, event_type
                )
                UPDATE tripmind.email_delivery_attempts a
                SET outcome = CASE WHEN r.event_type = 'CRM_MESSAGE' THEN 'UNKNOWN' ELSE 'RETRYABLE_FAILURE' END,
                    error_code = 'WORKER_LEASE_EXPIRED', completed_at = CURRENT_TIMESTAMP
                FROM recovered r WHERE a.outbox_id = r.id AND a.outcome = 'PROCESSING'
                """);
    }

    @Scheduled(fixedDelayString = "${tripmind.mail.schedule-delay:60000}")
    @Transactional
    public void scheduleJourneyEmails() {
        if (!enabled) return;
        var rows = jdbc.query("""
                SELECT t.id,t.owner_id,t.start_date,t.completed_at,d.time_zone,
                  p.travel_reminders_enabled,p.review_invites_enabled
                FROM tripmind.trips t
                JOIN LATERAL (SELECT time_zone FROM tripmind.trip_days WHERE trip_id=t.id ORDER BY travel_date LIMIT 1) d ON TRUE
                JOIN tripmind.notification_preferences p ON p.account_id=t.owner_id
                WHERE t.deleted_at IS NULL AND t.archived_at IS NULL
                  AND ((t.status IN ('PLANNED','IN_PROGRESS') AND t.start_date>=CURRENT_DATE-1)
                       OR (t.status='COMPLETED' AND t.completed_at>=CURRENT_TIMESTAMP-INTERVAL '4 days'))
                """, (r,n) -> new Journey(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,LocalDate.class),
                r.getObject(4,OffsetDateTime.class),ZoneId.of(r.getString(5)),r.getBoolean(6),r.getBoolean(7)));
        Instant now = Instant.now();
        for (Journey row : rows) {
            Instant departure=row.start.atTime(9,0).atZone(row.zone).toInstant();
            Instant completed=row.completedAt==null ? null : row.completedAt.toInstant();
            boolean upcoming=completed==null && row.reminders;
            reconcile(row,"TRIP_REMINDER_24H","reminder",upcoming ? departure.minus(Duration.ofHours(24)) : null,now);
            reconcile(row,"TRIP_DEPARTURE","departure",upcoming ? departure : null,now);
            reconcile(row,"TRIP_THANK_YOU","thanks",completed!=null && row.reminders ? completed.plus(Duration.ofDays(1)) : null,now);
            reconcile(row,"TRIP_REVIEW_INVITE","review",completed!=null && row.review ? completed.plus(Duration.ofDays(3)) : null,now);
        }
        // Expire missed reminders after restart; never drain an old backlog in a burst.
        jdbc.update("UPDATE tripmind.email_outbox SET status='EXPIRED',updated_at=CURRENT_TIMESTAMP WHERE status='PENDING' AND event_type IN ('TRIP_REMINDER_24H','TRIP_DEPARTURE','TRIP_THANK_YOU','TRIP_REVIEW_INVITE') AND scheduled_for<CURRENT_TIMESTAMP-INTERVAL '2 hours'");
        jdbc.update("UPDATE tripmind.email_outbox e SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP FROM tripmind.trips t WHERE e.trip_id=t.id AND (t.status='CANCELLED' OR t.deleted_at IS NOT NULL) AND e.status='PENDING' AND e.event_type IN ('TRIP_REMINDER_24H','TRIP_DEPARTURE','TRIP_THANK_YOU','TRIP_REVIEW_INVITE')");
    }

    private void reconcile(Journey row,String event,String suffix,Instant when,Instant now) {
        if (when == null || !when.plus(Duration.ofHours(2)).isAfter(now)) {
            cancelSchedule(row.trip,event,null);
            return;
        }
        boolean postTrip = "thanks".equals(suffix) || "review".equals(suffix);
        String key="journey:"+row.trip+":"+suffix+(postTrip ? "" : ":"+when);
        jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING' AND dedupe_key<>?",row.trip,event,key);
        putScheduled(row,event,when,now,key);
    }

    private void cancelSchedule(UUID trip,String event,String keepKey) {
        if(keepKey==null) jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING'",trip,event);
        else jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING' AND dedupe_key<>?",trip,event,keepKey);
    }

    private void putScheduled(Journey row,String event,Instant when,Instant now,String key) {
        jdbc.update("""
                INSERT INTO tripmind.email_outbox(account_id,trip_id,event_type,dedupe_key,payload,scheduled_for,expires_at,available_at)
                VALUES (?,?,?,?,'{}'::jsonb,?,?,?) ON CONFLICT(dedupe_key) DO UPDATE
                SET status='PENDING',scheduled_for=EXCLUDED.scheduled_for,expires_at=EXCLUDED.expires_at,
                    available_at=EXCLUDED.available_at,cancelled_at=NULL,updated_at=CURRENT_TIMESTAMP
                WHERE email_outbox.status IN ('CANCELLED','EXPIRED')
                  AND email_outbox.attempt_count=0
                """,row.account,row.trip,event,key,Timestamp.from(when),Timestamp.from(when.plus(Duration.ofHours(2))),
                Timestamp.from(when.isBefore(now) ? now : when));
    }

    private Job claim() {
        List<Job> jobs = jdbc.query("""
                WITH picked AS (
                  SELECT id FROM tripmind.email_outbox
                  WHERE status='PENDING' AND available_at<=CURRENT_TIMESTAMP AND scheduled_for<=CURRENT_TIMESTAMP
                    AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
                    AND ((event_type = 'CRM_MESSAGE' AND ?) OR (event_type <> 'CRM_MESSAGE' AND ?))
                  ORDER BY scheduled_for,id FOR UPDATE SKIP LOCKED LIMIT 1
                )
                UPDATE tripmind.email_outbox e SET status='PROCESSING',lease_started_at=CURRENT_TIMESTAMP,
                  attempt_count=attempt_count+1,updated_at=CURRENT_TIMESTAMP
                FROM picked WHERE e.id=picked.id
                RETURNING e.id,e.account_id,e.trip_id,e.event_type,e.attempt_count,e.max_attempts
                """,(r,n)->new Job(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),r.getString(4),r.getInt(5),r.getInt(6)),
                crmEnabled, enabled);
        if(jobs.isEmpty()) return null;
        Job job=jobs.get(0);
        jdbc.update("INSERT INTO tripmind.email_delivery_attempts(outbox_id,attempt_number) VALUES (?,?)",job.id,job.attempt);
        return job;
    }

    private void deliverCrm(Job job) {
        var message = crm.delivery(job.id);
        if (message == null) {
            finishCrm(job, "CANCELLED", "SKIPPED", "CRM_RECIPIENT_INELIGIBLE", 0);
            return;
        }
        try {
            emails.sendCrmMessage(message.email(), message.subject(), message.body());
        } catch (RuntimeException failure) {
            switch (EmailService.crmFailure(failure)) {
                case UNKNOWN -> finishCrm(job, "UNKNOWN", "UNKNOWN", "CRM_SMTP_OUTCOME_UNKNOWN", 0);
                case PERMANENT -> finishCrm(job, "FAILED", "PERMANENT_FAILURE", "CRM_SMTP_REJECTED", 0);
                case TEMPORARY -> {
                    if (job.attempt >= job.maxAttempts) finishCrm(job, "FAILED", "PERMANENT_FAILURE", "CRM_RETRIES_EXHAUSTED", 0);
                    else finishCrm(job, "PENDING", "RETRYABLE_FAILURE", "CRM_SMTP_TEMPORARY",
                            (int) Math.min(3600, 30L << Math.min(6, job.attempt - 1)));
                }
            }
            return;
        }
        finishCrm(job, "SENT", "SENT", null, 0);
    }

    private void finishCrm(Job job, String status, String outcome, String errorCode, int backoff) {
        jdbc.update("""
                WITH changed AS (
                    UPDATE tripmind.email_outbox SET status = ?, lease_started_at = NULL,
                        sent_at = CASE WHEN ? = 'SENT' THEN CURRENT_TIMESTAMP END,
                        cancelled_at = CASE WHEN ? = 'CANCELLED' THEN CURRENT_TIMESTAMP END,
                        available_at = CURRENT_TIMESTAMP + (? * INTERVAL '1 second'),
                        last_error_code = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ? AND status = 'PROCESSING' AND attempt_count = ?
                    RETURNING id
                )
                UPDATE tripmind.email_delivery_attempts a SET outcome = ?, error_code = ?, completed_at = CURRENT_TIMESTAMP
                FROM changed WHERE a.outbox_id = changed.id AND a.attempt_number = ? AND a.outcome = 'PROCESSING'
                """, status, status, status, backoff, errorCode, job.id, job.attempt, outcome, errorCode, job.attempt);
    }

    private void deliver(Job job) {
        try {
            AccountMail account = account(job.account);
            switch(job.event) {
                case "EMAIL_VERIFICATION" -> {
                    String token=token(); jdbc.update("UPDATE tripmind.email_verification_tokens SET used_at=CURRENT_TIMESTAMP WHERE account_id=? AND used_at IS NULL",job.account);
                    jdbc.update("INSERT INTO tripmind.email_verification_tokens(account_id,token_hash,expires_at) VALUES (?,?,CURRENT_TIMESTAMP+INTERVAL '24 hours')",job.account,digest(token));
                    emails.sendEmailVerification(account.email,account.name,webUrl+"/verify-email#token="+token);
                }
                case "PASSWORD_RESET" -> {
                    String token=token(); jdbc.update("UPDATE tripmind.password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE account_id=? AND used_at IS NULL",job.account);
                    jdbc.update("INSERT INTO tripmind.password_reset_tokens(account_id,token_hash,expires_at) VALUES (?,?,CURRENT_TIMESTAMP+INTERVAL '15 minutes')",job.account,digest(token));
                    emails.sendPasswordReset(account.email,webUrl+"/reset-password#token="+token);
                }
                case "PASSWORD_CHANGED" -> emails.sendPasswordChanged(account.email,account.name);
                case "WELCOME" -> emails.sendWelcome(account.email,account.name,webUrl);
                default -> { if (!deliverTrip(job,account)) return; }
            }
            jdbc.update("UPDATE tripmind.email_delivery_attempts SET outcome='SENT',completed_at=CURRENT_TIMESTAMP WHERE outbox_id=? AND attempt_number=?",job.id,job.attempt);
            jdbc.update("UPDATE tripmind.email_outbox SET status='SENT',sent_at=CURRENT_TIMESTAMP,lease_started_at=NULL,last_error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?",job.id);
        } catch (Exception error) {
            String code = error.getClass().getSimpleName().replaceAll("[^A-Za-z0-9_]", "");
            if (code.length()>80) code=code.substring(0,80);
            boolean exhausted=job.attempt>=job.maxAttempts;
            int backoff=(int)Math.min(3600,30L << Math.min(6,job.attempt-1));
            jdbc.update("UPDATE tripmind.email_delivery_attempts SET outcome=?,error_code=?,completed_at=CURRENT_TIMESTAMP WHERE outbox_id=? AND attempt_number=?",
                    exhausted?"PERMANENT_FAILURE":"RETRYABLE_FAILURE",code,job.id,job.attempt);
            jdbc.update("UPDATE tripmind.email_outbox SET status=?,available_at=CURRENT_TIMESTAMP+(? * INTERVAL '1 second'),lease_started_at=NULL,last_error_code=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
                    exhausted?"FAILED":"PENDING",backoff,code,job.id);
            LOG.warn("Email outbox delivery failed (event={}, attempt={}, code={})",job.event,job.attempt,code);
        }
    }

    private boolean deliverTrip(Job job,AccountMail account) {
        Details details=trips.get(job.account,job.trip);
        boolean allowed = switch (job.event) {
            case "TRIP_UPDATED", "TRIP_CANCELLED" -> preferences(job.account).itineraryUpdatesEnabled();
            case "TRIP_REMINDER_24H", "TRIP_DEPARTURE" -> !details.trip().archived()
                    && Set.of("PLANNED","IN_PROGRESS").contains(details.trip().status()) && preferences(job.account).travelRemindersEnabled();
            case "TRIP_THANK_YOU" -> !details.trip().archived() && "COMPLETED".equals(details.trip().status())
                    && preferences(job.account).travelRemindersEnabled();
            case "TRIP_REVIEW_INVITE" -> !details.trip().archived() && "COMPLETED".equals(details.trip().status())
                    && preferences(job.account).reviewInvitesEnabled();
            default -> true;
        };
        if (!allowed) { skip(job); return false; }
        Profile profile=new Profile(job.account,account.email,account.name,null,null,com.travelplanner.user.entity.Account.Role.USER,
                com.travelplanner.user.entity.Account.Status.ACTIVE,List.of(),true,true);
        if("TRIP_CONFIRMATION".equals(job.event)) emails.sendTripConfirmation(profile,details);
        else emails.sendTripEvent(job.event,profile,details);
        return true;
    }

    private void skip(Job job) {
        jdbc.update("UPDATE tripmind.email_delivery_attempts SET outcome='SKIPPED',completed_at=CURRENT_TIMESTAMP WHERE outbox_id=? AND attempt_number=?",job.id,job.attempt);
        jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,lease_started_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?",job.id);
    }

    private AccountMail account(UUID id) {
        return jdbc.queryForObject("SELECT a.email,COALESCE(p.display_name,'bạn') FROM tripmind.accounts a LEFT JOIN tripmind.user_profiles p ON p.account_id=a.id WHERE a.id=?",
                (r,n)->new AccountMail(r.getString(1),r.getString(2)),id);
    }
    private void requireEnabled() {
        if (!enabled || jdbc == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "EMAIL_NOTIFICATIONS_DISABLED", "Tính năng thông báo email chưa được bật.");
    }
    private static String token() { byte[] b=new byte[32];RANDOM.nextBytes(b);return Base64.getUrlEncoder().withoutPadding().encodeToString(b); }
    private static byte[] digest(String token) { return digest(token.getBytes(StandardCharsets.US_ASCII)); }
    private static byte[] digest(byte[] value) { try{return MessageDigest.getInstance("SHA-256").digest(value);}catch(Exception e){throw new IllegalStateException(e);} }
    private static ApiException invalidVerification(){return new ApiException(HttpStatus.BAD_REQUEST,"INVALID_VERIFICATION_TOKEN","Liên kết xác minh không hợp lệ hoặc đã hết hạn.");}
    private record Job(UUID id,UUID account,UUID trip,String event,int attempt,int maxAttempts){}
    private record AccountMail(String email,String name){}
    private record Journey(UUID trip,UUID account,LocalDate start,OffsetDateTime completedAt,ZoneId zone,boolean reminders,boolean review){}
}
