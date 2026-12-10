#!/bin/bash
# Deploy auth login/register wall background to Hetzner.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify key files"
test -f frontend/public/ob-auth-wall.jpg
test -f frontend/components/auth/AuthPageShell.tsx
grep -q "AuthPageShell" frontend/app/[locale]/auth/login/page.tsx
grep -q "AuthPageShell" frontend/app/[locale]/auth/register/page.tsx
echo "files ok"

echo "==> Rebuild web (auth pages + static asset)"
"${COMPOSE[@]}" up -d --build --no-deps web

echo "==> Refresh nginx"
"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 4
docker exec bloomingbuy_nginx nginx -t
docker exec bloomingbuy_nginx nginx -s reload || true

echo "==> Smoke"
sleep 8
curl -sk -o /dev/null -w "login:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/auth/login
curl -sk -o /dev/null -w "register:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/auth/register
curl -sk -o /dev/null -w "auth_wall:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/ob-auth-wall.jpg

LOGIN=$(curl -sk --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/en/auth/login)
echo "$LOGIN" | grep -q "ob-auth-page\|ob-auth-wall" && echo "login_markers:ok" || echo "login_markers:check_manually"

echo ""
echo "AUTH_BG_DEPLOY_DONE"
echo "Manual test:"
echo "  https://bloomingbuy.shop/en/auth/login"
echo "  https://bloomingbuy.shop/en/auth/register"
