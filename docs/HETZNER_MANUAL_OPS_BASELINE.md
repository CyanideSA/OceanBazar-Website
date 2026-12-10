# Hetzner manual ops baseline (Phase 0)

Non-destructive readiness for live hosts. **Do not** run `fresh-postgres-docker.mjs --yes` or wipe Neon on production.

## Live targets

| Surface | URL |
|---------|-----|
| Storefront | https://bloomingbuy.shop |
| Admin CRM | https://admin.bloomingbuy.shop |
| API (BFF) | https://api.bloomingbuy.shop |

Server A record (api): `<server-ip>`

## Courier last-mile (do not regress)

BloomingBuy is an **online store only**. Customer delivery is **always** via BD couriers.

| Provider | Still SoT |
|----------|-----------|
| Pathao / Steadfast / Paperfly / RedX | Yes — `/api/admin/delivery/assign` + Book Courier |
| Manual tracking | Yes |

When booking a courier, admin selects a **fulfillment warehouse** (stock location). Order status becomes **shipped** and the customer timeline note is:

`Package received on Warehouse "{code}"`

Admin CRM keeps **Warehouses** under Catalog for master data. Ops Queue / Despatch / WMS Advanced were removed.

## Live smoke snapshot (2026-08-20)

| Check | Result |
|-------|--------|
| `GET https://api.bloomingbuy.shop/api/health` | **200** — `status:ok`, db ok, redis connected |
| Storefront `https://bloomingbuy.shop/en` | **200** (earlier probe) |
| Admin `https://admin.bloomingbuy.shop/` | **200** (earlier probe) |
| Auth smoke | Skipped locally (set `OB_SMOKE_USER` / `OB_SMOKE_PASS`); use `npm run ops:smoke:hetzner` on your machine |

Transient **502** on `/api/health` was observed once earlier the same day; retry succeeded. If it recurs, restart BFF container on the box — do not wipe Neon.

## Deploy WMS code to Hetzner

After this branch is on the server:

```bash
bash scripts/ops/hetzner-deploy-wms-ops.sh
```

Then authenticated smoke:

```bash
export OB_SMOKE_BASE=https://api.bloomingbuy.shop
export OB_SMOKE_USER=…
export OB_SMOKE_PASS=…
npm run ops:smoke:hetzner
```

## Public health (no credentials)

```bash
curl -sf https://api.bloomingbuy.shop/api/health
curl -sI https://bloomingbuy.shop/en | head -3
curl -sI https://admin.bloomingbuy.shop/ | head -3
```

Expected: BFF JSON `{"status":"ok",...}` with `checks.db.ok` and Redis connected; storefront/admin HTTP 200.

## Authenticated smoke (token never printed)

Set credentials via env (do not commit):

```bash
export OB_SMOKE_BASE=https://api.bloomingbuy.shop
export OB_SMOKE_USER=superadmin
export OB_SMOKE_PASS='…'
node scripts/ops/hetzner-ops-smoke.mjs
```

Checks: login → orders → delivery health → inventory → team members → (when WMS flag on) warehouses / ops-queue / fulfillment.

## Manual UAT checklist

### Storefront
- [ ] Browse `/en` catalog
- [ ] Open demo product if seeded
- [ ] Add to cart → checkout (COD or test gateway)
- [ ] Order appears in account / confirmation

### Admin — existing commerce ops (must stay green after every WMS phase)
- [ ] Login (2FA / Emergency Access if required)
- [ ] **Orders**: list, open detail, change status along `pending → confirmed → processing → shipped → delivered` (or cancel/return)
- [ ] **Orders**: Prepare / Packed notes still work
- [ ] **Delivery**: assign courier (Pathao / Steadfast / Paperfly / RedX / Manual), track, cancel
- [ ] **Inventory**: list, adjust qty, set quantity, low-stock view
- [ ] **Returns**: approve path / received-at-warehouse if available
- [ ] **Tickets / chat**: open a query linked to an order

### Admin — WMS extensions (Phases 1–4; feature flag `wms_enabled`)
- [ ] Hold / unhold / backorder ops actions write timeline without breaking customer status
- [ ] Ops exception queue filters (hold, backorder, low stock, delayed ship-by)
- [ ] Warehouses CRUD; inventory row links to warehouse
- [ ] Inventory adjust syncs `Product.stock`
- [ ] Release → pick → pack → courier assign (flag on); unpick/unpack/suspend reverse safely
- [ ] Despatch manifest for a date; packing list / invoice download
- [ ] Pickup slot on courier shipment
- [ ] Lots / shelf-life (Phase 4); pallet + EDI stubs remain disabled unless explicitly enabled

## Baseline freeze (what existed before WMS work)

| Capability | Owner | Notes |
|------------|-------|-------|
| Order CRM + timeline | Node BFF `/api/admin/orders` | Statuses: pending, confirmed, processing, shipped, delivered, cancelled, returned |
| Courier last-mile | `courier_shipments` + delivery admin | Pathao, Steadfast, Paperfly, RedX, Manual |
| Inventory adjust | `/api/admin/inventory` | Dual model risk: `inventory_items` vs `Product.stock` — Phase 1 syncs |
| Returns | `/api/admin/returns` | Warehouse received language |
| Warehouses table | Prisma `warehouses` | Schema only until Phase 1 CRUD |
| Java fulfillment | `410 GONE` | Must stay disabled; WMS is Node-only |

## Debugger contract reminder

Additive schema only · courier_shipments remain last-mile SoT · regression gate = this checklist after each deploy.
