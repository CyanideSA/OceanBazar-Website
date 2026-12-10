#!/bin/bash
# Apply BloomingBuy BIMI + DMARC enforcement in Cloudflare.
# Requires: CF_API_TOKEN with Zone.DNS Edit on bloomingbuy.shop
set -euo pipefail
ZONE_NAME="${ZONE_NAME:-bloomingbuy.shop}"
TOKEN="${CF_API_TOKEN:?Set CF_API_TOKEN with Zone.DNS Edit}"

DMARC='v=DMARC1; p=quarantine; pct=100; rua=mailto:postmaster@bloomingbuy.shop; ruf=mailto:postmaster@bloomingbuy.shop; fo=1'
BIMI='v=BIMI1; l=https://bloomingbuy.shop/.well-known/bimi/logo.svg; a=;'

auth() { curl -sS -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" "$@"; }

zone_id="$(auth "https://api.cloudflare.com/client/v4/zones?name=${ZONE_NAME}" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["result"][0]["id"] if d.get("success") and d.get("result") else "")')"
if [ -z "$zone_id" ]; then
  echo "Could not resolve Cloudflare zone for ${ZONE_NAME}"
  exit 1
fi
echo "zone ${zone_id}"

upsert_txt() {
  local name="$1"
  local content="$2"
  local rec_id
  rec_id="$(auth "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records?type=TXT&name=${name}" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["result"][0]["id"] if d.get("result") else "")')"
  local body
  body="$(python3 -c "import json; print(json.dumps({'type':'TXT','name':'''$name''','content':'''$content''','ttl':3600}))")"
  if [ -n "$rec_id" ]; then
    echo "update ${name}"
    auth -X PUT "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records/${rec_id}" --data "$body" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("ok" if d.get("success") else d)'
  else
    echo "create ${name}"
    auth -X POST "https://api.cloudflare.com/client/v4/zones/${zone_id}/dns_records" --data "$body" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("ok" if d.get("success") else d)'
  fi
}

upsert_txt "_dmarc.${ZONE_NAME}" "$DMARC"
upsert_txt "default._bimi.${ZONE_NAME}" "$BIMI"
echo DONE
