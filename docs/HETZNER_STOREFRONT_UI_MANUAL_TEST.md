# Hetzner manual test — storefront UI polish

## Deploy (on server)

```bash
# From your PC (adjust key/host if needed):
# scp storefront-ui-hetzner.tar.gz root@<server-ip>:/tmp/
# scp scripts/ops/hetzner-deploy-storefront-ui.sh root@<server-ip>:/root/bloomingbuy/scripts/ops/

cd /root/bloomingbuy
tar -xzf /tmp/storefront-ui-hetzner.tar.gz
bash scripts/ops/hetzner-deploy-storefront-ui.sh
```

Rebuilds: `api`, `web`, `web_lite`, refreshes nginx, flushes `storefront:settings` Redis keys.

## Manual checklist

| # | Check | URL / where |
|---|--------|-------------|
| 1 | Light theme page wash (blue + soft coral, not flat white) | https://bloomingbuy.shop/en |
| 2 | Dark theme wash (blue/coral on navy) | toggle theme on same page |
| 3 | Lite colorful background | https://bloomingbuy.shop/lite/en |
| 4 | Scroll → trust badges cinema-reveal (near bottom, before testimonials) | homepage |
| 5 | Customer testimonials show (fallback OK if CRM empty) | homepage bottom |
| 6 | Pricing glass tints toward product image color | any PDP |
| 7 | Wishlist button red-ish | PDP |
| 8 | Buy now = logo orange `#F05A22` | PDP |
| 9 | Place order = same orange | https://bloomingbuy.shop/en/checkout |

## Quick API checks

```bash
curl -sf https://api.bloomingbuy.shop/api/health
curl -s https://api.bloomingbuy.shop/api/trust-badges | head -c 400
curl -s https://api.bloomingbuy.shop/api/storefront/settings | head -c 500
```

Expect: health ok; trust catalog ≥1; testimonials length ≥1 after cache flush.
