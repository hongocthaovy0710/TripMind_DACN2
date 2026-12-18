SET LOCAL search_path TO tripmind, pg_catalog;

ALTER TABLE notification_preferences
    ADD COLUMN crm_customer_care_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN crm_service_notice_enabled boolean NOT NULL DEFAULT false;
GRANT INSERT (crm_customer_care_enabled, crm_service_notice_enabled),
      UPDATE (crm_customer_care_enabled, crm_service_notice_enabled)
    ON notification_preferences TO tripmind_user_api;

CREATE TABLE crm_email_checks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor varchar(120) NOT NULL CHECK (actor ~ '^[A-Za-z0-9_.@-]{1,120}$'),
    category varchar(16) NOT NULL CHECK (category IN ('CUSTOMER_CARE', 'SERVICE_NOTICE')),
    subject varchar(180) NOT NULL,
    body varchar(5200) NOT NULL,
    template_id varchar(32),
    customer_ids uuid[] NOT NULL CHECK (cardinality(customer_ids) BETWEEN 1 AND 20),
    eligible_ids uuid[] NOT NULL CHECK (cardinality(eligible_ids) BETWEEN 1 AND 20 AND eligible_ids <@ customer_ids),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    enqueued_at timestamptz,
    CHECK (expires_at > created_at)
);
COMMENT ON TABLE crm_email_checks IS 'Phiếu CRM bất biến theo actor và nội dung đã duyệt, đồng thời làm khóa idempotency và audit khi enqueue.';
CREATE INDEX crm_email_checks_expiry_idx ON crm_email_checks (expires_at) WHERE enqueued_at IS NULL;
CREATE INDEX crm_email_checks_queued_idx ON crm_email_checks (enqueued_at) WHERE enqueued_at IS NOT NULL;
REVOKE ALL ON crm_email_checks FROM PUBLIC, tripmind_admin_api;
GRANT SELECT, DELETE ON crm_email_checks TO tripmind_user_api;
GRANT INSERT (actor, category, subject, body, template_id, customer_ids, eligible_ids, expires_at),
      UPDATE (enqueued_at) ON crm_email_checks TO tripmind_user_api;

ALTER TABLE email_outbox
    ADD COLUMN crm_check_id uuid REFERENCES crm_email_checks (id) ON DELETE RESTRICT,
    DROP CONSTRAINT email_outbox_event_valid,
    ADD CONSTRAINT email_outbox_event_valid CHECK (event_type IN (
        'EMAIL_VERIFICATION', 'WELCOME', 'PASSWORD_RESET', 'PASSWORD_CHANGED',
        'TRIP_CONFIRMATION', 'TRIP_UPDATED', 'TRIP_CANCELLED', 'TRIP_REMINDER_24H',
        'TRIP_DEPARTURE', 'TRIP_THANK_YOU', 'TRIP_REVIEW_INVITE', 'CRM_MESSAGE'
    )),
    ADD CONSTRAINT email_outbox_crm_reference CHECK ((event_type = 'CRM_MESSAGE') = (crm_check_id IS NOT NULL)),
    DROP CONSTRAINT email_outbox_status_valid,
    ADD CONSTRAINT email_outbox_status_valid CHECK (status IN (
        'PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN'
    ));
GRANT INSERT (crm_check_id) ON email_outbox TO tripmind_user_api;
CREATE UNIQUE INDEX email_outbox_crm_recipient_idx
    ON email_outbox (crm_check_id, account_id) WHERE crm_check_id IS NOT NULL;
CREATE INDEX email_outbox_crm_history_idx ON email_outbox (created_at DESC, id DESC) WHERE crm_check_id IS NOT NULL;

ALTER TABLE email_delivery_attempts
    DROP CONSTRAINT email_delivery_attempt_outcome_valid,
    ADD CONSTRAINT email_delivery_attempt_outcome_valid CHECK (outcome IN (
        'PROCESSING', 'SENT', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'SKIPPED', 'UNKNOWN'
    ));

-- Analytics can count across the owner-scoped RLS table without disclosing individual favorites.
CREATE FUNCTION crm_favorite_total(p_from timestamptz, p_until timestamptz)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog AS $$
    SELECT count(*) FROM tripmind.favorite_places f
    JOIN tripmind.accounts a ON a.id = f.account_id AND a.role = 'USER'
    WHERE f.created_at >= p_from AND f.created_at < p_until;
$$;
REVOKE ALL ON FUNCTION crm_favorite_total(timestamptz, timestamptz) FROM PUBLIC, tripmind_admin_api;
GRANT EXECUTE ON FUNCTION crm_favorite_total(timestamptz, timestamptz) TO tripmind_user_api;

CREATE FUNCTION crm_review_summary(p_account uuid, p_from timestamptz, p_until timestamptz)
RETURNS TABLE (total bigint, approved bigint, pending bigint, rejected bigint, withdrawn bigint, average_rating numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog AS $$
    SELECT count(*), count(*) FILTER (WHERE r.status = 'APPROVED'),
           count(*) FILTER (WHERE r.status = 'PENDING'), count(*) FILTER (WHERE r.status = 'REJECTED'),
           count(*) FILTER (WHERE r.status = 'WITHDRAWN'),
           round(avg(r.rating) FILTER (WHERE r.status = 'APPROVED'), 2)
    FROM tripmind.reviews r
    JOIN tripmind.accounts a ON a.id = r.account_id AND a.role = 'USER'
    WHERE (p_account IS NULL OR r.account_id = p_account)
        AND r.created_at >= p_from AND r.created_at < p_until;
$$;
REVOKE ALL ON FUNCTION crm_review_summary(uuid, timestamptz, timestamptz) FROM PUBLIC, tripmind_admin_api;
GRANT EXECUTE ON FUNCTION crm_review_summary(uuid, timestamptz, timestamptz) TO tripmind_user_api;
