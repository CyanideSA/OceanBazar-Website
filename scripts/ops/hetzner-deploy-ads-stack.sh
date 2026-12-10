#!/bin/bash
# Deploy ads stack (catalog flash prices, tracking, CRM Advertising) to Hetzner.
# Run on server after code sync:
#   bash scripts/ops/hetzner-deploy-ads-stack.sh
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Rebuild api, web, web_lite, admin"
"${COMPOSE[@]}" build api web web_lite admin
"${COMPOSE[@]}" up -d --force-recreate --no-deps api web web_lite admin

echo "==> Reload nginx"
sleep 8
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Health"
sleep 12
curl -sf http://127.0.0.1/api/health && echo
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo
curl -sk -o /dev/null -w "en_home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en
curl -sk -o /dev/null -w "flash:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/flash-deals
curl -sk -o /dev/null -w "lite:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/lite/en
curl -sk -o /dev/null -w "admin:%{http_code}\n" --resolve admin.bloomingbuy.shop:443:127.0.0.1 https://admin.bloomingbuy.shop/

echo "DONE."
