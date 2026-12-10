#!/bin/bash
# Deploy PDP color glow + option media switch (api + web + web_lite + admin).
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend/components/product/ProductVariantSelectors.tsx
grep -q 'mediaUrlForOptionSlug' frontend/lib/variants.ts
grep -q 'colorKey:' backend/src/routes/admin/studio.ts
grep -q 'pdp-swatch' frontend-lite/views/product.ejs
grep -q 'data-pdp-options' frontend-lite/public/app.js
grep -q 'productGalleryImages' frontend-lite/src/helpers.js
echo "files ok"

echo "==> Rebuild api + web_lite + admin + web"
"${COMPOSE[@]}" build --pull=false api web_lite admin web
"${COMPOSE[@]}" up -d --no-deps --force-recreate api web_lite admin web

echo "==> Health wait"
sleep 12
"${COMPOSE[@]}" ps api web_lite admin web

echo "==> Smoke storefront PDP + lite"
curl -fsS -o /dev/null -w "live_home:%{http_code}\n" https://bloomingbuy.shop/en || true
curl -fsS -o /dev/null -w "lite_home:%{http_code}\n" https://lite.bloomingbuy.shop/en || true
curl -fsS -o /dev/null -w "admin:%{http_code}\n" https://admin.bloomingbuy.shop/ || true

echo "DONE — ready for manual PDP color/media testing"
