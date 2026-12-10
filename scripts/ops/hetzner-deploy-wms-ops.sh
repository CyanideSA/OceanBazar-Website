#!/bin/bash
# Non-destructive WMS migration + rebuild on Hetzner (Neon).
# Does NOT wipe data. Run on the server after pulling this branch:
#   bash scripts/ops/hetzner-deploy-wms-ops.sh
set -euo pipefail
cd /root/bloomingbuy

echo "==> Pull (optional — skip if already updated)"
# git pull --ff-only

echo "==> Prisma migrate deploy (additive WMS)"
docker compose -f docker-compose.yml run --rm --no-deps \
  -v "$(pwd)/backend:/app" api sh -c 'npx prisma@5.22.0 migrate deploy'

echo "==> Rebuild api + admin (WMS UI)"
docker compose -f docker-compose.yml \
  --profile full --profile production up -d --build api admin

echo "==> Reload nginx"
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Health"
sleep 5
curl -sf http://127.0.0.1/api/health && echo
echo "Done. Run: OB_SMOKE_BASE=https://api.bloomingbuy.shop npm run ops:smoke:hetzner"
