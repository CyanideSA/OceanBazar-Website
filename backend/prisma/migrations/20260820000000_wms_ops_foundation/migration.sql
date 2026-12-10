-- Additive WMS / ops columns (Phase 1–4). Non-destructive; safe on live Neon.
-- Do not drop or rename existing order/courier/inventory columns.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS on_hold BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_backorder BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfillment_status VARCHAR(30) NOT NULL DEFAULT 'unreleased';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS ship_by_date TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS assigned_warehouse_id VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_orders_on_hold ON orders (on_hold);
CREATE INDEX IF NOT EXISTS idx_orders_fulfillment_status ON orders (fulfillment_status);
CREATE INDEX IF NOT EXISTS idx_orders_ship_by_date ON orders (ship_by_date);

ALTER TABLE courier_shipments ADD COLUMN IF NOT EXISTS pickup_slot_start TIMESTAMPTZ;
ALTER TABLE courier_shipments ADD COLUMN IF NOT EXISTS pickup_slot_end TIMESTAMPTZ;
ALTER TABLE courier_shipments ADD COLUMN IF NOT EXISTS pickup_notes TEXT;

CREATE TABLE IF NOT EXISTS inventory_lots (
  id VARCHAR(255) PRIMARY KEY,
  inventory_item_id VARCHAR(255) NOT NULL,
  product_id VARCHAR(255) NOT NULL,
  variant_id VARCHAR(255),
  lot_code VARCHAR(100) NOT NULL,
  quantity_on_hand INT NOT NULL DEFAULT 0,
  manufactured_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  mlor_days INT,
  warehouse_id VARCHAR(255),
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_product ON inventory_lots (product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_expires ON inventory_lots (expires_at);
CREATE INDEX IF NOT EXISTS idx_inventory_lots_item ON inventory_lots (inventory_item_id);

CREATE TABLE IF NOT EXISTS pallets (
  id VARCHAR(255) PRIMARY KEY,
  code VARCHAR(100) NOT NULL UNIQUE,
  warehouse_id VARCHAR(255),
  status VARCHAR(30) NOT NULL DEFAULT 'available',
  owner VARCHAR(100),
  last_event VARCHAR(50),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pallets_warehouse ON pallets (warehouse_id);
CREATE INDEX IF NOT EXISTS idx_pallets_status ON pallets (status);

CREATE TABLE IF NOT EXISTS pallet_events (
  id VARCHAR(255) PRIMARY KEY,
  pallet_id VARCHAR(255) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  quantity INT,
  counterparty VARCHAR(255),
  note TEXT,
  actor_id VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pallet_events_pallet ON pallet_events (pallet_id);

CREATE TABLE IF NOT EXISTS edi_documents (
  id VARCHAR(255) PRIMARY KEY,
  doc_type VARCHAR(30) NOT NULL,
  external_ref VARCHAR(255),
  partner VARCHAR(255),
  status VARCHAR(30) NOT NULL DEFAULT 'received',
  payload JSONB,
  ack_payload JSONB,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_edi_documents_status ON edi_documents (status);
CREATE INDEX IF NOT EXISTS idx_edi_documents_type ON edi_documents (doc_type);
