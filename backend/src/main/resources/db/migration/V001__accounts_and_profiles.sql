SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email varchar(254) NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role varchar(12) NOT NULL DEFAULT 'USER',
    status varchar(14) NOT NULL DEFAULT 'ACTIVE',
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT accounts_email_normalized CHECK (email = lower(btrim(email)) AND email <> ''),
    CONSTRAINT accounts_role_valid CHECK (role IN ('USER', 'ADMIN')),
    CONSTRAINT accounts_status_valid CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED'))
);
COMMENT ON TABLE accounts IS 'Danh tính dùng chung cho User và Admin, chứa thông tin xác thực và trạng thái.';

CREATE TABLE user_profiles (
    account_id uuid PRIMARY KEY,
    display_name varchar(100) NOT NULL,
    avatar_url text,
    bio varchar(500),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
);
COMMENT ON TABLE user_profiles IS 'Hồ sơ cá nhân của tài khoản User.';

CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL,
    refresh_token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    CONSTRAINT auth_sessions_hash_size CHECK (octet_length(refresh_token_hash) = 32),
    CONSTRAINT auth_sessions_expiry_valid CHECK (expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at))
);
COMMENT ON TABLE auth_sessions IS 'Phiên đăng nhập có refresh token xoay vòng.';
CREATE INDEX auth_sessions_account_idx ON auth_sessions (account_id);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions (expires_at);

CREATE TABLE password_reset_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL,
    token_hash bytea NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE,
    CONSTRAINT password_reset_tokens_hash_size CHECK (octet_length(token_hash) = 32),
    CONSTRAINT password_reset_tokens_expiry_valid CHECK (expires_at > created_at AND (used_at IS NULL OR used_at >= created_at))
);
COMMENT ON TABLE password_reset_tokens IS 'Digest mã đặt lại mật khẩu một lần.';
CREATE INDEX password_reset_tokens_account_idx ON password_reset_tokens (account_id);
CREATE INDEX password_reset_tokens_expiry_idx ON password_reset_tokens (expires_at);

CREATE TABLE travel_interests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code varchar(40) NOT NULL UNIQUE,
    name varchar(100) NOT NULL,
    is_active boolean NOT NULL DEFAULT true
);
COMMENT ON TABLE travel_interests IS 'Danh mục sở thích dùng cho hồ sơ, chuyến đi và xếp hạng gợi ý.';

CREATE TABLE user_interests (
    account_id uuid NOT NULL,
    interest_id bigint NOT NULL,
    PRIMARY KEY (account_id, interest_id),
    FOREIGN KEY (account_id) REFERENCES user_profiles (account_id) ON DELETE CASCADE,
    FOREIGN KEY (interest_id) REFERENCES travel_interests (id) ON DELETE RESTRICT
);
COMMENT ON TABLE user_interests IS 'Gán sở thích cho hồ sơ.';
CREATE INDEX user_interests_interest_idx ON user_interests (interest_id);

CREATE TABLE admin_audit_logs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL,
    action varchar(60) NOT NULL,
    target_type varchar(40) NOT NULL,
    target_key varchar(120) NOT NULL,
    request_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (actor_id) REFERENCES accounts (id) ON DELETE RESTRICT
);
COMMENT ON TABLE admin_audit_logs IS 'Nhật ký nối thêm cho hành động thay đổi dữ liệu của Admin.';
CREATE INDEX admin_audit_logs_actor_idx ON admin_audit_logs (actor_id, created_at DESC, id);
CREATE INDEX admin_audit_logs_target_idx ON admin_audit_logs (target_type, target_key, created_at DESC, id);
CREATE INDEX admin_audit_logs_date_idx ON admin_audit_logs (created_at DESC, id);

CREATE VIEW admin_user_directory AS
SELECT a.id, p.display_name, a.status, a.created_at
FROM tripmind.accounts a
LEFT JOIN tripmind.user_profiles p ON p.account_id = a.id
WHERE a.role = 'USER';

-- The database operator provisions these group roles before migration.
REVOKE ALL ON SCHEMA tripmind FROM PUBLIC;
GRANT USAGE ON SCHEMA tripmind TO tripmind_user_api, tripmind_admin_api;

GRANT SELECT ON accounts TO tripmind_user_api;
GRANT INSERT (email, password_hash), UPDATE (password_hash, updated_at)
    ON accounts TO tripmind_user_api;
GRANT SELECT, INSERT ON user_profiles TO tripmind_user_api;
GRANT UPDATE (display_name, avatar_url, bio, updated_at) ON user_profiles TO tripmind_user_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_sessions, password_reset_tokens TO tripmind_user_api;
GRANT SELECT, INSERT, DELETE ON user_interests TO tripmind_user_api;
GRANT SELECT ON travel_interests TO tripmind_user_api, tripmind_admin_api;
GRANT SELECT ON admin_user_directory TO tripmind_admin_api;
