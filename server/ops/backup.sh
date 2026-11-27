#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${CYNDENTE_BACKUP_DIRECTORY:?Set the dedicated backup directory}"
: "${CYNDENTE_BACKUP_AGE_RECIPIENT:?Set the age encryption public recipient}"
# libpq reads connection details from the dedicated PGSERVICE/PGSERVICEFILE and PGPASSFILE.
: "${PGSERVICE:?Set the dedicated PostgreSQL backup service}"
mkdir -p -- "$CYNDENTE_BACKUP_DIRECTORY"
archive=$(mktemp "$CYNDENTE_BACKUP_DIRECTORY/.cyndente-XXXXXXXX")
trap 'rm -f -- "$archive"' EXIT
pg_dump --format=custom --no-owner --no-acl --no-password |
  age --encrypt -r "$CYNDENTE_BACKUP_AGE_RECIPIENT" > "$archive"
test -s "$archive"
target="$CYNDENTE_BACKUP_DIRECTORY/cyndente-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
ln -- "$archive" "$target"
