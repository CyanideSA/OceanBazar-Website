# Hetzner ads + catalog go-live (Meta + Google)

Non-destructive runbook for production host **<server-ip>** (`api.bloomingbuy.shop`).  
Do **not** run `fresh-postgres-docker.mjs --yes` or wipe Neon.

## Live targets

| Surface | URL |
|---------|-----|
| Storefront | https://bloomingbuy.shop |
| Admin CRM | https://admin.bloomingbuy.shop |
| API (BFF) | https://api.bloomingbuy.shop |

## What the system does

1. Staff publish/update products in CRM → debounced auto-sync to **Meta Commerce catalog** + **Google Merchant Center** (`/en/product/{id}` links).
2. Nightly backfill cron (`ADS_CATALOG_SYNC_CRON`, default 21:00 UTC) re-pushes the full active catalog.
3. Manual Sync buttons (Meta Suite + Integrations) call the same backfill.
4. Storefront fires Meta Pixel + GA4 (including `view_item` / purchase with real totals).
5. Server CAPI Purchase uses order total + stored `_fbp`/`_fbc`/IP/UA from checkout.
6. Meta Suite schedules FB/IG posts via `META_SCHEDULER`.

Catalog Sales / Advantage+ (Meta) and Shopping / PMax (Google) can be created from **Admin CRM → Intelligence → Advertising** (paused templates + catalog sync) or in Ads Manager. Creative studios still live in the ad platforms.

Flash SKUs advertise **flash `sale_price`**; all other SKUs advertise regular retail. Re-sync is immediate on flash start / item change / end (`customLabel0=flash_sale`).

## Required env (names only)

On `/root/bloomingbuy/.env`:

**Meta:** `META_APP_ID`, `META_APP_SECRET`, `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `META_IG_ID`, `META_CATALOG_ID`, `META_AD_ACCOUNT_ID`, `META_PIXEL_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN`, `META_CAPI_FALLBACK_IP=<server-ip>`, `META_OAUTH_REDIRECT_URI=https://api.bloomingbuy.shop/api/admin/meta/oauth/callback`, `META_OAUTH_ALLOWED_HOSTS=api.bloomingbuy.shop,api.bloomingbuy.shop`, `META_SCHEDULER=true`

**Google:** `GOOGLE_SERVICE_ACCOUNT_JSON`, `GMC_MERCHANT_ID`, `GA4_PROPERTY_ID`, `GSC_SITE_URL`, `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `ADS_CATALOG_SYNC_CRON=true`

Installers (no secret echo):

```bash
cd /root/bloomingbuy
python3 scripts/_fix_meta_commerce_env.py
# token file → scripts/_install_meta_page_token.py
bash scripts/_ensure_capi_fallback_ip.sh
python3 scripts/_hetzner_install_google_env.py   # when SA JSON ready
```

## Meta Business checklist

- [ ] Domain `bloomingbuy.shop` verified in Meta Business Manager
- [ ] Pixel installed (storefront `NEXT_PUBLIC_META_PIXEL_ID`) + Events Manager receiving PageView / Purchase
- [ ] Commerce catalog created; ID in `META_CATALOG_ID` or Meta Suite connect form
- [ ] Catalog linked to Page + ad account
- [ ] Graph permissions: `pages_manage_posts`, `pages_read_engagement`, `instagram_basic`, `instagram_content_publish`, `catalog_management`, `ads_management`
- [ ] Webhook: `GET https://api.bloomingbuy.shop/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=...&hub.challenge=1`
- [ ] OAuth redirect host allowlisted in Meta app + `META_OAUTH_ALLOWED_HOSTS`

## Google checklist

- [ ] Merchant Center claimed domain `bloomingbuy.shop`
- [ ] Service account has Content API access to the Merchant account
- [ ] `GMC_MERCHANT_ID` set; one full sync from Integrations or Meta Suite Sync
- [ ] Link Merchant Center → Google Ads
- [ ] Link GA4 property → Google Ads; import purchase conversion (or AW- tag)
- [ ] Create Shopping or Performance Max campaign in Google Ads

## Deploy (incremental)

```bash
cd /root/bloomingbuy
# sync code (git pull or approved tarball)
docker compose -f docker-compose.yml \
  --profile full --profile production build api web admin
docker compose -f docker-compose.yml \
  --profile full --profile production up -d --force-recreate --no-deps api web admin
docker exec bloomingbuy_nginx nginx -t && docker exec bloomingbuy_nginx nginx -s reload
```

## Smoke

```bash
curl -sf https://api.bloomingbuy.shop/api/health
bash scripts/_probe_meta_prod.sh   # keys SET / EMPTY inside BFF
```

CRM:

1. Meta Suite → confirm Page / IG / Catalog / Pixel / CAPI status
2. Meta Suite → Sync catalog → note `synced/total`
3. Integrations → Google Merchant sync (or same shared backfill)
4. Publish one active product with primary image + retail price → wait ~5s → appears in Meta Catalog + GMC with URL `https://bloomingbuy.shop/en/product/{id}`
5. Storefront HTML contains `fbq` + GA measurement ID
6. Test order: Events Manager Purchase value &gt; 0; GA4 DebugView purchase value &gt; 0

## Staff posting

1. Meta Suite → Schedule post (image/reel/story) with public media URL
2. Confirm `META_SCHEDULER` not `false`; posts flip to `published` within ~60s when due

## After feeds are healthy

1. **Meta Ads Manager** → Catalog Sales / Advantage+ shopping (Bangladesh)
2. **Google Ads** → Shopping or PMax fed by Merchant Center

## Operator checklist (you still do these)

Code is live on Hetzner. Campaigns stay **paused** until you enable them. GTM does not load until you set `NEXT_PUBLIC_GTM_ID`.

### 1. Confirm tracking in CRM

1. Open https://admin.bloomingbuy.shop and sign in as Admin / Super Admin.
2. Left nav → **Intelligence** → **Advertising**.
3. Open **Tracking**. Confirm Pixel `4720635851489079`, GA4 `G-JQC5P2EJW5`, CAPI live, Merchant Center live.
4. Open **Catalog** → **Sync Meta + Google catalogs**. Wait for `synced/total`. Flash SKUs use flash `sale_price`; others use regular retail.

### 2. Create a GTM Web container (required before GTM loads)

1. Open https://tagmanager.google.com → sign in with the BloomingBuy Google account.
2. **Create Account** (or use the existing BloomingBuy account) → **Create Container**.
3. Container name: `BloomingBuy Web`. Target platform: **Web**. Create.
4. Copy the container ID (`GTM-XXXXXXX`) from Admin → **Container Settings**.
5. SSH to the server: `ssh root@<server-ip>`
6. `nano /root/bloomingbuy/.env` → add or set `NEXT_PUBLIC_GTM_ID=GTM-XXXXXXX` → save.
7. Rebuild storefronts so the ID is baked in:
   ```bash
   cd /root/bloomingbuy
   docker compose -f docker-compose.yml --profile full --profile production build web web_lite
   docker compose -f docker-compose.yml --profile full --profile production up -d --force-recreate --no-deps web web_lite
   ```
8. In GTM, add **GA4 Configuration** (Measurement ID `G-JQC5P2EJW5`) and **Meta Pixel** (`4720635851489079`) that fire on `dataLayer` events: `view_item`, `add_to_cart`, `begin_checkout`, `add_payment_info`, `purchase`, `view_promotion`, `view_item_list`, `search`.
9. Map `ecommerce.value` / `ecommerce.transaction_id` / `ecommerce.items` for purchase.
10. **Submit** → **Publish** the GTM workspace.
11. QA one purchase: Events Manager and GA4 DebugView must show **one** Purchase with the order id as event ID. Then tell engineering to remove hardcoded gtag.js + Pixel loaders (Phase E). Until that QA, both stay so you do not lose conversions.

### 3. Link Google Ads ↔ Merchant Center ↔ GA4

1. Open https://ads.google.com → the BloomingBuy Ads account.
2. Tools → **Data manager** → **Google Merchant Center** → link merchant `GMC_MERCHANT_ID` (already on the server).
3. Tools → **Data manager** → **Google Analytics (GA4)** → link property `G-JQC5P2EJW5`.
4. Goals → import **purchase** as a conversion (or use enhanced conversions later).
5. Optional Google Ads API in CRM: create a developer token (Tools → Setup → API Center), then add to `/root/bloomingbuy/.env`:
   `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_CUSTOMER_ID`, `GOOGLE_ADS_REFRESH_TOKEN`. Recreate `api` after saving. Until then, Google campaigns in Advertising stay local notes; launch Shopping/PMax in Google Ads UI.

### 4. Launch Meta catalog ads (Bangladesh)

1. Admin CRM → Advertising → **Campaigns** → template **Always-on catalog** or **Flash collection** → daily budget → **Create paused campaign**.
2. Open the campaign → confirm ads listed (or finish creative in Ads Manager if Meta returned `platformError`).
3. Advertising → campaign row → **Enable** only after catalog sync is healthy.
4. Or in https://adsmanager.facebook.com: **Create** → Sales → **Advantage+ catalog ads** / Catalog sales → catalog BloomingBuy → country **Bangladesh** → landing `https://bloomingbuy.shop/en/products` (always-on) or `https://bloomingbuy.shop/en/flash-deals?sale={FLASH_SALE_ID}` (flash). Use `custom_label_0 = flash_sale` as a product set for flash.
5. Pixel conversion: **Purchase** (event ID = order id). Do not add a second Purchase pixel.

### 5. Launch Google Shopping / Performance Max

1. ads.google.com → **Campaigns** → **New campaign** → Sales → **Performance Max** or Shopping.
2. Feed: the linked Merchant Center account.
3. Location: Bangladesh. Language: English + Bengali as needed.
4. Final URL expansion can stay on; merchant items already use `https://bloomingbuy.shop/en/product/{id}`.
5. For a flash collection, create a listing group / asset group filtered by custom label `flash_sale`.
6. YouTube: in the same PMax campaign, add YouTube assets (logo, 16:9, 9:16, headline). Standalone YouTube campaigns are optional once PMax is live.

### 6. YouTube (Google Ads)

1. In the PMax campaign → **Asset groups** → add YouTube videos from the BloomingBuy channel, or upload under Ads → **YouTube videos**.
2. Or Campaigns → **Demand gen** / Video → YouTube in-stream → conversion = imported GA4 purchase.
3. Final URL: `https://bloomingbuy.shop/en` or the flash landing with UTM `utm_source=youtube&utm_medium=paid&utm_campaign=...`.

### 7. Purchase uniqueness QA (do this once)

1. Place a small test order from an ads landing URL that includes `?utm_source=test&fbclid=test123`.
2. Meta Events Manager → Test events / Overview: **one** Purchase, value = order total, event ID = order id.
3. GA4 → Admin → DebugView (or Realtime): **one** `purchase`, `transaction_id` = order id.
4. Admin → Advertising → Overview: attributed revenue should include that order after refresh.
5. If you see two Purchases, do not spend until Phase E (GTM-only tags) is done.

### 8. Domain / Commerce (if not already done)

1. Meta Business Suite → Brand safety / **Domains** → verify `bloomingbuy.shop`.
2. Commerce Manager → catalog linked to Page + ad account (IDs already on the server).
3. Google Merchant Center → confirm domain claimed and products **Approved**.
