#!/bin/bash
set -euo pipefail
cd /root/bloomingbuy
tar -xf /tmp/ob-de-neon.tar
if [ ]; then
  mv.REMOVED
fi
grep -RIl 'docker-compose.neon.yml' scripts docs 2>/dev/null | while read -r f; do
  sed -i 's/ -f docker-compose\.neon\.yml//g; s/ docker-compose\.neon\.yml//g' "$f"
done
if grep -qiE 'neon\.tech|NEON_' .env; then
  echo 'FAIL_NEON_IN_ENV'
  exit 1
fi
echo 'NO_NEON_IN_ENV'
test !
echo 'neon_compose_absent'
grep -E 'DATABASE_URL|DIRECT_URL|JAVA_DATABASE' .env | sed -E 's#(://)([^:@/]+):([^@/]+)@#\1***:***@#'
echo 'HETZNER_DE_NEON_OK'
