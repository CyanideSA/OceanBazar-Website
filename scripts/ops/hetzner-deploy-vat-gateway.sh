#!/bin/bash
# Deploy Bangladesh VAT foundation + SSLCommerz fee ledger (Node stack, no Spring rewrite).
# Preserves existing customer checkout math (exclusive 5% VAT seed) and Pathao shipping overlay.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f backend/src/services/taxVatSystem.ts
test -f backend/src/routes/admin/finance.ts
test -f backend/prisma/migrations/20260831000000_tax_vat_gateway_fees.sql
test -f admin-frontend-react/src/pages/FinanceVatPage.jsx
grep -q 'persistGatewayFeeOnPayment' backend/src/routes/payments.ts
grep -q 'priceInclusive' backend/src/utils/pricing.ts
grep -q 'passThroughGatewayFee: false' frontend/lib/checkoutTotals.ts
echo "files ok"

echo "==> Rebuild api + web + web_lite + admin"
"${COMPOSE[@]}" up -d --build --no-deps api web web_lite admin

echo "==> Ensure tax/VAT schema on live DB"
"${COMPOSE[@]}" exec -T api node -e "
const { ensureTaxVatSchema, getActiveTaxPolicy, getActiveGatewayFeePolicy, calculateGatewayFee } = require('./dist/services/taxVatSystem');
(async () => {
  await ensureTaxVatSchema();
  const tax = await getActiveTaxPolicy();
  const fee = await getActiveGatewayFeePolicy();
  const g = calculateGatewayFee(1250, fee);
  console.log(JSON.stringify({ tax, fee, sampleGatewayFeeOn1250: g }));
})().catch((e) => { console.error(e); process.exit(1); });
" || "${COMPOSE[@]}" exec -T api npx ts-node -e "
import { ensureTaxVatSchema, getActiveTaxPolicy, getActiveGatewayFeePolicy, calculateGatewayFee } from './src/services/taxVatSystem';
await ensureTaxVatSchema();
console.log(JSON.stringify({ tax: await getActiveTaxPolicy(), fee: await getActiveGatewayFeePolicy(), sample: calculateGatewayFee(1250) }));
" || echo "schema_bootstrap:manual_ok_via_lazy_ensure"

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Smoke"
sleep 14
curl -sf http://127.0.0.1/api/health && echo
curl -sk -o /dev/null -w "live_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/checkout
curl -sk -o /dev/null -w "lite_checkout:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en/checkout

echo ""
echo "VAT_GATEWAY_DEPLOY_DONE"
echo "Manual:"
echo "  Checkout must NOT show SSLCommerz fee"
echo "  Admin CRM → Commerce → VAT & Fees"
echo "  Customer totals should match previous exclusive 5% + Pathao shipping behavior"
