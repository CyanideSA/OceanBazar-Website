import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';

/**
 * Keep Product.stock (and variant stock when applicable) aligned with
 * sum(inventory_items.quantity_available) for the product — mirrors Java InventoryService.syncProductStock.
 */
export async function syncProductStock(productId: string, variantId?: string | null): Promise<number> {
  const items = await prisma.inventory_items.findMany({
    where: { product_id: productId },
    select: { quantity_available: true, variant_id: true },
  });
  const totalAvailable = items.reduce((sum, i) => sum + (i.quantity_available || 0), 0);

  await prisma.product.update({
    where: { id: productId },
    data: { stock: totalAvailable },
  }).catch(() => {
    /* product may be Java-owned / missing in Prisma — non-fatal for inventory ledger */
  });

  if (variantId) {
    const variantAvail = items
      .filter((i) => i.variant_id === variantId)
      .reduce((sum, i) => sum + (i.quantity_available || 0), 0);
    // updateMany: no Prisma P2025 spam when inventory still points at a deleted variant id
    await prisma.productVariant.updateMany({
      where: { id: variantId },
      data: { stock: variantAvail },
    });
  } else {
    const byVariant = new Map<string, number>();
    for (const i of items) {
      if (!i.variant_id) continue;
      byVariant.set(i.variant_id, (byVariant.get(i.variant_id) || 0) + (i.quantity_available || 0));
    }
    for (const [vid, qty] of byVariant) {
      await prisma.productVariant.updateMany({
        where: { id: vid },
        data: { stock: qty },
      });
    }
  }

  try {
    const { enqueueCatalogSync } = await import('./adsCatalogSyncService');
    enqueueCatalogSync(productId, 'stock_sync');
  } catch { /* non-fatal */ }

  return totalAvailable;
}

export function inventoryStatusFromQty(onHand: number, reorderPoint: number): string {
  if (onHand <= 0) return 'out_of_stock';
  if (onHand <= reorderPoint) return 'low_stock';
  return 'in_stock';
}

export async function getPrimaryWarehouse(): Promise<{
  id: string;
  name: string;
  code: string | null;
} | null> {
  const primary = await prisma.warehouses.findFirst({
    where: { active: true, is_primary: true },
    orderBy: { updated_at: 'desc' },
  });
  if (primary) return { id: primary.id, name: primary.name, code: primary.code };
  const any = await prisma.warehouses.findFirst({
    where: { active: true },
    orderBy: { name: 'asc' },
  });
  return any ? { id: any.id, name: any.name, code: any.code } : null;
}

type UpsertOpts = {
  productId: string;
  variantId?: string | null;
  quantity: number;
  sku?: string | null;
  note?: string;
  actorId?: string | null;
  actorType?: string;
};

/**
 * Ensure a warehouse ledger row exists and matches catalog quantity.
 * Used when admin sets Product/Variant stock and for one-time backfill.
 */
export async function upsertInventoryFromCatalog(opts: UpsertOpts): Promise<{ id: string; created: boolean }> {
  const qty = Math.max(0, Math.floor(Number(opts.quantity) || 0));
  const variantId = opts.variantId || null;
  const warehouse = await getPrimaryWarehouse();

  const existing = await prisma.inventory_items.findFirst({
    where: {
      product_id: opts.productId,
      ...(variantId
        ? { variant_id: variantId }
        : { variant_id: null }),
      ...(warehouse ? { warehouse_id: warehouse.id } : {}),
    },
    orderBy: { updated_at: 'desc' },
  });

  const row =
    existing
    || await prisma.inventory_items.findFirst({
      where: {
        product_id: opts.productId,
        ...(variantId ? { variant_id: variantId } : { variant_id: null }),
      },
      orderBy: { updated_at: 'desc' },
    });

  if (row) {
    const previous = row.quantity_on_hand;
    if (previous === qty
      && row.warehouse_id === (warehouse?.id ?? row.warehouse_id)
      && (row.sku || null) === (opts.sku ?? row.sku ?? null)) {
      return { id: row.id, created: false };
    }
    const reserved = row.quantity_reserved || 0;
    const updated = await prisma.inventory_items.update({
      where: { id: row.id },
      data: {
        quantity_on_hand: qty,
        quantity_available: Math.max(0, qty - reserved),
        status: inventoryStatusFromQty(qty, row.reorder_point),
        sku: opts.sku ?? row.sku,
        warehouse_id: warehouse?.id ?? row.warehouse_id,
        warehouse_name: warehouse?.name ?? row.warehouse_name,
        updated_at: new Date(),
        ...(qty > previous ? { last_restocked_at: new Date() } : {}),
      },
    });
    if (previous !== qty) {
      await prisma.inventory_transactions.create({
        data: {
          id: uuidv4(),
          inventory_item_id: updated.id,
          product_id: opts.productId,
          variant_id: variantId,
          type: 'set_quantity',
          quantity: Math.abs(qty - previous),
          previous_on_hand: previous,
          new_on_hand: qty,
          note: opts.note || 'Catalog stock sync',
          actor_id: opts.actorId || null,
          actor_type: opts.actorType || 'system',
        },
      });
    }
    return { id: updated.id, created: false };
  }

  const id = uuidv4();
  await prisma.inventory_items.create({
    data: {
      id,
      product_id: opts.productId,
      variant_id: variantId,
      sku: opts.sku || null,
      warehouse_id: warehouse?.id || null,
      warehouse_name: warehouse?.name || null,
      quantity_on_hand: qty,
      quantity_reserved: 0,
      quantity_available: qty,
      reorder_point: 10,
      reorder_quantity: 50,
      status: inventoryStatusFromQty(qty, 10),
      last_restocked_at: qty > 0 ? new Date() : null,
    },
  });
  await prisma.inventory_transactions.create({
    data: {
      id: uuidv4(),
      inventory_item_id: id,
      product_id: opts.productId,
      variant_id: variantId,
      type: 'set_quantity',
      quantity: qty,
      previous_on_hand: 0,
      new_on_hand: qty,
      note: opts.note || 'Catalog stock seed',
      actor_id: opts.actorId || null,
      actor_type: opts.actorType || 'system',
    },
  });
  return { id, created: true };
}

/**
 * Mirror catalog Product/Variant stock into inventory_items at the primary warehouse.
 * Products with active variants get per-variant rows (no product-level row).
 */
export async function mirrorProductCatalogStock(
  productId: string,
  opts?: { actorId?: string | null; note?: string },
): Promise<{ created: number; updated: number }> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      stock: true,
      sku: true,
      variants: { select: { id: true, stock: true, sku: true, isActive: true } },
    },
  });
  if (!product) return { created: 0, updated: 0 };

  const activeVariants = (product.variants || []).filter((v) => v.isActive !== false);
  let created = 0;
  let updated = 0;

  if (activeVariants.length > 0) {
    for (const v of activeVariants) {
      const r = await upsertInventoryFromCatalog({
        productId,
        variantId: v.id,
        quantity: v.stock ?? 0,
        sku: v.sku || product.sku,
        note: opts?.note || 'Catalog variant stock sync',
        actorId: opts?.actorId,
      });
      if (r.created) created += 1;
      else updated += 1;
    }
    await syncProductStock(productId);
    return { created, updated };
  }

  const r = await upsertInventoryFromCatalog({
    productId,
    variantId: null,
    quantity: product.stock ?? 0,
    sku: product.sku,
    note: opts?.note || 'Catalog product stock sync',
    actorId: opts?.actorId,
  });
  return { created: r.created ? 1 : 0, updated: r.created ? 0 : 1 };
}

/** One-shot / admin backfill: seed inventory_items for every product lacking ledger rows. */
export async function backfillInventoryFromCatalog(opts?: {
  actorId?: string | null;
}): Promise<{ productsProcessed: number; created: number; updated: number; skipped: number }> {
  const products = await prisma.product.findMany({
    select: {
      id: true,
      stock: true,
      sku: true,
      variants: { select: { id: true, stock: true, sku: true, isActive: true } },
    },
  });

  let productsProcessed = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const p of products) {
    const activeVariants = (p.variants || []).filter((v) => v.isActive !== false);
    const existing = await prisma.inventory_items.count({ where: { product_id: p.id } });

    if (existing > 0) {
      // Still refresh missing variant rows if any
      if (activeVariants.length > 0) {
        for (const v of activeVariants) {
          const has = await prisma.inventory_items.count({
            where: { product_id: p.id, variant_id: v.id },
          });
          if (has > 0) {
            skipped += 1;
            continue;
          }
          const r = await upsertInventoryFromCatalog({
            productId: p.id,
            variantId: v.id,
            quantity: v.stock ?? 0,
            sku: v.sku || p.sku,
            note: 'Inventory backfill (variant)',
            actorId: opts?.actorId,
          });
          if (r.created) created += 1;
          else updated += 1;
        }
        await syncProductStock(p.id);
      } else {
        skipped += 1;
      }
      productsProcessed += 1;
      continue;
    }

    const r = await mirrorProductCatalogStock(p.id, {
      actorId: opts?.actorId,
      note: 'Inventory backfill from catalog',
    });
    created += r.created;
    updated += r.updated;
    productsProcessed += 1;
  }

  return { productsProcessed, created, updated, skipped };
}

type FulfillLine = { productId: string; variantId?: string | null; quantity: number };

async function pickInventoryItem(productId: string, variantId: string | null, quantity: number) {
  const items = await prisma.inventory_items.findMany({
    where: { product_id: productId },
    orderBy: { updated_at: 'desc' },
  });
  if (!items.length) return null;

  const preferred = variantId
    ? items.filter((i) => i.variant_id === variantId)
    : items.filter((i) => !i.variant_id);

  const pool = preferred.length ? preferred : items;
  return pool.find((i) => (i.quantity_available || 0) >= quantity) || null;
}

/**
 * Deduct warehouse ledger (and sync Product.stock) after an order is placed.
 * Ensures a ledger row exists from catalog stock when missing.
 */
export async function deductInventoryForPlacedOrder(
  lines: FulfillLine[],
  orderId: string,
): Promise<{ linesProcessed: number; inventoryRowsUpdated: number }> {
  let inventoryRowsUpdated = 0;

  for (const line of lines) {
    const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (!line.productId || qty <= 0) continue;

    let item = await pickInventoryItem(line.productId, line.variantId || null, qty);
    if (!item) {
      await mirrorProductCatalogStock(line.productId, { note: `Auto-seed before sale ${orderId}` });
      item = await pickInventoryItem(line.productId, line.variantId || null, qty);
    }

    if (!item) {
      // Last resort: catalog-only decrement (no ledger)
      const product = await prisma.product.findUnique({
        where: { id: line.productId },
        select: { stock: true },
      });
      const stock = product?.stock ?? 0;
      if (stock < qty) {
        throw new Error(`Insufficient stock for product ${line.productId}`);
      }
      await prisma.product.update({
        where: { id: line.productId },
        data: { stock: { decrement: qty } },
      });
      if (line.variantId) {
        await prisma.productVariant.updateMany({
          where: { id: line.variantId },
          data: { stock: { decrement: qty } },
        });
      }
      inventoryRowsUpdated += 1;
      continue;
    }

    if ((item.quantity_available || 0) < qty) {
      throw new Error(`Insufficient stock for product ${line.productId}`);
    }

    const previousOnHand = item.quantity_on_hand;
    const newOnHand = Math.max(0, previousOnHand - qty);
    const reserved = item.quantity_reserved || 0;
    const updated = await prisma.inventory_items.update({
      where: { id: item.id },
      data: {
        quantity_on_hand: newOnHand,
        quantity_available: Math.max(0, newOnHand - reserved),
        status: inventoryStatusFromQty(newOnHand, item.reorder_point),
        updated_at: new Date(),
      },
    });

    await prisma.inventory_transactions.create({
      data: {
        id: uuidv4(),
        inventory_item_id: item.id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        order_id: orderId,
        type: 'sale',
        quantity: -qty,
        previous_on_hand: previousOnHand,
        new_on_hand: newOnHand,
        note: 'Checkout',
        actor_type: 'system',
      },
    });

    await syncProductStock(item.product_id, item.variant_id);
    void updated;
    inventoryRowsUpdated += 1;
  }

  return { linesProcessed: lines.length, inventoryRowsUpdated };
}

/** Restore ledger + Product.stock when an unpaid order is cancelled. */
export async function restoreInventoryForCancelledOrder(
  lines: FulfillLine[],
  orderId: string,
): Promise<void> {
  for (const line of lines) {
    const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (!line.productId || qty <= 0) continue;

    const items = await prisma.inventory_items.findMany({
      where: { product_id: line.productId },
      orderBy: { updated_at: 'desc' },
    });

    const preferred = line.variantId
      ? items.filter((i) => i.variant_id === line.variantId)
      : items.filter((i) => !i.variant_id);
    const item = (preferred.length ? preferred : items)[0] || null;

    if (!item) {
      await prisma.product.update({
        where: { id: line.productId },
        data: { stock: { increment: qty } },
      }).catch(() => {});
      if (line.variantId) {
        await prisma.productVariant.updateMany({
          where: { id: line.variantId },
          data: { stock: { increment: qty } },
        }).catch(() => {});
      }
      continue;
    }

    const previousOnHand = item.quantity_on_hand;
    const newOnHand = previousOnHand + qty;
    const reserved = item.quantity_reserved || 0;
    await prisma.inventory_items.update({
      where: { id: item.id },
      data: {
        quantity_on_hand: newOnHand,
        quantity_available: Math.max(0, newOnHand - reserved),
        status: inventoryStatusFromQty(newOnHand, item.reorder_point),
        last_restocked_at: new Date(),
        updated_at: new Date(),
      },
    });
    await prisma.inventory_transactions.create({
      data: {
        id: uuidv4(),
        inventory_item_id: item.id,
        product_id: item.product_id,
        variant_id: item.variant_id,
        order_id: orderId,
        type: 'restock',
        quantity: qty,
        previous_on_hand: previousOnHand,
        new_on_hand: newOnHand,
        note: 'Order cancelled — stock restored',
        actor_type: 'system',
      },
    });
    await syncProductStock(item.product_id, item.variant_id);
  }
}
