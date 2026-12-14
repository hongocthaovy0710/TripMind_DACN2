package com.travelplanner.user.service;

import com.travelplanner.user.dto.response.AuthResponses.NotificationPreferences;
import com.travelplanner.user.dto.response.AuthResponses.Profile;
import com.travelplanner.user.dto.response.TripResponses.Details;
import com.travelplanner.user.exception.ApiException;
import com.travelplanner.user.service.TripService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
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

    public EmailOutboxService(ObjectProvider<JdbcTemplate> jdbcProvider, EmailService emails, @Lazy TripService trips,
                              @Value("${tripmind.mail.notifications-enabled:false}") boolean enabled,
                              @Value("${tripmind.mail.web-url}") String webUrl) {
        this.jdbc = jdbcProvider.getIfAvailable(); this.emails = emails; this.trips = trips;
        this.enabled = enabled; this.webUrl = webUrl.replaceFirst("/$", "");
        if (enabled && this.jdbc == null) throw new IllegalStateException("Email notifications require a configured database");
        if(enabled && !emails.available()) throw new IllegalStateException("Email notifications require a configured SMTP provider");
    }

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
                SELECT a.id FROM tripmind.accounts a WHERE a.email=? AND a.status='ACTIVE'
                  AND a.email_verification_required AND a.email_verified_at IS NULL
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
        jdbc.update("UPDATE tripmind.accounts SET email_verified_at=COALESCE(email_verified_at,CURRENT_TIMESTAMP) WHERE id=? AND email_verification_required", account);
        enqueue(account, null, "WELCOME", "welcome:" + account);
    }

    @Transactional(readOnly = true)
    public NotificationPreferences preferences(UUID account) {
        if (!enabled) return new NotificationPreferences(false,false,false,false);
        var rows = jdbc.query("SELECT itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled FROM tripmind.notification_preferences WHERE account_id=?",
                (r,n) -> new NotificationPreferences(r.getBoolean(1),r.getBoolean(2),r.getBoolean(3),r.getBoolean(4)), account);
        return rows.isEmpty() ? new NotificationPreferences(false,false,false,false) : rows.get(0);
    }

    @Transactional
    public NotificationPreferences updatePreferences(UUID account, NotificationPreferences value) {
        requireEnabled();
        if (value == null) throw ApiException.validation("Thiếu lựa chọn nhận thông báo.");
        jdbc.update("""
                INSERT INTO tripmind.notification_preferences(account_id,itinerary_updates_enabled,travel_reminders_enabled,weather_alerts_enabled,review_invites_enabled)
                VALUES (?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET
                itinerary_updates_enabled=EXCLUDED.itinerary_updates_enabled,travel_reminders_enabled=EXCLUDED.travel_reminders_enabled,
                weather_alerts_enabled=EXCLUDED.weather_alerts_enabled,review_invites_enabled=EXCLUDED.review_invites_enabled,updated_at=CURRENT_TIMESTAMP
                """, account, value.itineraryUpdatesEnabled(),value.travelRemindersEnabled(),value.weatherAlertsEnabled(),value.reviewInvitesEnabled());
        return value;
    }

    @Scheduled(fixedDelayString = "${tripmind.mail.worker-delay:5000}")
    public void drain() {
        if (!enabled || !emails.available()) return;
        jdbc.update("UPDATE tripmind.email_delivery_attempts a SET outcome='RETRYABLE_FAILURE',error_code='WORKER_LEASE_EXPIRED',completed_at=CURRENT_TIMESTAMP FROM tripmind.email_outbox e WHERE a.outbox_id=e.id AND a.outcome='PROCESSING' AND e.status='PROCESSING' AND e.lease_started_at<CURRENT_TIMESTAMP-INTERVAL '5 minutes'");
        jdbc.update("UPDATE tripmind.email_outbox SET status=CASE WHEN attempt_count>=max_attempts THEN 'FAILED' ELSE 'PENDING' END,lease_started_at=NULL,available_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE status='PROCESSING' AND lease_started_at<CURRENT_TIMESTAMP-INTERVAL '5 minutes'");
        for (int i=0;i<10;i++) {
            Job job = claim();
            if (job == null) return;
            deliver(job);
        }
    }

    @Scheduled(fixedDelayString = "${tripmind.mail.schedule-delay:60000}")
    @Transactional
    public void scheduleJourneyEmails() {
        if (!enabled) return;
        var rows = jdbc.query("""
                SELECT t.id,t.owner_id,t.start_date,t.end_date,d.time_zone,z.time_zone,
                  p.travel_reminders_enabled,p.review_invites_enabled
                FROM tripmind.trips t
                JOIN LATERAL (SELECT time_zone FROM tripmind.trip_days WHERE trip_id=t.id ORDER BY travel_date LIMIT 1) d ON TRUE
                JOIN LATERAL (SELECT time_zone FROM tripmind.trip_days WHERE trip_id=t.id ORDER BY travel_date DESC LIMIT 1) z ON TRUE
                JOIN tripmind.notification_preferences p ON p.account_id=t.owner_id
                WHERE t.deleted_at IS NULL AND t.archived_at IS NULL AND t.status IN ('PLANNED','IN_PROGRESS')
                """, (r,n) -> new Journey(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,LocalDate.class),
                r.getObject(4,LocalDate.class),ZoneId.of(r.getString(5)),ZoneId.of(r.getString(6)),r.getBoolean(7),r.getBoolean(8)));
        Instant now = Instant.now();
        for (Journey row : rows) {
            Instant reminder=row.start.minusDays(1).atTime(9,0).atZone(row.zone).toInstant();
            Instant departure=row.start.atTime(9,0).atZone(row.zone).toInstant();
            Instant thanks=row.end.plusDays(1).atTime(9,0).atZone(row.endZone).toInstant();
            Instant review=row.end.plusDays(3).atTime(9,0).atZone(row.endZone).toInstant();
            if(row.reminders) {
                reconcile(row,"TRIP_REMINDER_24H","reminder",reminder,now);
                reconcile(row,"TRIP_DEPARTURE","departure",departure,now);
                reconcile(row,"TRIP_THANK_YOU","thanks",thanks,now);
            } else { cancelSchedule(row.trip,"TRIP_REMINDER_24H",null);cancelSchedule(row.trip,"TRIP_DEPARTURE",null);cancelSchedule(row.trip,"TRIP_THANK_YOU",null); }
            if(row.review) reconcile(row,"TRIP_REVIEW_INVITE","review",review,now);
            else cancelSchedule(row.trip,"TRIP_REVIEW_INVITE",null);
        }
        // Expire missed reminders after restart; never drain an old backlog in a burst.
        jdbc.update("UPDATE tripmind.email_outbox SET status='EXPIRED',updated_at=CURRENT_TIMESTAMP WHERE status='PENDING' AND event_type IN ('TRIP_REMINDER_24H','TRIP_DEPARTURE','TRIP_THANK_YOU','TRIP_REVIEW_INVITE') AND scheduled_for<CURRENT_TIMESTAMP-INTERVAL '2 hours'");
        jdbc.update("UPDATE tripmind.email_outbox e SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP FROM tripmind.trips t WHERE e.trip_id=t.id AND (t.status='CANCELLED' OR t.deleted_at IS NOT NULL) AND e.status='PENDING' AND e.event_type IN ('TRIP_REMINDER_24H','TRIP_DEPARTURE','TRIP_THANK_YOU','TRIP_REVIEW_INVITE')");
    }

    private void reconcile(Journey row,String event,String suffix,Instant when,Instant now) {
        String key="journey:"+row.trip+":"+suffix+":"+when;
        jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING' AND dedupe_key<>?",row.trip,event,key);
        if(when.isAfter(now)) putScheduled(row,event,when,now,suffix);
        else cancelSchedule(row.trip,event,null);
    }

    private void cancelSchedule(UUID trip,String event,String keepKey) {
        if(keepKey==null) jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING'",trip,event);
        else jdbc.update("UPDATE tripmind.email_outbox SET status='CANCELLED',cancelled_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE trip_id=? AND event_type=? AND status='PENDING' AND dedupe_key<>?",trip,event,keepKey);
    }

    private void putScheduled(Journey row,String event,Instant when,Instant now,String suffix) {
        if (!when.isAfter(now)) return;
        String key="journey:"+row.trip+":"+suffix+":"+when;
        jdbc.update("""
                INSERT INTO tripmind.email_outbox(account_id,trip_id,event_type,dedupe_key,payload,scheduled_for,expires_at,available_at)
                VALUES (?,?,?,?,'{}'::jsonb,?,?,?) ON CONFLICT(dedupe_key) DO NOTHING
                """,row.account,row.trip,event,key,Timestamp.from(when),Timestamp.from(when.plus(Duration.ofHours(2))),Timestamp.from(when));
    }

    private Job claim() {
        List<Job> jobs = jdbc.query("""
                WITH picked AS (
                  SELECT id FROM tripmind.email_outbox
                  WHERE status='PENDING' AND available_at<=CURRENT_TIMESTAMP AND scheduled_for<=CURRENT_TIMESTAMP
                    AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
                  ORDER BY scheduled_for,id FOR UPDATE SKIP LOCKED LIMIT 1
                )
                UPDATE tripmind.email_outbox e SET status='PROCESSING',lease_started_at=CURRENT_TIMESTAMP,
                  attempt_count=attempt_count+1,updated_at=CURRENT_TIMESTAMP
                FROM picked WHERE e.id=picked.id
                RETURNING e.id,e.account_id,e.trip_id,e.event_type,e.attempt_count,e.max_attempts
                """,(r,n)->new Job(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getObject(3,UUID.class),r.getString(4),r.getInt(5),r.getInt(6)));
        if(jobs.isEmpty()) return null;
        Job job=jobs.get(0);
        jdbc.update("INSERT INTO tripmind.email_delivery_attempts(outbox_id,attempt_number) VALUES (?,?)",job.id,job.attempt);
        return job;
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
                default -> deliverTrip(job,account);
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

    private void deliverTrip(Job job,AccountMail account) {
        Details details=trips.get(job.account,job.trip);
        if (Set.of("TRIP_REMINDER_24H","TRIP_DEPARTURE","TRIP_THANK_YOU","TRIP_REVIEW_INVITE").contains(job.event)) {
            String status=jdbc.queryForObject("SELECT status FROM tripmind.trips WHERE id=?",String.class,job.trip);
            if ("CANCELLED".equals(status)) { skip(job); return; }
            if ("TRIP_REVIEW_INVITE".equals(job.event) && !preferences(job.account).reviewInvitesEnabled()) { skip(job); return; }
            if (!"TRIP_REVIEW_INVITE".equals(job.event) && !preferences(job.account).travelRemindersEnabled()) { skip(job); return; }
        }
        Profile profile=new Profile(job.account,account.email,account.name,null,null,com.travelplanner.user.entity.Account.Role.USER,
                com.travelplanner.user.entity.Account.Status.ACTIVE,List.of(),true,true);
        if("TRIP_CONFIRMATION".equals(job.event)) emails.sendTripConfirmation(profile,details);
        else emails.sendTripEvent(job.event,profile,details);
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
    private record Journey(UUID trip,UUID account,LocalDate start,LocalDate end,ZoneId zone,ZoneId endZone,boolean reminders,boolean review){}
}
