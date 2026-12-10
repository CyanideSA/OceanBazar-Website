#!/bin/bash
# Allow all CRM team roles to upload/remove their own profile photo (policy bypass + avatar UX).
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify profile-pic fix files"
grep -q 'isSelfServiceProfileImageRoute' backend/src/middleware/adminPolicy.ts
grep -q "router.post('/profile-image'" backend/src/routes/admin/governance.ts
grep -q 'resolveAdminMediaUrl' admin-frontend-react/src/components/AdminProfileAvatar.jsx
echo "files ok"

pkill -f 'next build' 2>/dev/null || true

echo "==> Rebuild api + admin"
"${COMPOSE[@]}" build --pull=false api admin
"${COMPOSE[@]}" up -d --no-deps --force-recreate api admin

echo "==> Smoke: policy bypass helper present in compiled api"
sleep 8
"${COMPOSE[@]}" exec -T api node -e "
const fs = require('fs');
const src = fs.readFileSync('src/middleware/adminPolicy.ts', 'utf8');
const hasBypass = src.includes('isSelfServiceProfileImageRoute');
const hasGovernanceRoute = src.includes('/governance/profile-image');
console.log(JSON.stringify({ hasBypass, hasGovernanceRoute }));
if (!hasBypass) process.exit(1);
"

"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 3
docker exec bloomingbuy_nginx nginx -s reload || true

curl -sf http://127.0.0.1/api/health && echo

echo ""
echo "PROFILE_PIC_FIX_DEPLOY_DONE"
