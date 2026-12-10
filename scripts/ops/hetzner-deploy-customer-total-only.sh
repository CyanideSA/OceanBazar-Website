#!/bin/bash
# Customer pays: merchandise + shipping + VAT 7.5% + service fee 1.5 — SSL 2.5% merchant-only.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
grep -q 'passThroughGatewayFee: false' frontend/lib/checkoutTotals.ts
grep -q 'passThroughGatewayFee: false' frontend-lite/src/helpers.js
grep -q 'GST_RATE = 0.075' backend/src/utils/pricing.ts
grep -q 'customer-total' backend/src/routes/orders.ts
echo "files ok"

pkill -f 'next build' 2>/dev/null || true

echo "==> Rebuild api + web_lite + admin"
"${COMPOSE[@]}" build --pull=false api web_lite admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate api web_lite admin

echo "==> Ensure tax schema + SSL pass-through OFF"
sleep 8
"${COMPOSE[@]}" exec -T api node -e "
const { ensureTaxVatSchema, getActiveTaxPolicy, getActiveGatewayFeePolicy, customerFacingPaymentFee } = require('./dist/services/taxVatSystem');
(async () => {
  await ensureTaxVatSchema();
  const tax = await getActiveTaxPolicy();
  const fee = await getActiveGatewayFeePolicy();
  const ssl = customerFacingPaymentFee(1250, 'sslcommerz', fee);
  const cod = customerFacingPaymentFee(1250, 'cod', fee);
  console.log(JSON.stringify({ tax, fee, sslOn1250: ssl, codOn1250: cod }));
})().catch((e) => { console.error(e); process.exit(1); });
"

echo "==> Rebuild web"
if timeout 12m "${COMPOSE[@]}" build --pull=false web; then
  "${COMPOSE[@]}" up -d --no-deps --force-recreate web
fi

"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Smoke"
sleep 10
curl -sf http://127.0.0.1/api/health && echo
curl -sk -o /dev/null -w "live_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/checkout || true
curl -sk -o /dev/null -w "lite_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/checkout || true

echo ""
echo "CUSTOMER_TOTAL_ONLY_DEPLOY_DONE"
