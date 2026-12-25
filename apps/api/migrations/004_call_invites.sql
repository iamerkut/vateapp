CREATE TABLE call_invites (
  id uuid PRIMARY KEY,
  from_id uuid NOT NULL REFERENCES users(id),
  to_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','accepted','declined','cancelled','expired')),
  call_id uuid REFERENCES calls(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  CHECK(from_id <> to_id)
);

CREATE UNIQUE INDEX call_invites_pending_pair
  ON call_invites ((LEAST(from_id,to_id)), (GREATEST(from_id,to_id)))
  WHERE status = 'pending';

CREATE INDEX call_invites_participants
  ON call_invites (status, expires_at, from_id, to_id);
