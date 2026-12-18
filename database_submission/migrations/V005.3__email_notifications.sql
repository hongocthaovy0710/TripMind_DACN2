SET LOCAL search_path TO tripmind, pg_catalog;

-- Existing accounts remain email-verification-exempt (false) and are not
-- marked verified. New accounts opt into verification in application code.
ALTER TABLE accounts
    ADD COLUMN email_verified_at timestamptz,
    ADD COLUMN email_verification_required boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN accounts.email_verified_at IS 'Thời điểm địa chỉ email được xác minh bằng token một lần.';
COMMENT ON COLUMN accounts.email_verification_required IS 'Bật cho tài khoản đăng ký mới; false giữ nguyên quyền đăng nhập của tài khoản cũ.';

CREATE TABLE email_verification_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    CONSTRAINT email_verification_tokens_hash_size CHECK (octet_length(token_hash) = 32),
    CONSTRAINT email_verification_tokens_expiry_valid CHECK (
        expires_at > created_at AND (used_at IS NULL OR used_at >= created_at)
    )
);
COMMENT ON TABLE email_verification_tokens IS 'Chỉ lưu SHA-256 digest của token xác minh dùng một lần.';
CREATE INDEX email_verification_tokens_account_idx ON email_verification_tokens (account_id);
CREATE INDEX email_verification_tokens_expiry_idx ON email_verification_tokens (expires_at);

CREATE TABLE notification_preferences (
    account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    itinerary_updates_enabled boolean NOT NULL DEFAULT false,
    travel_reminders_enabled boolean NOT NULL DEFAULT false,
    weather_alerts_enabled boolean NOT NULL DEFAULT false,
    review_invites_enabled boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE notification_preferences IS 'Opt-in riêng cho email chăm sóc hành trình; email bảo mật/xác minh không phụ thuộc các cờ này.';

CREATE TABLE email_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    trip_id uuid REFERENCES trips(id) ON DELETE CASCADE,
    event_type varchar(32) NOT NULL,
    dedupe_key varchar(200) NOT NULL UNIQUE,
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    status varchar(12) NOT NULL DEFAULT 'PENDING',
    scheduled_for timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz,
    available_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    attempt_count smallint NOT NULL DEFAULT 0,
    max_attempts smallint NOT NULL DEFAULT 5,
    lease_started_at timestamptz,
    sent_at timestamptz,
    cancelled_at timestamptz,
    last_error_code varchar(80),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT email_outbox_event_valid CHECK (event_type IN (
        'EMAIL_VERIFICATION', 'WELCOME', 'PASSWORD_RESET', 'PASSWORD_CHANGED',
        'TRIP_CONFIRMATION', 'TRIP_UPDATED', 'TRIP_CANCELLED', 'TRIP_REMINDER_24H',
        'TRIP_DEPARTURE', 'TRIP_THANK_YOU', 'TRIP_REVIEW_INVITE'
    )),
    CONSTRAINT email_outbox_status_valid CHECK (status IN (
        'PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED', 'EXPIRED'
    )),
    CONSTRAINT email_outbox_payload_object CHECK (jsonb_typeof(payload) = 'object'),
    CONSTRAINT email_outbox_attempts_valid CHECK (max_attempts BETWEEN 1 AND 10 AND attempt_count BETWEEN 0 AND max_attempts),
    CONSTRAINT email_outbox_expiry_valid CHECK (expires_at IS NULL OR expires_at > scheduled_for),
    CONSTRAINT email_outbox_lease_valid CHECK ((status = 'PROCESSING') = (lease_started_at IS NOT NULL)),
    CONSTRAINT email_outbox_sent_valid CHECK ((status = 'SENT') = (sent_at IS NOT NULL)),
    CONSTRAINT email_outbox_cancelled_valid CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))
);
COMMENT ON TABLE email_outbox IS 'Hàng đợi transactional email bền vững; payload không được chứa token hoặc credential.';
CREATE INDEX email_outbox_due_idx ON email_outbox (available_at, scheduled_for, id) WHERE status = 'PENDING';
CREATE INDEX email_outbox_lease_idx ON email_outbox (lease_started_at, id) WHERE status = 'PROCESSING';
CREATE INDEX email_outbox_account_history_idx ON email_outbox (account_id, created_at DESC, id);
CREATE INDEX email_outbox_trip_schedule_idx ON email_outbox (trip_id, event_type, scheduled_for) WHERE trip_id IS NOT NULL;

CREATE TABLE email_delivery_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    outbox_id uuid NOT NULL REFERENCES email_outbox(id) ON DELETE CASCADE,
    attempt_number smallint NOT NULL,
    started_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at timestamptz,
    outcome varchar(20) NOT NULL DEFAULT 'PROCESSING',
    error_code varchar(80),
    UNIQUE (outbox_id, attempt_number),
    CONSTRAINT email_delivery_attempt_number_valid CHECK (attempt_number > 0),
    CONSTRAINT email_delivery_attempt_outcome_valid CHECK (outcome IN (
        'PROCESSING', 'SENT', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'SKIPPED'
    )),
    CONSTRAINT email_delivery_attempt_completion_valid CHECK (
        (outcome = 'PROCESSING') = (completed_at IS NULL)
    )
);
COMMENT ON TABLE email_delivery_attempts IS 'Lịch sử mỗi lần thử; chỉ lưu mã lỗi đã làm sạch, không lưu nội dung email hoặc token.';
CREATE INDEX email_delivery_attempts_history_idx ON email_delivery_attempts (outbox_id, started_at DESC);

-- Keep grants limited to the backend runtime group. The migration login must
-- already be the authorized owner; this file does not change role attributes.
REVOKE ALL PRIVILEGES ON email_verification_tokens, notification_preferences, email_outbox,
    email_delivery_attempts FROM PUBLIC, tripmind_user_api, tripmind_admin_api;
GRANT INSERT (email, password_hash, email_verification_required), UPDATE (email_verified_at)
    ON accounts TO tripmind_user_api;
GRANT SELECT, INSERT ON email_verification_tokens TO tripmind_user_api;
GRANT UPDATE (used_at) ON email_verification_tokens TO tripmind_user_api;
GRANT SELECT ON notification_preferences TO tripmind_user_api;
GRANT INSERT (account_id, itinerary_updates_enabled, travel_reminders_enabled, weather_alerts_enabled,
    review_invites_enabled) ON notification_preferences TO tripmind_user_api;
GRANT UPDATE (itinerary_updates_enabled, travel_reminders_enabled, weather_alerts_enabled,
    review_invites_enabled, updated_at) ON notification_preferences TO tripmind_user_api;
GRANT SELECT ON email_outbox TO tripmind_user_api;
GRANT INSERT (account_id, trip_id, event_type, dedupe_key, payload, scheduled_for, expires_at, available_at)
    ON email_outbox TO tripmind_user_api;
GRANT UPDATE (status, scheduled_for, expires_at, available_at, attempt_count, lease_started_at,
    sent_at, cancelled_at, last_error_code, updated_at) ON email_outbox TO tripmind_user_api;
GRANT SELECT ON email_delivery_attempts TO tripmind_user_api;
GRANT INSERT (outbox_id, attempt_number) ON email_delivery_attempts TO tripmind_user_api;
GRANT UPDATE (completed_at, outcome, error_code) ON email_delivery_attempts TO tripmind_user_api;
