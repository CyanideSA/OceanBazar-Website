#!/bin/bash
# Deploy stack-update roadmap to Hetzner (Neon). Additive migrate only — does not wipe data.
# Run on server after tarball extract:
#   bash scripts/ops/hetzner-deploy-stack-update.sh
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Prisma migrate deploy (trust_badge_catalog + user_type guest)"
"${COMPOSE[@]}" run --rm --no-deps \
  -v "$(pwd)/backend:/app" api sh -c 'npx prisma@5.22.0 migrate deploy'

echo "==> Rebuild api, web, web_lite, admin, nginx"
"${COMPOSE[@]}" up -d --build api web web_lite admin nginx

echo "==> Reload nginx"
sleep 8
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Health"
sleep 15
curl -sf http://127.0.0.1/api/health && echo
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo
curl -sk -o /dev/null -w "en_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "admin:%{http_code}\n" --resolve admin.bloomingbuy.shop:443:127.0.0.1 https://admin.bloomingbuy.shop/
curl -sk -o /dev/null -w "lite:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en

echo "DONE. Test:"
echo "  https://bloomingbuy.shop/en"
echo "  https://bloomingbuy.shop/lite/en"
echo "  https://admin.bloomingbuy.shop/"
echo "  Guest checkout, trust badges create, analytics, New Product empty wizard"
