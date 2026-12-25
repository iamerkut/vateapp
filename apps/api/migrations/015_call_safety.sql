CREATE TABLE call_safety(
  call_id uuid NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uncomfortable boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(call_id,user_id)
);
CREATE INDEX call_safety_target ON call_safety(target_id,created_at DESC) WHERE uncomfortable;
