CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text,
 role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended','deleted')),
 email_verified boolean NOT NULL DEFAULT false, billing_hold boolean NOT NULL DEFAULT false,
 credits integer NOT NULL DEFAULT 0 CHECK(credits>=0), active_call_id uuid,
 profile jsonb NOT NULL DEFAULT '{}', preferences jsonb NOT NULL DEFAULT '{"theme":"light","notifications":true,"reduceMotion":false,"goldAutoExtend":false}',
 matching jsonb NOT NULL DEFAULT '{"language":"Tümü","country":"Tümü"}',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions(token_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),expires_at timestamptz NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE auth_tokens(token_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),purpose text NOT NULL CHECK(purpose IN ('verify','reset')),expires_at timestamptz NOT NULL);
CREATE TABLE mail_outbox(id uuid PRIMARY KEY,recipient text NOT NULL,subject text NOT NULL,body text NOT NULL,sent_at timestamptz,attempts integer NOT NULL DEFAULT 0,next_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE calls(id uuid PRIMARY KEY,member_a uuid NOT NULL REFERENCES users(id),member_b uuid NOT NULL REFERENCES users(id),state text NOT NULL DEFAULT 'connecting' CHECK(state IN ('connecting','active','ended')),ready_a boolean NOT NULL DEFAULT false,ready_b boolean NOT NULL DEFAULT false,started_at timestamptz,expires_at timestamptz,added_minutes integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now(),ended_at timestamptz,end_reason text,close_pending boolean NOT NULL DEFAULT false,close_attempts integer NOT NULL DEFAULT 0,next_close_at timestamptz NOT NULL DEFAULT now(),CHECK(member_a<>member_b));
ALTER TABLE users ADD CONSTRAINT users_active_call_fk FOREIGN KEY(active_call_id) REFERENCES calls(id);
CREATE INDEX calls_expiry ON calls(state,expires_at);
CREATE INDEX calls_cleanup ON calls(close_pending,next_close_at);
CREATE TABLE call_operations(idempotency_key uuid NOT NULL,user_id uuid NOT NULL REFERENCES users(id),call_id uuid NOT NULL REFERENCES calls(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,idempotency_key));
CREATE TABLE wallet_ledger(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),delta integer NOT NULL,balance integer NOT NULL CHECK(balance>=0),kind text NOT NULL,reference text NOT NULL UNIQUE,call_id uuid REFERENCES calls(id),amount_minor integer NOT NULL DEFAULT 0,currency text NOT NULL DEFAULT 'try',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ledger_user ON wallet_ledger(user_id,created_at DESC);
CREATE TABLE orders(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),product_id text NOT NULL,kind text NOT NULL CHECK(kind IN ('credits','gold')),credits integer NOT NULL DEFAULT 0,amount_minor integer NOT NULL,currency text NOT NULL,idempotency_key uuid NOT NULL,checkout_id text UNIQUE,payment_id text,checkout_url text,status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,idempotency_key));
CREATE TABLE subscriptions(id text PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id),customer_id text,status text NOT NULL,paid_until timestamptz NOT NULL DEFAULT '1970-01-01',updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX subscription_user ON subscriptions(user_id);
CREATE TABLE provider_events(id text PRIMARY KEY,provider text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE blocks(user_id uuid NOT NULL REFERENCES users(id),target_id uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,target_id),CHECK(user_id<>target_id));
CREATE TABLE friend_requests(id uuid PRIMARY KEY,from_id uuid NOT NULL REFERENCES users(id),to_id uuid NOT NULL REFERENCES users(id),status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(from_id,to_id),CHECK(from_id<>to_id));
CREATE TABLE friendships(user_a uuid NOT NULL REFERENCES users(id),user_b uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_a,user_b),CHECK(user_a<user_b));
CREATE TABLE ratings(call_id uuid NOT NULL REFERENCES calls(id),user_id uuid NOT NULL REFERENCES users(id),target_id uuid NOT NULL REFERENCES users(id),rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),PRIMARY KEY(call_id,user_id));
CREATE TABLE reports(id uuid PRIMARY KEY,reporter_id uuid NOT NULL REFERENCES users(id),target_id uuid NOT NULL REFERENCES users(id),call_id uuid NOT NULL REFERENCES calls(id),reason text NOT NULL,detail text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'open',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_log(id uuid PRIMARY KEY,actor_id uuid REFERENCES users(id),target_id uuid REFERENCES users(id),action text NOT NULL,details jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE calls ADD COLUMN disconnected_at timestamptz;

ALTER TABLE users ADD COLUMN seeking boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN terms_accepted_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE subscriptions ADD COLUMN last_event_created bigint NOT NULL DEFAULT 0;
