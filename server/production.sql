CREATE TABLE accounts (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE
);
CREATE TABLE signin_challenges (
  digest text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX signin_challenges_account ON signin_challenges(account_id, created_at);
CREATE TABLE sessions (
  digest text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id),
  key_version integer,
  expires_at timestamptz NOT NULL
);
ALTER TABLE credentials ADD COLUMN ciphertext bytea, ADD COLUMN media_type text, ADD COLUMN verified_at timestamptz, ADD COLUMN verified_by uuid;
CREATE UNIQUE INDEX one_credential_per_applicant ON credentials(applicant_id) WHERE ciphertext IS NOT NULL;
ALTER TABLE outbox ADD COLUMN payload bytea, ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN next_attempt_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX outbox_pending ON outbox(next_attempt_at, id) WHERE delivered_at IS NULL AND attempts<10;
CREATE TABLE subscriptions (
  member_id uuid PRIMARY KEY REFERENCES members(id),
  customer_id text UNIQUE,
  subscription_id text UNIQUE,
  checkout_id text,
  plan text,
  paid_until timestamptz
);
CREATE TABLE subscription_usage (
  member_id uuid NOT NULL REFERENCES subscriptions(member_id),
  period_end timestamptz NOT NULL,
  posts integer NOT NULL DEFAULT 0 CHECK(posts >= 0),
  videos integer NOT NULL DEFAULT 0 CHECK(videos >= 0),
  PRIMARY KEY (member_id, period_end)
);
