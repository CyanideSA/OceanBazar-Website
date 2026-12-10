#!/bin/bash
# Deploy product-edit fix: bulk variant replace + option media thumbnails.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f admin-frontend-react/src/components/products/OptionMediaSelect.jsx
grep -q 'replaceProductVariants' admin-frontend-react/src/lib/api.js
grep -q 'replaceProductVariants' admin-frontend-react/src/components/products/AddProductWizard.jsx
grep -q 'OptionMediaSelect' admin-frontend-react/src/components/products/AddProductWizard.jsx
grep -q "Atomically replace all variants" backend/src/routes/admin/studio.ts
grep -q 'max: 200' backend/src/middleware/rateLimiter.ts
grep -q 'productVariant.updateMany' backend/src/services/inventoryStockSync.ts
echo "files ok"

echo "==> Rebuild api + admin"
"${COMPOSE[@]}" build --pull=false api admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate api admin

echo "==> Wait for api healthy"
sleep 10
"${COMPOSE[@]}" ps api admin

echo "==> Smoke: variants replace route present in dist"
"${COMPOSE[@]}" exec -T api node -e "
const fs = require('fs');
const p = './dist/routes/admin/studio.js';
const s = fs.readFileSync(p, 'utf8');
if (!s.includes('Variants replaced') && !s.includes('variants_replace')) {
  console.error('FAIL: bulk variants route missing from dist');
  process.exit(1);
}
console.log('bulk variants route ok');
"

echo "DONE"
