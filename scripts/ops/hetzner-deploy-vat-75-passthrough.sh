#!/bin/bash
# Deploy VAT 7.5% exclusive + SSLCommerz 2.5% customer-visible fee + invoice business data.
# Builds api/admin/web_lite first (critical path), then web separately (can hang on Google Fonts).
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f backend/src/services/taxVatSystem.ts
test -f backend/src/routes/admin/finance.ts
test -f admin-frontend-react/src/pages/FinanceVatPage.jsx
grep -q 'GST_RATE = 0.075' backend/src/utils/pricing.ts
grep -q 'passThroughGatewayFee: true' frontend/lib/checkoutTotals.ts
grep -q 'passThroughGatewayFee: true' frontend-lite/src/helpers.js
grep -q 'legalName' frontend-lite/views/invoice.ejs
grep -q 'paymentProcessingFee' backend/src/routes/orders.ts
echo "files ok"

echo "==> Stop any stuck buildx/next from prior deploy"
pkill -f 'next build' 2>/dev/null || true
docker builder prune -f --filter until=1h >/dev/null 2>&1 || true

echo "==> Rebuild critical path: api + web_lite + admin"
"${COMPOSE[@]}" build --pull=false api web_lite admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate api web_lite admin

echo "==> Ensure tax/VAT schema + upsert 7.5% / pass-through"
sleep 8
"${COMPOSE[@]}" exec -T api node -e "
const { ensureTaxVatSchema, getActiveTaxPolicy, getActiveGatewayFeePolicy, customerFacingPaymentFee } = require('./dist/services/taxVatSystem');
(async () => {
  await ensureTaxVatSchema();
  const tax = await getActiveTaxPolicy();
  const fee = await getActiveGatewayFeePolicy();
  const sample = customerFacingPaymentFee(1250, 'sslcommerz', fee);
  const cod = customerFacingPaymentFee(1250, 'cod', fee);
  console.log(JSON.stringify({ tax, fee, sslOn1250: sample, codOn1250: cod }));
})().catch((e) => { console.error(e); process.exit(1); });
" || echo "schema_bootstrap:check_logs"

echo "==> Rebuild web (may take longer; Google Fonts retries)"
if timeout 12m "${COMPOSE[@]}" build --pull=false web; then
  "${COMPOSE[@]}" up -d --no-deps --force-recreate web
else
  echo "WARN: web image build timed out or failed — lite/api/admin still updated"
fi

echo "==> Refresh nginx"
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
echo "VAT_75_PASSTHROUGH_DEPLOY_DONE"
echo "Manual:"
echo "  Checkout Pay Now: Online payment fee 2.5% in total"
echo "  Checkout COD: no payment fee"
echo "  VAT exclusive 7.5%"
echo "  Admin CRM → Commerce → VAT & Fees"
echo "  Invoice: logo + legal name / address / trade license / TIN"
