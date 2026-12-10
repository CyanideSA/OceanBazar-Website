#!/bin/bash
# Deploy bugfix patch to Hetzner (master working tree sync + rebuild affected services).
set -euo pipefail
cd /root/bloomingbuy

echo "==> Restore JWT to long-standing compose defaults (sessions were broken by rotated secrets)"
python3 - <<'PY'
from pathlib import Path
p = Path('.env')
text = p.read_text() if p.exists() else ''
defaults = {
  'JWT_ACCESS_SECRET': 'oceanbazar_dev_access_secret_change_in_production_32chars',
  'JWT_REFRESH_SECRET': 'oceanbazar_dev_refresh_secret_change_in_production_32chars',
}
lines = text.splitlines()
seen=set(); out=[]
for line in lines:
  if '=' in line and not line.strip().startswith('#'):
    k=line.split('=',1)[0]
    if k in defaults:
      out.append(f'{k}={defaults[k]}'); seen.add(k); continue
  out.append(line)
for k,v in defaults.items():
  if k not in seen: out.append(f'{k}={v}')
p.write_text('\n'.join(out)+'\n')
print('JWT restored to compose defaults')
PY

# Ensure sandbox flag is true for testing unless explicitly live
if grep -q '^SSLCOMMERZ_MODE=live' .env 2>/dev/null; then
  echo "SSLCOMMERZ_MODE=live (leaving as-is)"
else
  sed -i 's/^SSLCOMMERZ_SANDBOX=.*/SSLCOMMERZ_SANDBOX=true/' .env || echo 'SSLCOMMERZ_SANDBOX=true' >> .env
fi

echo "==> Rebuild + restart api, java_api, web, web_lite, admin"
docker compose -f docker-compose.yml \
  --profile full --profile production up -d --build \
  api java_api web web_lite admin nginx

echo "==> Wait"
sleep 25
docker compose -f docker-compose.yml --profile full --profile production ps
curl -sf http://127.0.0.1:4401/api/health && echo
curl -sk --resolve api.bloomingbuy.shop:443:127.0.0.1 https://api.bloomingbuy.shop/api/health && echo
curl -sk -o /dev/null -w "bn_products:%{http_code}\n" --resolve bloomingbuy.shop:443:127.0.0.1 https://bloomingbuy.shop/bn/products
echo DONE
