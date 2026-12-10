#!/bin/bash
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Clear CMS logo overrides so static v10 assets win (if columns exist)"
docker compose -f docker-compose.yml exec -T postgres \
  psql -U bloomingbuy -d bloomingbuy -c \
  "UPDATE site_settings SET logo_light_url = NULL, logo_dark_url = NULL WHERE id IS NOT NULL;" \
  2>/dev/null || echo "(skip DB clear — optional)"

echo "==> Rebuild web + web_lite + admin"
"${COMPOSE[@]}" build web web_lite admin
"${COMPOSE[@]}" up -d --force-recreate --no-deps web web_lite admin
sleep 12

echo "==> Smoke logos"
curl -sk -o /dev/null -w "brand:%{http_code} size:%{size_download}\n" --resolve bloomingbuy.shop:443:127.0.0.1 "https://bloomingbuy.shop/ob-brand-logo.png?v=11"
curl -sk -o /dev/null -w "footer:%{http_code} size:%{size_download}\n" --resolve bloomingbuy.shop:443:127.0.0.1 "https://bloomingbuy.shop/ob-footer-logo.png?v=11"
curl -sk -o /dev/null -w "admin_brand:%{http_code}\n" --resolve admin.bloomingbuy.shop:443:127.0.0.1 "https://admin.bloomingbuy.shop/ob-brand-logo.png?v=11"
curl -sk -o /dev/null -w "admin_footer:%{http_code}\n" --resolve admin.bloomingbuy.shop:443:127.0.0.1 "https://admin.bloomingbuy.shop/ob-footer-logo.png?v=11"
curl -sk -o /dev/null -w "home:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 "https://bloomingbuy.shop/en"
curl -sk -o /dev/null -w "lite:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 "https://bloomingbuy.shop/lite/en"
echo DONE
