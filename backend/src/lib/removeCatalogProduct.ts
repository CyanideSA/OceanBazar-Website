import { prisma } from './prisma';

export type RemoveCatalogProductResult = {
  mode: 'deleted' | 'hidden';
  id: string;
  orderItems: number;
};

function debugDelete(hypothesisId: string, location: string, message: string, data: Record<string, unknown>) {
}

async function countOrderItems(productId: string): Promise<number> {
  try {
    return await prisma.orderItem.count({ where: { productId } });
  } catch {
    const rows = await prisma.$queryRaw<Array<{ c: number }>>`
      SELECT COUNT(*)::int AS c FROM order_items WHERE product_id = ${productId}
    `;
    return Number(rows?.[0]?.c || 0);
  }
}

async function hideProduct(productId: string, orderItems: number): Promise<RemoveCatalogProductResult> {
  await prisma.product.update({ where: { id: productId }, data: { status: 'deleted' } });
  debugDelete('H2', 'removeCatalogProduct.ts:hide', 'product hidden not hard-deleted', { productId, orderItems });
  try {
    const { enqueueCatalogRemove } = await import('../services/adsCatalogSyncService');
    enqueueCatalogRemove(productId, 'product_hidden');
  } catch { /* non-fatal */ }
  return { mode: 'hidden', id: productId, orderItems };
}

/**
 * Permanently remove a catalog product.
 * Historical orders keep a hidden `deleted` row so order_items FKs stay valid.
 */
export async function removeCatalogProduct(productId: string): Promise<RemoveCatalogProductResult> {
  const existing = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, status: true },
  });
  if (!existing) {
    debugDelete('H3', 'removeCatalogProduct.ts:missing', 'product not found', { productId });
    const err = new Error('Product not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }

  debugDelete('H5', 'removeCatalogProduct.ts:start', 'delete requested', { productId, status: existing.status });

  if (existing.status === 'deleted') {
    const orderItems = await countOrderItems(productId);
    debugDelete('H5', 'removeCatalogProduct.ts:already-deleted', 'already hidden, no-op', { productId, orderItems });
    return { mode: 'hidden', id: productId, orderItems };
  }

  const orderItems = await countOrderItems(productId);
  if (orderItems > 0) {
    debugDelete('H2', 'removeCatalogProduct.ts:has-orders', 'hiding because order items exist', { productId, orderItems });
    return hideProduct(productId, orderItems);
  }

  try {
    await prisma.cartItem.deleteMany({ where: { productId } }).catch(() => undefined);
    await prisma.ticket.updateMany({ where: { productId }, data: { productId: null } }).catch(() => undefined);
    await prisma.$executeRaw`DELETE FROM flash_sale_items WHERE product_id = ${productId}`.catch(() => undefined);
    await prisma.$executeRaw`DELETE FROM product_images WHERE product_id = ${productId}`.catch(() => undefined);
    await prisma.$executeRaw`DELETE FROM inventory_items WHERE product_id = ${productId}`.catch(() => undefined);
    await prisma.product.delete({ where: { id: productId } });
    debugDelete('H1', 'removeCatalogProduct.ts:hard-delete', 'hard delete succeeded', { productId });
    try {
      const { enqueueCatalogRemove } = await import('../services/adsCatalogSyncService');
      enqueueCatalogRemove(productId, 'product_deleted');
    } catch { /* non-fatal */ }
    return { mode: 'deleted', id: productId, orderItems: 0 };
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    debugDelete('H1', 'removeCatalogProduct.ts:hard-delete-err', 'hard delete failed', { productId, code, msg: msg.slice(0, 240) });
    if (code === 'P2003' || /foreign key|violates/i.test(msg)) {
      return hideProduct(productId, orderItems);
    }
    throw err;
  }
}
