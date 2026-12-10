#!/bin/bash
# Fix lite storefront auth (reCAPTCHA, register parity, Google) + checkout meta parity.
set -euo pipefail
cd /root/bloomingbuy

COMPOSE=(docker compose -f docker-compose.yml --profile full --profile production)

echo "==> Verify storefront auth fix files"
grep -q 'recaptchaToken' frontend-lite/src/session.js
grep -q 'register/otp/send' frontend-lite/src/routes/auth.js
grep -q 'obRecaptcha' frontend-lite/public/js/recaptcha-lite.js
grep -q 'customerPaymentFee' frontend-lite/src/helpers.js
echo "files ok"

pkill -f 'next build' 2>/dev/null || true

echo "==> Rebuild web_lite + api (BFF auth unchanged but rebuild for safety)"
"${COMPOSE[@]}" build --pull=false web_lite api
"${COMPOSE[@]}" up -d --no-deps --force-recreate web_lite api

echo "==> Smoke: lite recaptcha + firebase env present"
sleep 8
"${COMPOSE[@]}" exec -T web_lite node -e "
const fs = require('fs');
const hasRecaptcha = fs.existsSync('public/js/recaptcha-lite.js');
const authJs = fs.readFileSync('src/routes/auth.js','utf8');
console.log(JSON.stringify({
  hasRecaptcha,
  hasRegisterOtp: authJs.includes('register/otp/send'),
  recaptchaKeySet: Boolean(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY),
  firebaseKeySet: Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
}));
"

"${COMPOSE[@]}" up -d --force-recreate --no-deps nginx || true
sleep 3
docker exec bloomingbuy_nginx nginx -s reload || true

docker exec bloomingbuy_bff curl -sf http://127.0.0.1:4000/api/health && echo || true

echo ""
echo "STOREFRONT_AUTH_CHECKOUT_DEPLOY_DONE"
