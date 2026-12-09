import { prisma } from '../lib/prisma';

type StockLine = {
  productId: string;
  variantId?: string;
  quantity: number;
};

async function adjustStock(lines: StockLine[], direction: 1 | -1): Promise<void> {
  for (const line of lines) {
    const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (!line.productId || qty === 0) continue;
    await prisma.product.update({
      where: { id: line.productId },
      data: { stock: direction < 0 ? { decrement: qty } : { increment: qty } },
    });
  }
}

export async function deductInventoryForPlacedOrder(lines: StockLine[], _orderId: string): Promise<void> {
  await adjustStock(lines, -1);
}

export async function restoreInventoryForCancelledOrder(lines: StockLine[], _orderId: string): Promise<void> {
  await adjustStock(lines, 1);
}
