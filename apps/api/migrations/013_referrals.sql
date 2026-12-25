ALTER TABLE users ADD COLUMN referral_code text UNIQUE;
CREATE TABLE referrals(
  invitee_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  referrer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','rewarded','rejected')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  checked_at timestamptz,
  decided_at timestamptz
);
CREATE INDEX referrals_referrer ON referrals(referrer_id,status,decided_at);
CREATE INDEX referrals_pending ON referrals(checked_at NULLS FIRST) WHERE status='pending';
