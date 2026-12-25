CREATE TABLE support_tickets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL CHECK (topic IN ('account', 'payment', 'safety', 'technical', 'other')),
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by uuid REFERENCES users(id)
);
CREATE INDEX support_tickets_status_created ON support_tickets(status, created_at);
CREATE INDEX support_tickets_user ON support_tickets(user_id);
