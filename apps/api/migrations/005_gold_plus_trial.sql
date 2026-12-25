ALTER TABLE users ADD COLUMN gold_trial_used_at timestamptz;

ALTER TABLE subscriptions ADD COLUMN trial_end timestamptz;

ALTER TABLE mail_outbox ADD COLUMN reference text;
CREATE UNIQUE INDEX mail_outbox_reference_unique
  ON mail_outbox(reference)
  WHERE reference IS NOT NULL;
