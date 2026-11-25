CREATE TABLE members(id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('professional','employer')), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','moreInformation','approved','declined','revoked')), profile jsonb NOT NULL DEFAULT '{}', discoverable boolean NOT NULL DEFAULT false, key_hash text, key_version integer NOT NULL DEFAULT 0);
CREATE TABLE credentials(id uuid PRIMARY KEY, applicant_id uuid NOT NULL REFERENCES members(id), object_key text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE reviews(id uuid PRIMARY KEY, applicant_id uuid REFERENCES members(id), reviewer_id uuid NOT NULL, decision text NOT NULL, reason text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE outbox(id uuid PRIMARY KEY, recipient_id uuid NOT NULL, event text NOT NULL, delivered_at timestamptz, attempts integer DEFAULT 0);
CREATE TABLE credits(member_id uuid PRIMARY KEY REFERENCES members(id), remaining integer NOT NULL CHECK(remaining>=0));
CREATE TABLE payment_events(id text PRIMARY KEY, received_at timestamptz DEFAULT now());
CREATE TABLE jobs(id uuid PRIMARY KEY, employer_id uuid REFERENCES members(id), details jsonb NOT NULL, active boolean DEFAULT true);
CREATE TABLE applications(id uuid PRIMARY KEY, job_id uuid REFERENCES jobs(id), professional_id uuid REFERENCES members(id), stage text DEFAULT 'submitted', UNIQUE(job_id,professional_id));
