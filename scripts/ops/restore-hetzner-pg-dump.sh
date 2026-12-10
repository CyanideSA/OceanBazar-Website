#!/usr/bin/env bash
# Restore Hetzner Postgres dump into local compose postgres (source of truth = Hetzner only).
# Usage (from repo root, Docker running):
#   bash scripts/ops/restore-hetzner-pg-dump.sh [path-to.dump]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
DUMP="${1:-$ROOT/data/db-dumps/bloomingbuy-hetzner-20260913.dump}"
test -f "$DUMP" || { echo "Missing dump: $DUMP"; exit 1; }

COMPOSE=(docker compose -f docker-compose.yml)

echo "==> Ensure local postgres is up"
"${COMPOSE[@]}" up -d postgres
echo "==> Wait healthy"
for i in $(seq 1 60); do
  if "${COMPOSE[@]}" exec -T postgres pg_isready -U bloomingbuy >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
"${COMPOSE[@]}" exec -T postgres pg_isready -U bloomingbuy

echo "==> Recreate empty database bloomingbuy"
"${COMPOSE[@]}" exec -T postgres psql -U bloomingbuy -d postgres -v ON_ERROR_STOP=1 <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'bloomingbuy' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS bloomingbuy;
CREATE DATABASE bloomingbuy OWNER bloomingbuy;
SQL

echo "==> Restore dump"
docker cp "$DUMP" bloomingbuy_postgres:/tmp/restore.dump
"${COMPOSE[@]}" exec -T postgres pg_restore -U bloomingbuy -d bloomingbuy --no-owner --role=bloomingbuy /tmp/restore.dump || true
"${COMPOSE[@]}" exec -T postgres rm -f /tmp/restore.dump

echo "==> Verify"
"${COMPOSE[@]}" exec -T postgres psql -U bloomingbuy -d bloomingbuy -tAc "SELECT 'products='||count(*) FROM products;"
"${COMPOSE[@]}" exec -T postgres psql -U bloomingbuy -d bloomingbuy -tAc "SELECT 'orders='||count(*) FROM orders;"
echo "DONE — local Postgres now mirrors Hetzner dump"
