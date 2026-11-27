#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${CYNDENTE_RESTORE_AGE_IDENTITY:?Set the backup decryption identity file}"
: "${PGSERVICE:?Set the dedicated PostgreSQL restore service}"
: "${1:?Pass the encrypted archive path}"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
age --decrypt -i "$CYNDENTE_RESTORE_AGE_IDENTITY" "$1" > "$scratch/backup"
# Fail before writing if there are already application tables in the restore target.
test "$(psql -X -At --no-password -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_tables WHERE schemaname='public'")" = 0
pg_restore --dbname="service=$PGSERVICE" --no-password --single-transaction --exit-on-error --no-owner --no-acl "$scratch/backup"
psql -X --no-password -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM accounts; SELECT count(*) FROM credentials; SELECT count(*) FROM subscriptions;"
