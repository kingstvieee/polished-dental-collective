CREATE TABLE IF NOT EXISTS provider_identities (provider text NOT NULL, subject text NOT NULL, member_id uuid NOT NULL UNIQUE, PRIMARY KEY(provider, subject));
