#!/bin/bash
# Deploy trust cinema + trustBadge product filter + PDP trust badges.
#   bash scripts/ops/hetzner-deploy-trust-cinema.sh
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify files"
test -f frontend/lib/sessionReveal.ts
grep -q "ob_trust_cinema_v2" frontend/lib/sessionReveal.ts
grep -q "scale(0.88)" frontend/app/globals.css
grep -q "trustBadgeProductIds\|loadProductTrustBadges\|TRUST_BADGE_ATTR" backend/src/routes/products.ts
grep -q "trustBadge:" frontend/components/product/ProductsPageClient.tsx
echo "files ok"

echo "==> Rebuild api + web + web_lite"
"${COMPOSE[@]}" up -d --build --no-deps api web web_lite

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 6
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Flush product + settings caches"
docker exec bloomingbuy_redis redis-cli --scan --pattern 'bff:products:*' | head -200 | xargs -r docker exec -i bloomingbuy_redis redis-cli DEL >/dev/null || true
docker exec bloomingbuy_redis redis-cli --scan --pattern 'bff:product-detail:*' | head -200 | xargs -r docker exec -i bloomingbuy_redis redis-cli DEL >/dev/null || true
docker exec bloomingbuy_redis redis-cli DEL storefront:settings storefront:settings:v2 >/dev/null || true

echo "==> Smoke"
sleep 14
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo

SLUG=$(curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/trust-badges \
  | python3 -c "import sys,json; d=json.load(sys.stdin); b=(d.get('badges') or [{}])[0]; print(b.get('slug') or '')")
echo "sample_slug=$SLUG"
if [ -n "$SLUG" ]; then
  curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 \
    "https://api.bloomingbuy.shop/api/products?limit=50&trustBadge=${SLUG}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print('filtered_count', len(d.get('products') or []), 'total', (d.get('pagination') or {}).get('total'))"
fi

curl -sk -o /dev/null -w "en_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "products_trust:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 \
  "https://bloomingbuy.shop/en/products?trustBadge=${SLUG}"

HOME=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en)
echo "$HOME" | grep -q "ob-cinema-reveal" && echo "cinema_css:ok" || echo "cinema_css:missing"
echo "$HOME" | grep -q "ob_trust_cinema_v2\|data-ob-trust-count\|data-ob-testimonials" && echo "home_trust_markers:ok" || echo "home_trust_markers:check"

echo "TRUST_CINEMA_DEPLOY_DONE"
echo "Test: https://bloomingbuy.shop/en (scroll trust+testimonials)"
echo "Click badge → https://bloomingbuy.shop/en/products?trustBadge=${SLUG}"
echo "PDP should show assigned trust pills when set in admin"
