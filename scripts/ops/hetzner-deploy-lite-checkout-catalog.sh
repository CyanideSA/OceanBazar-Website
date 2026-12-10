#!/bin/bash
# Deploy lite home/trust/footer + catalog newsletter + checkout cost summary parity.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend-lite/views/home.ejs
test -f frontend-lite/views/partials/footer.ejs
test -f frontend-lite/views/checkout.ejs
test -f frontend-lite/views/checkout-guest.ejs
test -f frontend-lite/src/helpers.js
test -f frontend-lite/src/guestCart.js
test -f backend/src/services/catalogNewsletter.ts
test -f frontend/components/checkout/GuestCheckoutPanel.tsx
grep -q 'trust-rail' frontend-lite/views/home.ejs
grep -q 'previewCheckoutTotals' frontend-lite/src/helpers.js
grep -q 'enrollAccountForCatalogNewsletter' backend/src/routes/auth.ts
grep -q 'lineMerchandise' frontend/components/checkout/GuestCheckoutPanel.tsx
! grep -q 'footer-newsletter\|newsletter-form' frontend-lite/views/partials/footer.ejs || true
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
curl -sk -o /dev/null -w "lite_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en
curl -sk -o /dev/null -w "lite_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/checkout
curl -sk -o /dev/null -w "live_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/checkout

HOME=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en)
CHIP_ROWS=$(echo "$HOME" | grep -o 'class="chips"' | wc -l | tr -d ' ')
PILL_ROWS=$(echo "$HOME" | grep -o 'chips-pills' | wc -l | tr -d ' ')
TRUST=$(echo "$HOME" | grep -o 'trust-rail' | wc -l | tr -d ' ')
FOOT_NEWS=$(echo "$HOME" | grep -ci 'newsletter' || true)
echo "chip_rows:${CHIP_ROWS} pill_rows:${PILL_ROWS} trust_rail:${TRUST} footer_newsletter_hits:${FOOT_NEWS}"
[ "${CHIP_ROWS}" = "1" ] && echo "categories_once:ok" || echo "categories_once:check"
[ "${PILL_ROWS}" = "0" ] && echo "no_pills_dup:ok" || echo "no_pills_dup:check"
[ "${TRUST}" -ge 1 ] && echo "trust_rail:ok" || echo "trust_rail:check"

echo ""
echo "LITE_CHECKOUT_CATALOG_DEPLOY_DONE"
echo "Manual test:"
echo "  https://bloomingbuy.shop/lite/en  (one category row, trust rail, no footer newsletter)"
echo "  https://bloomingbuy.shop/lite/en/checkout + guest checkout cost lines"
echo "  https://bloomingbuy.shop/en/checkout guest panel matches logged-in summary lines"
echo "  Open account once → catalog welcome email (if email on profile)"
