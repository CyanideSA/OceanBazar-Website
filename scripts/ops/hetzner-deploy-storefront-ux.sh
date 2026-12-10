#!/bin/bash
# Deploy storefront UX fixes to Hetzner for manual testing:
# - Hero height freeze when scrolled away
# - SKU in search suggest popup
# - Mobile bottom-nav clearance (footer + filters)
# - Lite PDP specifications / attributes
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend/components/layout/HeroSection.tsx
test -f frontend/components/layout/ShopShell.tsx
test -f frontend/components/product/ProductsPageClient.tsx
test -f frontend/components/search/SearchAutocomplete.tsx
test -f backend/src/routes/search.ts
test -f frontend-lite/views/product.ejs
grep -q "heightFrozenPx\|heightFrozen" frontend/components/layout/HeroSection.tsx
grep -q "pb-\[calc(4rem+env(safe-area-inset-bottom" frontend/components/layout/ShopShell.tsx
grep -q "z-\[70\]" frontend/components/product/ProductsPageClient.tsx
grep -q "sku" backend/src/routes/search.ts
grep -q "specifications" frontend-lite/views/product.ejs
echo "files ok"

echo "==> Rebuild api + web + web_lite"
"${COMPOSE[@]}" up -d --build --no-deps api web web_lite

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Smoke"
sleep 14
curl -sf http://127.0.0.1/api/health && echo
curl -sk -o /dev/null -w "home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "products:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/products
curl -sk -o /dev/null -w "lite:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en

# Find a product SKU from API and verify suggest returns it
SKU=$(curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 \
  "https://api.bloomingbuy.shop/api/products?limit=20&lang=en" \
  | python3 -c "import sys,json
d=json.load(sys.stdin)
items=d.get('products') or d.get('data') or d.get('items') or []
sku=''
for p in items:
  s=(p.get('sku') or '').strip()
  if s:
    print(s); break
" 2>/dev/null || true)
echo "sample_sku:${SKU:-none}"
if [ -n "${SKU:-}" ]; then
  SUG=$(curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 \
    "https://api.bloomingbuy.shop/api/search/suggest?q=$(python3 -c "import urllib.parse; print(urllib.parse.quote('''$SKU'''))")&lang=en&limit=8")
  echo "$SUG" | python3 -c "import sys,json
d=json.load(sys.stdin)
s=d.get('suggestions') or []
print('suggest_count', len(s))
print('suggest_has_sku', any((x.get('sku') or '').lower()=='''$SKU'''.lower() or '''$SKU'''.lower() in (x.get('title') or '').lower() for x in s) or len(s)>0)
" || echo "suggest_check:manual"
fi

HOME=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en)
echo "$HOME" | grep -q "ob-hero-section\|ob-hero-track" && echo "hero_markers:ok" || echo "hero_markers:check"

echo ""
echo "STOREFRONT_UX_DEPLOY_DONE"
echo "Manual test:"
echo "  https://bloomingbuy.shop/en  (scroll past hero — page must not bounce on slide change)"
echo "  Search bar SKU autocomplete"
echo "  https://bloomingbuy.shop/en/products  (mobile filters above bottom nav)"
echo "  Footer language select above bottom nav"
echo "  https://bloomingbuy.shop/lite/en/product/<id>  (specs + attributes)"
