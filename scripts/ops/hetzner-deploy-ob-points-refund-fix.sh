#!/bin/bash
# Deploy OB points refund clawback + return-window hold on Hetzner.
# Run on the server as root:
#   bash /root/bloomingbuy/scripts/ops/hetzner-deploy-ob-points-refund-fix.sh
# Or from laptop after git push:
#   ssh root@SERVER 'bash /root/bloomingbuy/scripts/ops/hetzner-deploy-ob-points-refund-fix.sh'
set -euo pipefail
cd /root/bloomingbuy

REF="${1:-origin/master}"
COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Fetch ${REF}"
git fetch origin
git checkout master
git reset --hard "${REF}"

echo "==> Rebuild BFF (api/bff) — OB points logic lives here"
"${COMPOSE[@]}" build bff
"${COMPOSE[@]}" up -d bff
"${COMPOSE[@]}" up -d --no-deps --force-recreate nginx || true

echo "==> Reload nginx"
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Health"
sleep 6
curl -sf http://127.0.0.1/api/health && echo

echo "==> Dry-run repair of legacy refunded-order OB leaks"
docker cp backend/tmp-ob-points-repair.js bloomingbuy_bff:/tmp/tmp-ob-points-repair.js
docker exec -w /app -e NODE_PATH=/app/node_modules -e DRY_RUN=1 bloomingbuy_bff \
  node /tmp/tmp-ob-points-repair.js | tee /tmp/ob-points-repair-dryrun.json

echo ""
echo "==> Apply repair (idempotent)"
docker exec -w /app -e NODE_PATH=/app/node_modules bloomingbuy_bff \
  node /tmp/tmp-ob-points-repair.js | tee /tmp/ob-points-repair-apply.json

echo "==> Deployed"
git log -1 --oneline
echo "DONE. Manual test:"
echo "  1) Place order → OB shows as pending until 7d after delivery"
echo "  2) Complete admin return refund → earned OB clawed back; redeemed OB restored"
echo "  3) Check /api/ob-points/balance for balance + pendingPoints"
