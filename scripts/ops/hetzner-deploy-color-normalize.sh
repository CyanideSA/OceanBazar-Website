#!/bin/bash
set -euo pipefail
cd /root/bloomingbuy
COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify"
grep -q 'resolveOptionCssColor' frontend/lib/optionColor.ts
grep -q 'resolveOptionCssColor' frontend/components/product/ProductVariantSelectors.tsx
grep -q 'createPortal' admin-frontend-react/src/components/products/OptionMediaSelect.jsx
grep -q 'resolveOptionCssColor' frontend-lite/src/helpers.js
echo ok

echo "==> Rebuild web + web_lite + admin"
"${COMPOSE[@]}" build --pull=false web web_lite admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate web web_lite admin

sleep 10
"${COMPOSE[@]}" ps web web_lite admin
curl -fsS -o /dev/null -w "live_pdp:%{http_code}\n" https://bloomingbuy.shop/en/product/ED4EBCFA || true
curl -fsS -o /dev/null -w "lite_pdp:%{http_code}\n" https://bloomingbuy.shop/lite/en/product/ED4EBCFA || true
echo DONE
