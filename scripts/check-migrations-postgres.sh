#!/usr/bin/env bash
# Applies the Supabase stand-in and every migration to a real PostgreSQL
# server, then loads the sample content, to prove the SQL runs outside the
# in-process demo database. Needs a disposable database:
#   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/nurseacademy_test scripts/check-migrations-postgres.sh
set -euo pipefail
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL to a disposable database}"
cd "$(dirname "$0")/.."
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -q -f db/shim/supabase-shim.sql
for f in supabase/migrations/*.sql; do
  echo "Applying $f"
  psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f"
done
DATABASE_URL="$TEST_DATABASE_URL" npx tsx scripts/seed-sample-content.ts --yes
echo "Migrations and sample content applied cleanly."
