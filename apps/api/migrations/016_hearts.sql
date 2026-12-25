-- One voluntary introduction per direction, independent of friendship and emoji reactions.
CREATE TABLE hearts (
  from_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  call_id uuid NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  intro text NOT NULL DEFAULT '' CHECK (char_length(intro) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
);
CREATE INDEX hearts_recipient_idx ON hearts(to_id);
CREATE INDEX hearts_call_idx ON hearts(call_id);
