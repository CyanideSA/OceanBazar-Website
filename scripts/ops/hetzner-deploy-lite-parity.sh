#!/bin/bash
# Deploy lite storefront parity pack to Hetzner for manual testing.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend-lite/src/routes/catalog.js
test -f frontend-lite/src/routes/auth.js
test -f frontend-lite/src/routes/account.js
test -f frontend-lite/views/forgot-password.ejs
test -f frontend-lite/views/wishlist.ejs
test -f frontend-lite/views/settings.ejs
test -f frontend-lite/views/referral.ejs
grep -q "checkout?guest=1" frontend-lite/src/routes/catalog.js
grep -q "forgot-password" frontend-lite/src/routes/auth.js
grep -q "account/wishlist" frontend-lite/src/routes/account.js
grep -q "relatedProducts" frontend-lite/views/product.ejs
grep -q "adv-filters" frontend-lite/views/products.ejs
grep -q "topBrands" frontend-lite/views/home.ejs
echo "files ok"

echo "==> Rebuild web_lite (+ api if needed for suggest already live)"
"${COMPOSE[@]}" up -d --build --no-deps web_lite

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Smoke"
sleep 10
curl -sk -o /dev/null -w "lite_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en
curl -sk -o /dev/null -w "lite_products:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/products
curl -sk -o /dev/null -w "lite_forgot:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/auth/forgot-password
curl -sk -o /dev/null -w "lite_pdp:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/product/64875D5A

HOME=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en)
echo "$HOME" | grep -q "top-brands\|Top brands\|টপ ব্র্যান্ড\|brand-chip" && echo "top_brands:ok" || echo "top_brands:check"
echo "$HOME" | grep -q "best-rated\|most-sold\|bestRated\|mostSold\|Best rated\|Most sold\|সেরা রেটেড\|সর্বাধিক" && echo "collections:ok" || echo "collections:check"

PDP=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/product/64875D5A)
echo "$PDP" | grep -q "related\|wishlist\|Specifications\|specifications" && echo "pdp_markers:ok" || echo "pdp_markers:check"

PROD=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 "https://bloomingbuy.shop/lite/en/products?trustBadge=bloomingbuy-specials")
echo "$PROD" | grep -q "trustBadge\|Filtered by trust\|filteredByTrust\|adv-filters\|Filters" && echo "filters:ok" || echo "filters:check"

echo ""
echo "LITE_PARITY_DEPLOY_DONE"
echo "Manual test:"
echo "  https://bloomingbuy.shop/lite/en"
echo "  https://bloomingbuy.shop/lite/en/products"
echo "  https://bloomingbuy.shop/lite/en/product/64875D5A"
echo "  https://bloomingbuy.shop/lite/en/auth/forgot-password"
echo "  https://bloomingbuy.shop/lite/en/account (wishlist/settings/referral)"
