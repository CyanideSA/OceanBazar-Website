#!/bin/bash
# Deploy storefront UI polish to Hetzner for manual testing.
# Atmosphere (light/dark), trust/testimonials cinema, pricing glass accent,
# wishlist red, Buy now / Place order brand orange.
#
# On server after tarball extract (or with code already synced):
#   bash scripts/ops/hetzner-deploy-storefront-ui.sh
#
# Or from /tmp patch:
#   cd /root/bloomingbuy && tar -xzf /tmp/storefront-ui-hetzner.tar.gz
#   bash scripts/ops/hetzner-deploy-storefront-ui.sh
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend/lib/defaultStorefrontContent.ts
test -f frontend/lib/useImageAccentColor.ts
grep -q "ob-storefront-atmosphere" frontend/app/globals.css
grep -q "ob-btn-brand-orange" frontend/app/globals.css
grep -q "DEFAULT_STOREFRONT_TESTIMONIALS\|usedTestimonialFallback\|Nusrat Rahman" backend/src/routes/storefront.ts frontend/lib/fetchHomeCatalog.ts
grep -q "TrustBadgeStrip" frontend/components/home/HomePageContent.tsx
grep -q "accentRgb" frontend/components/product/PricingBlock.tsx
echo "files ok"

echo "==> Rebuild api + web + web_lite (homepage bakes NEXT_PUBLIC_* at build)"
"${COMPOSE[@]}" up -d --build --no-deps api web web_lite

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 6
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Flush storefront settings Redis cache (testimonials fallback)"
docker exec bloomingbuy_redis redis-cli DEL storefront:settings storefront:settings:v2 >/dev/null || true

echo "==> Health + smoke"
sleep 12
curl -sf http://127.0.0.1/api/health && echo
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo

echo -n "settings testimonials: "
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/storefront/settings \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('testimonials') or []))"

echo -n "trust catalog: "
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/trust-badges \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('badges') or []))"

curl -sk -o /dev/null -w "en_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "lite:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en
curl -sk -o /dev/null -w "checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/checkout

# Homepage markers (trust/testimonials/atmosphere)
HOME=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en)
echo "$HOME" | grep -q "ob-storefront-atmosphere\|ob-cinema-reveal\|BloomingBuy Specials\|Nusrat\|testimonials" \
  && echo "home_markers:ok" || echo "home_markers:check_manually"

echo ""
echo "STOREFRONT_UI_DEPLOY_DONE"
echo "Manual test:"
echo "  https://bloomingbuy.shop/en"
echo "  https://bloomingbuy.shop/lite/en"
echo "  Product page → pricing glass tint, wishlist red, Buy now orange"
echo "  https://bloomingbuy.shop/en/checkout → Place order orange"
echo "  Scroll homepage → trust badges + testimonials cinema reveal"
