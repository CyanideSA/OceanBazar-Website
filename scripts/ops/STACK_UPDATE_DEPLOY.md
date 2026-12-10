# Deploy notes — Stack update (Aug 2026)

Apply these Prisma migrations on the BFF database before restarting API containers:

```bash
cd backend
npx prisma migrate deploy
# or, if you apply SQL manually:
#   20260822043000_trust_badge_catalog
#   20260822050000_user_type_guest
npx prisma generate
```

Then restart:

- `api` (Node BFF) — picks up guest checkout, trust-badge catalog, payment reconcile cron, analytics fixes
- `web` / `web_lite` / `admin` — storefront + CRM UI
- `nginx` — HSTS headers on all HTTPS vhosts

Optional env:

- `PAYMENT_RECONCILE_CRON=false` — disable SSLCommerz reconcile job
- Never set `ADMIN_2FA_ONBOARDING_BYPASS=true` in production

Smoke checks:

1. Mobile home → Browse Categories shows **one** card grid (no pill strip)
2. Empty CRM storefront popups → **no** welcome modal on live
3. Footer legal block centered
4. Admin Analytics loads (or shows partial error, not infinite spinner)
5. Admin → Site Content → Trust badges (product catalog) → Create works
6. New Product wizard empty; Save draft appears under Products Drafts
7. Guest checkout: Login **or** Checkout as guest; policies checkbox required for SSLCommerz; COD ≤ ৳5000
8. Guest appears under Customers → Guest; promo email button works
