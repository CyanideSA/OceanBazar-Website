#!/bin/bash
# Lite Pathao courier quote sync + cross-storefront Google auth via live handoff.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify courier + auth handoff files"
grep -q 'quote-geo' frontend-lite/src/routes/pathao.js
grep -q 'liveGoogleHandoffUrl' frontend-lite/src/routes/auth.js
grep -q 'resolveLiteReturnUrl' frontend/lib/authNext.ts
grep -q 'guestSummaryTotal' frontend-lite/views/checkout-guest.ejs
echo "files ok"

pkill -f 'next build' 2>/dev/null || true

echo "==> Rebuild web + web_lite + api"
"${COMPOSE[@]}" build --pull=false web web_lite api
"${COMPOSE[@]}" up -d --no-deps --force-recreate web web_lite api

sleep 10
"${COMPOSE[@]}" exec -T web_lite node -e "
const fs = require('fs');
const p = fs.readFileSync('src/routes/pathao.js','utf8');
const a = fs.readFileSync('src/routes/auth.js','utf8');
console.log(JSON.stringify({
  hasQuoteGeo: p.includes('quote-geo'),
  hasLiveHandoff: a.includes('liveGoogleHandoffUrl'),
}));
"

"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 3
docker exec bloomingbuy_nginx nginx -s reload || true
docker exec bloomingbuy_bff curl -sf http://127.0.0.1:4000/api/health && echo || true

echo ""
echo "LITE_COURIER_AUTH_DEPLOY_DONE"
