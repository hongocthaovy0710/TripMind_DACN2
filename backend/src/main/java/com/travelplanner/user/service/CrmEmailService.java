package com.travelplanner.user.service;

import com.travelplanner.user.exception.ApiException;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class CrmEmailService {
    private static final int PAGE_SIZE = 20;
    private static final int MAX_HOURLY_RECIPIENTS = 120;
    private static final String STATUS = """
            CASE o.status WHEN 'SENT' THEN 'ACCEPTED_BY_SMTP'
                WHEN 'CANCELLED' THEN 'SKIPPED' WHEN 'EXPIRED' THEN 'SKIPPED'
                ELSE o.status END
            """;
    private final CrmStorage storage;
    private final boolean enqueueEnabled;

    public CrmEmailService(CrmStorage storage, @Value("${CRM_EMAIL_SEND_ENABLED:false}") boolean enqueueEnabled) {
        this.storage = storage;
        this.enqueueEnabled = enqueueEnabled;
    }

    public enum Category { CUSTOMER_CARE, SERVICE_NOTICE }
    public enum Status { PENDING, PROCESSING, ACCEPTED_BY_SMTP, FAILED, SKIPPED, UNKNOWN }
    public record Preferences(boolean customerCareEnabled, boolean serviceNoticeEnabled) {}
    public record PreferencePatch(Boolean customerCareEnabled, Boolean serviceNoticeEnabled) {}
    public record Capabilities(boolean send, boolean history) {}
    public record Draft(@NotNull @Size(min = 1, max = 20) List<@NotNull UUID> customerIds,
                        @Size(max = 180) @Pattern(regexp = "[^\\p{Cntrl}]+") String subject,
                        @Size(max = 5200) String body, Category category, @Size(max = 32) String templateId) {}
    public record Check(UUID checkId, List<UUID> eligibleIds, List<UUID> excludedIds) {}
    public record Job(UUID jobId, int queuedCount) {}
    public record History(List<HistoryItem> items, int page, boolean hasNext) {}
    public record HistoryItem(UUID jobId, UUID customerId, String subject, String actor, String status,
                              OffsetDateTime queuedAt, OffsetDateTime processedAt, Category category) {}
    record Delivery(String email, String subject, String body) {}
    private record Approval(Category category, List<UUID> candidates, List<UUID> eligible, boolean expired,
                            boolean enqueued) {}
    private record Content(Category category, String subject, String body, String templateId) {}

    public Capabilities capabilities() {
        boolean ready = storage.available();
        return new Capabilities(ready && enqueueEnabled, ready);
    }

    @Transactional(readOnly = true)
    public Preferences preferences(UUID account) {
        storage.requireMigration();
        return storage.database().sql("""
                SELECT crm_customer_care_enabled, crm_service_notice_enabled
                FROM tripmind.notification_preferences WHERE account_id = :account
                """).param("account", account).query((row, index) -> new Preferences(row.getBoolean(1), row.getBoolean(2)))
                .optional().orElseGet(() -> new Preferences(false, false));
    }

    @Transactional
    public Preferences preferences(UUID account, PreferencePatch patch) {
        if (patch.customerCareEnabled() == null && patch.serviceNoticeEnabled() == null) {
            throw ApiException.validation("Chọn ít nhất một tùy chọn email.");
        }
        storage.requireMigration();
        return storage.database().sql("""
                INSERT INTO tripmind.notification_preferences AS p
                    (account_id, crm_customer_care_enabled, crm_service_notice_enabled)
                VALUES (:account, COALESCE(:care, false), COALESCE(:notice, false))
                ON CONFLICT (account_id) DO UPDATE SET
                    crm_customer_care_enabled = COALESCE(:care, p.crm_customer_care_enabled),
                    crm_service_notice_enabled = COALESCE(:notice, p.crm_service_notice_enabled),
                    updated_at = CURRENT_TIMESTAMP
                RETURNING crm_customer_care_enabled, crm_service_notice_enabled
                """).param("account", account).param("care", patch.customerCareEnabled())
                .param("notice", patch.serviceNoticeEnabled())
                .query((row, index) -> new Preferences(row.getBoolean(1), row.getBoolean(2))).single();
    }

    @Transactional
    public Check check(String actor, Draft draft) {
        requireEnqueue();
        var customers = draft.customerIds().stream().distinct().toList();
        if (customers.size() != draft.customerIds().size()) {
            throw ApiException.validation("Danh sách nhận có ID bị trùng.");
        }
        var content = content(draft);
        var eligible = eligible(customers, content.category());
        var eligibleSet = Set.copyOf(eligible);
        var excluded = customers.stream().filter(id -> !eligibleSet.contains(id)).toList();
        if (eligible.isEmpty()) return new Check(null, eligible, excluded);
        var jdbc = storage.database();
        jdbc.sql("""
                DELETE FROM tripmind.crm_email_checks
                WHERE enqueued_at IS NULL AND expires_at < CURRENT_TIMESTAMP - INTERVAL '1 day'
                """).update();
        UUID id = jdbc.sql("""
                INSERT INTO tripmind.crm_email_checks
                    (actor, category, subject, body, template_id, customer_ids, eligible_ids, expires_at)
                VALUES (:actor, :category, :subject, :body, :template, ARRAY[:customers]::uuid[],
                    ARRAY[:eligible]::uuid[], CURRENT_TIMESTAMP + INTERVAL '10 minutes')
                RETURNING id
                """).param("actor", actor).param("category", content.category().name()).param("subject", content.subject())
                .param("body", content.body()).param("template", content.templateId()).param("customers", customers)
                .param("eligible", eligible).query(UUID.class).single();
        return new Check(id, eligible, excluded);
    }

    @Transactional
    public Job enqueue(String actor, UUID id) {
        storage.requireMigration();
        var jdbc = storage.database();
        var approval = jdbc.sql("""
                SELECT category, customer_ids, eligible_ids, expires_at <= CURRENT_TIMESTAMP, enqueued_at IS NOT NULL
                FROM tripmind.crm_email_checks WHERE id = :id AND actor = :actor FOR UPDATE
                """).param("id", id).param("actor", actor).query((row, index) -> new Approval(
                        Category.valueOf(row.getString(1)), List.of((UUID[]) row.getArray(2).getArray()),
                        List.of((UUID[]) row.getArray(3).getArray()), row.getBoolean(4), row.getBoolean(5)))
                .optional().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CRM_CHECK_NOT_FOUND", "Không tìm thấy phiếu CRM."));
        if (approval.enqueued()) return new Job(id, approval.eligible().size());
        requireEnqueue();
        jdbc.sql("SELECT pg_advisory_xact_lock(271357, 12)").query((row, index) -> true).single();
        if (approval.expired() || !eligible(approval.candidates(), approval.category()).equals(approval.eligible())) {
            throw new ApiException(HttpStatus.CONFLICT, "CRM_RECHECK_REQUIRED", "Kiểm tra lại danh sách người nhận.");
        }
        long recent = jdbc.sql("""
                SELECT coalesce(sum(cardinality(eligible_ids)), 0) FROM tripmind.crm_email_checks
                WHERE enqueued_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour'
                """).query(Long.class).single();
        if (recent + approval.eligible().size() > MAX_HOURLY_RECIPIENTS) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "CRM_HOURLY_LIMIT", "Đã đạt giới hạn email CRM theo giờ.");
        }
        jdbc.sql("""
                INSERT INTO tripmind.email_outbox (account_id, event_type, dedupe_key, crm_check_id)
                SELECT account, 'CRM_MESSAGE', 'crm:' || CAST(:id AS uuid)::text || ':' || account::text, :id
                FROM unnest(ARRAY[:accounts]::uuid[]) AS account
                """).param("id", id).param("accounts", approval.eligible()).update();
        jdbc.sql("UPDATE tripmind.crm_email_checks SET enqueued_at = CURRENT_TIMESTAMP WHERE id = :id")
                .param("id", id).update();
        return new Job(id, approval.eligible().size());
    }

    @Transactional(readOnly = true)
    public History history(int page, Status status) {
        if (page < 0 || page > 10000) throw ApiException.validation("Trang lịch sử ngoài phạm vi.");
        storage.requireMigration();
        var rows = storage.database().sql("""
                WITH history AS (
                    SELECT c.id AS job_id, o.account_id, c.subject, c.actor, c.category, %s AS delivery_status,
                           o.created_at AS queued_at, o.id,
                           CASE WHEN o.status NOT IN ('PENDING', 'PROCESSING') THEN o.updated_at END AS processed_at
                    FROM tripmind.email_outbox o JOIN tripmind.crm_email_checks c ON c.id = o.crm_check_id
                )
                SELECT * FROM history WHERE CAST(:status AS text) IS NULL OR delivery_status = :status
                ORDER BY queued_at DESC, id DESC LIMIT :limit OFFSET :offset
                """.formatted(STATUS)).param("status", status == null ? null : status.name()).param("limit", PAGE_SIZE + 1)
                .param("offset", (long) page * PAGE_SIZE).query((row, index) -> new HistoryItem(
                        row.getObject("job_id", UUID.class), row.getObject("account_id", UUID.class),
                        row.getString("subject"), row.getString("actor"), row.getString("delivery_status"),
                        row.getObject("queued_at", OffsetDateTime.class), row.getObject("processed_at", OffsetDateTime.class),
                        Category.valueOf(row.getString("category")))).list();
        return new History(List.copyOf(rows.subList(0, Math.min(rows.size(), PAGE_SIZE))), page, rows.size() > PAGE_SIZE);
    }

    Delivery delivery(UUID outboxId) {
        return storage.database().sql("""
                SELECT a.email, c.subject, c.body, c.template_id, COALESCE(p.display_name, 'Quý khách') AS name
                FROM tripmind.email_outbox o JOIN tripmind.crm_email_checks c ON c.id = o.crm_check_id
                JOIN tripmind.accounts a ON a.id = o.account_id
                JOIN tripmind.notification_preferences n ON n.account_id = a.id
                LEFT JOIN tripmind.user_profiles p ON p.account_id = a.id
                WHERE o.id = :id AND a.role = 'USER' AND a.status = 'ACTIVE' AND a.email_verified_at IS NOT NULL
                  AND CASE c.category WHEN 'CUSTOMER_CARE' THEN n.crm_customer_care_enabled
                                      ELSE n.crm_service_notice_enabled END
                """).param("id", outboxId).query((row, index) -> {
                    String body = row.getString("body");
                    if (row.getString("template_id") != null) body = body.replace("{{customerName}}", row.getString("name"));
                    return new Delivery(row.getString("email"), row.getString("subject"), body);
                }).optional().orElse(null);
    }

    private List<UUID> eligible(List<UUID> ids, Category category) {
        return storage.database().sql("""
                SELECT a.id FROM tripmind.accounts a
                JOIN tripmind.notification_preferences n ON n.account_id = a.id
                WHERE a.id IN (:ids) AND a.role = 'USER' AND a.status = 'ACTIVE' AND a.email_verified_at IS NOT NULL
                  AND CASE WHEN :care THEN n.crm_customer_care_enabled ELSE n.crm_service_notice_enabled END
                ORDER BY a.id
                """).param("ids", ids).param("care", category == Category.CUSTOMER_CARE).query(UUID.class).list();
    }

    private void requireEnqueue() {
        storage.requireMigration();
        if (!enqueueEnabled) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "CRM_SEND_DISABLED",
                "Đang tắt chức năng xếp hàng email CRM.");
    }

    private static Content content(Draft draft) {
        Category category = draft.category() == null ? Category.CUSTOMER_CARE : draft.category();
        if (draft.templateId() == null) {
            if (draft.subject() == null || draft.subject().isBlank() || draft.body() == null || draft.body().isBlank()
                    || draft.body().indexOf(0) >= 0) {
                throw ApiException.validation("Nhập đầy đủ tiêu đề và nội dung email.");
            }
            return new Content(category, draft.subject().strip(), draft.body().strip(), null);
        }
        if (draft.subject() != null || draft.body() != null) {
            throw ApiException.validation("Mẫu chuẩn được gửi với nội dung đã kiểm soát.");
        }
        var template = switch (draft.templateId()) {
            case "customer-care" -> new Content(Category.CUSTOMER_CARE, "TripMind muốn nghe ý kiến của bạn",
                    "Xin chào {{customerName}},\n\nCảm ơn bạn đã dùng TripMind để lập kế hoạch du lịch. Bạn có thể chia sẻ góp ý với đội ngũ TripMind.", draft.templateId());
            case "support-reply" -> new Content(Category.CUSTOMER_CARE, "Phản hồi từ đội ngũ TripMind",
                    "Xin chào {{customerName}},\n\nĐội ngũ TripMind đã nhận được yêu cầu hỗ trợ của bạn.", draft.templateId());
            case "maintenance" -> new Content(Category.SERVICE_NOTICE, "Thông báo bảo trì TripMind",
                    "Xin chào {{customerName}},\n\nVui lòng xem lịch bảo trì trong ứng dụng TripMind trước khi lên kế hoạch.", draft.templateId());
            default -> throw ApiException.validation("Mẫu email chưa được hỗ trợ.");
        };
        if (draft.category() != null && draft.category() != template.category()) {
            throw ApiException.validation("Mẫu email không thuộc loại đã chọn.");
        }
        return template;
    }
}
