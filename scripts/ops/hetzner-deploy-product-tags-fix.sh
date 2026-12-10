#!/bin/bash
# Fix admin CRM product tag create (Prisma tag_groups/tags model + camelCase API).
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify fix"
grep -q 'prisma.tag_groups.findMany' backend/src/routes/admin/studio.ts
grep -q 'prisma.tags.create' backend/src/routes/admin/studio.ts
echo "files ok"

pkill -f 'next build' 2>/dev/null || true

echo "==> Rebuild api + admin"
"${COMPOSE[@]}" build --pull=false api admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate api admin

echo "==> Smoke tag API (needs admin token — list groups count via node if tables exist)"
sleep 8
"${COMPOSE[@]}" exec -T api node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const groups = await p.tag_groups.findMany({ include: { tags: true } });
  const tagCount = groups.reduce((n, g) => n + (g.tags?.length || 0), 0);
  console.log(JSON.stringify({ groupCount: groups.length, tagCount, sampleGroup: groups[0]?.name_en || null }));
  await p.\$disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
"

"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 3
docker exec bloomingbuy_nginx nginx -s reload || true

curl -sf http://127.0.0.1/api/health && echo

echo ""
echo "PRODUCT_TAGS_FIX_DEPLOY_DONE"
