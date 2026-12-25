ALTER TABLE orders ADD COLUMN withdrawal_consent_at timestamptz;
ALTER TABLE orders ADD COLUMN withdrawal_consent_version text;

ALTER TABLE users ADD COLUMN mfa_secret text;
ALTER TABLE users ADD COLUMN mfa_pending_secret text;
ALTER TABLE users ADD COLUMN mfa_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN mfa_last_step bigint NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN suspension_reason text;

ALTER TABLE auth_tokens DROP CONSTRAINT auth_tokens_purpose_check;
ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_purpose_check
  CHECK(purpose IN ('verify','reset','email'));
ALTER TABLE auth_tokens ADD COLUMN payload text;

ALTER TABLE reports ADD COLUMN resolution_note text;
ALTER TABLE reports ADD COLUMN resolved_by uuid REFERENCES users(id);
ALTER TABLE reports ADD COLUMN resolved_at timestamptz;
CREATE INDEX reports_target ON reports(target_id,created_at DESC);
CREATE INDEX reports_status_created ON reports(status,created_at);

CREATE INDEX calls_ended ON calls(ended_at) WHERE state='ended';
CREATE INDEX audit_log_created ON audit_log(created_at);
CREATE INDEX provider_events_created ON provider_events(created_at);
CREATE INDEX call_invites_created ON call_invites(created_at);
CREATE INDEX call_operations_created ON call_operations(created_at);
