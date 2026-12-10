SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TABLE ai_plan_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id uuid NOT NULL,
    requested_by uuid NOT NULL,
    client_request_id uuid NOT NULL,
    base_version bigint NOT NULL,
    input_snapshot jsonb NOT NULL,
    status varchar(12) NOT NULL DEFAULT 'QUEUED',
    provider_code varchar(40),
    error_code varchar(60),
    attempt_count smallint NOT NULL DEFAULT 0,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at timestamptz,
    applied_at timestamptz,
    UNIQUE (trip_id, requested_by, client_request_id),
    UNIQUE (trip_id, id),
    FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES accounts (id) ON DELETE RESTRICT,
    CONSTRAINT ai_plan_requests_status_valid CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
    CONSTRAINT ai_plan_requests_input_object CHECK (jsonb_typeof(input_snapshot) = 'object'),
    CONSTRAINT ai_plan_requests_version_valid CHECK (base_version >= 0 AND attempt_count >= 0),
    CONSTRAINT ai_plan_requests_lease_valid CHECK ((status = 'RUNNING') = (lease_until IS NOT NULL)),
    CONSTRAINT ai_plan_requests_finish_valid CHECK (
        (status IN ('SUCCEEDED', 'FAILED', 'CANCELLED')) = (finished_at IS NOT NULL)
        AND (finished_at IS NULL OR finished_at >= created_at)
    ),
    CONSTRAINT ai_plan_requests_error_valid CHECK ((status = 'FAILED') = (error_code IS NOT NULL)),
    CONSTRAINT ai_plan_requests_apply_valid CHECK (applied_at IS NULL OR (status = 'SUCCEEDED' AND applied_at >= finished_at))
);
COMMENT ON TABLE ai_plan_requests IS 'Yêu cầu AI bất đồng bộ, có snapshot đầu vào tối thiểu và vòng đời rõ ràng.';
CREATE INDEX ai_plan_requests_queue_idx ON ai_plan_requests (created_at, id) WHERE status = 'QUEUED';
CREATE INDEX ai_plan_requests_recovery_idx ON ai_plan_requests (lease_until) WHERE status = 'RUNNING';
CREATE INDEX ai_plan_requests_requester_idx ON ai_plan_requests (requested_by);
CREATE UNIQUE INDEX ai_plan_requests_one_active_idx ON ai_plan_requests (trip_id) WHERE status IN ('QUEUED', 'RUNNING');

CREATE TABLE ai_plan_results (
    request_id uuid PRIMARY KEY,
    proposal jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    FOREIGN KEY (request_id) REFERENCES ai_plan_requests (id) ON DELETE CASCADE,
    CONSTRAINT ai_plan_results_proposal_object CHECK (jsonb_typeof(proposal) = 'object'),
    CONSTRAINT ai_plan_results_expiry_valid CHECK (expires_at > created_at)
);
COMMENT ON TABLE ai_plan_results IS 'Bản đề xuất AI đã chuẩn hóa, dùng tạm trước khi áp dụng.';
CREATE INDEX ai_plan_results_expiry_idx ON ai_plan_results (expires_at);

ALTER TABLE itinerary_activities
    DROP CONSTRAINT itinerary_activities_ai_module_pending,
    ADD CONSTRAINT itinerary_activities_trip_id_ai_request_id_fkey
        FOREIGN KEY (trip_id, ai_request_id) REFERENCES ai_plan_requests (trip_id, id)
        ON DELETE SET NULL (ai_request_id);
