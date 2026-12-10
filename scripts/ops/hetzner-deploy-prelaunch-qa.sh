#!/bin/bash
# Deploy pre-launch QA fixes to Hetzner (Neon). Additive migrate only — does not wipe data.
# Run on the server after this branch is on disk:
#   bash scripts/ops/hetzner-deploy-prelaunch-qa.sh
set -euo pipefail
cd /root/bloomingbuy

echo "==> Prisma migrate deploy (ob_points_rules)"
docker compose -f docker-compose.yml run --rm --no-deps \
  -v "$(pwd)/backend:/app" api sh -c 'npx prisma@5.22.0 migrate deploy'

echo "==> Rebuild api, java_api, web, web_lite, admin"
docker compose -f docker-compose.yml \
  --profile full --profile production up -d --build \
  api java_api web web_lite admin nginx

echo "==> Reload nginx"
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Health"
sleep 20
curl -sf http://127.0.0.1/api/health && echo
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo
curl -sk -o /dev/null -w "en_home:%{http_code} title_check\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "en_products:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/products
echo "Done. Public smoke: npm run ops:smoke:hetzner"
echo "Admin CRM: https://admin.bloomingbuy.shop/ → OB Points → Edit rules"
