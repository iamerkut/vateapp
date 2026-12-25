-- Cancellation (BGB 312k) and withdrawal (BGB 356a) declarations, accepted without signing in.
CREATE TABLE contract_requests (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('cancel', 'withdraw')),
  name text NOT NULL,
  email text NOT NULL,
  contract text NOT NULL,
  extraordinary boolean NOT NULL DEFAULT false,
  reason text NOT NULL DEFAULT '',
  effective_on date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by uuid REFERENCES users(id)
);
CREATE INDEX contract_requests_status_created ON contract_requests(status, created_at);
-- Which version of the terms the account accepted; NULL for accounts created before this.
ALTER TABLE users ADD COLUMN terms_version text;
