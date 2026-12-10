#!/bin/bash
# Deploy PDP custom options, select message, cart image priority, banner carousel.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend/lib/variants.ts
grep -q 'do NOT include' frontend/lib/variants.ts
grep -q 'buildSelectOptionsMessage' frontend/lib/variants.ts
grep -q 'resolveCartLineImage' frontend/lib/variants.ts
grep -q 'INTERVAL_MS = 5000' frontend/components/product/ProductBannerCarousel.tsx
grep -q 'selectedCustom' frontend/components/product/ProductVariantSelectors.tsx
grep -q 'data-pdp-banner-slider' frontend-lite/views/product.ejs
grep -q 'admin Custom axis defaults' frontend-lite/src/helpers.js
grep -q 'resolveCartLineImage' frontend-lite/src/routes/cart.js
grep -q 'resolveLineImage' backend-java/src/main/java/com/bloomingbuy/backend/mapper/CartMapper.java
grep -q 'admin Custom axis defaults to key' backend-java/src/main/java/com/bloomingbuy/backend/utils/VariantLabelUtil.java
echo "files ok"

echo "==> Rebuild java_api + web + web_lite"
"${COMPOSE[@]}" build --pull=false java_api web web_lite
"${COMPOSE[@]}" up -d --no-deps --force-recreate java_api web web_lite

echo "==> Health wait"
sleep 15
"${COMPOSE[@]}" ps java_api web web_lite

echo "==> Smoke"
curl -fsS -o /dev/null -w "live_pdp:%{http_code}\n" https://bloomingbuy.shop/en/product/ED4EBCFA || true
curl -fsS -o /dev/null -w "lite_pdp:%{http_code}\n" https://bloomingbuy.shop/lite/en/product/ED4EBCFA || true
curl -fsS https://bloomingbuy.shop/en/product/ED4EBCFA | grep -oE 'Please select[^<"]{0,80}' | head -3 || true

echo "DONE — ready for manual PDP options / cart image / banner testing"
