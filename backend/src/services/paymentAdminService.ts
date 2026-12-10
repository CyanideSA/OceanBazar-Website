import { prisma } from '../lib/prisma';

import { recordAdminAudit } from '../lib/adminAudit';
import type { Request } from 'express';
import { reversePointsForOrder } from './obPointsService';


export async function refundTransaction(
  req: Request,
  txId: string,
  amount?: number,
  note?: string,
) {
  return prisma.$transaction(async (tx) => {
    const paymentTx = await tx.paymentTransaction.findUnique({ where: { id: txId } });
    if (!paymentTx) {
      throw Object.assign(new Error('Transaction not found'), { status: 404 });
    }

    const refundAmount = amount || Number(paymentTx.amount);
    const updated = await tx.paymentTransaction.update({
      where: { id: paymentTx.id },
      data: {
        status: 'refunded',
        metadata: {
          ...(paymentTx.metadata as object || {}),
          refundNote: note,
          refundAmount,
          refundedAt: new Date().toISOString(),
        },
      },
    });

    await tx.order.update({
      where: { id: paymentTx.orderId },
      data: { paymentStatus: 'refunded' },
    });

    await recordAdminAudit(req, {
      action: 'REFUND_PAYMENT',
      targetType: 'payment_transaction',
      targetId: paymentTx.id,
      details: { amount: refundAmount, note },
    });
    return { updated, orderId: paymentTx.orderId, refundAmount };
  }).then(async ({ updated, orderId, refundAmount }) => {
    let obReverse: Awaited<ReturnType<typeof reversePointsForOrder>> | null = null;
    try {
      obReverse = await reversePointsForOrder(orderId, {
        refundAmount,
        reason: 'payment_refund',
      });
    } catch (err) {
      console.error('[ob-points] reverse on payment refund failed:', (err as Error).message);
    }
    try {
      const { trackEvent } = await import('../middleware/analytics');
      const { sendGa4MeasurementEvent } = await import('../lib/ga4Measurement');
      void trackEvent('refund', { orderId, amount: refundAmount });
      void sendGa4MeasurementEvent({
        name: 'refund',
        params: { transaction_id: orderId, value: refundAmount, currency: 'BDT' },
      });
    } catch { /* non-fatal */ }
    return updated;
  });
}

