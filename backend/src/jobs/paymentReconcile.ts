import { prisma } from '../lib/prisma';
import { appLog } from '../lib/appLog';
import { paymentGatewayFailTotal, paymentReconcileTotal } from '../metrics/prometheus';
import * as ssl from '../services/sslcommerzService';

const STUCK_AGE_MS = 15 * 60 * 1000;
const BATCH_LIMIT = 40;

type Meta = Record<string, unknown>;

function asMeta(raw: unknown): Meta {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Meta) } : {};
}

function purposeFromMetadata(metadata: unknown): 'order_total' | 'delivery_fee' {
  const m = asMeta(metadata);
  return m.purpose === 'delivery_fee' ? 'delivery_fee' : 'order_total';
}

function extractValId(meta: Meta, providerTxId: string | null): string | null {
  const fromMeta = typeof meta.val_id === 'string' ? meta.val_id.trim() : '';
  if (fromMeta) return fromMeta;
  const provider = (providerTxId || '').trim();
  // SSL val_id is typically a long alphanumeric token; skip empty / our own tran_id echo.
  if (provider && provider.length >= 10) return provider;
  return null;
}

async function tryQueryValId(tranId: string): Promise<string | null> {
  try {
    const raw = (await ssl.queryTransactionById(tranId)) as Record<string, unknown>;
    const val = raw?.val_id ?? raw?.valId;
    if (typeof val === 'string' && val.trim()) return val.trim();
    const status = String(raw?.status || '').toUpperCase();
    if (status === 'VALID' || status === 'VALIDATED') {
      const alt = raw?.bank_tran_id || raw?.bankTranId;
      if (typeof alt === 'string' && alt.trim()) return alt.trim();
    }
  } catch (err) {
    appLog('warn', 'payment_reconcile_query_failed', {
      tranId,
      detail: err instanceof Error ? err.message : String(err),
    });
    paymentGatewayFailTotal.inc({ gateway: 'sslcommerz', reason: 'query' });
  }
  return null;
}

async function markNeedsAttention(txId: string, meta: Meta, reason: string): Promise<void> {
  await prisma.paymentTransaction.update({
    where: { id: txId },
    data: {
      metadata: {
        ...meta,
        reconcileStatus: 'needs_attention',
        reconcileReason: reason,
        reconcileAt: new Date().toISOString(),
      },
    },
  });
  paymentReconcileTotal.inc({ result: 'needs_attention' });
  appLog('warn', 'payment_reconcile_needs_attention', { transactionId: txId, reason });
}

async function applyValidatedPaid(
  transactionId: string,
  valId: string,
  meta: Meta,
): Promise<'applied' | 'skipped'> {
  const purpose = purposeFromMetadata(meta);
  const outcome = await prisma.$transaction(async (txn) => {
    const row = await txn.paymentTransaction.findUnique({ where: { id: transactionId } });
    if (!row) return 'skipped' as const;
    if (row.status === 'success') return 'skipped' as const;
    if (row.status === 'refunded' || row.status === 'failed') return 'skipped' as const;

    await txn.paymentTransaction.update({
      where: { id: transactionId },
      data: {
        status: 'success',
        providerTxId: valId,
        metadata: {
          ...meta,
          val_id: valId,
          reconcileStatus: 'validated',
          reconcileAt: new Date().toISOString(),
        },
      },
    });

    if (purpose === 'delivery_fee') {
      await txn.order.update({
        where: { id: row.orderId },
        data: {
          deliveryPaymentStatus: 'paid',
          deliveryFeePaid: row.amount,
        },
      });
      await txn.orderTimeline.create({
        data: {
          orderId: row.orderId,
          status: 'pending',
          note: `Delivery fee reconciled via SSLCommerz (val_id)`,
          actorType: 'system',
        },
      });
    } else {
      await txn.order.update({
        where: { id: row.orderId },
        data: { paymentStatus: 'paid' },
      });
      await txn.orderTimeline.create({
        data: {
          orderId: row.orderId,
          status: 'pending',
          note: 'Payment reconciled via SSLCommerz validate',
          actorType: 'system',
        },
      });
    }
    return 'applied' as const;
  });

  if (outcome === 'applied') {
    paymentReconcileTotal.inc({ result: 'validated' });
    appLog('info', 'payment_reconcile_validated', { transactionId, valId });
  }
  return outcome;
}

export async function runPaymentReconcile(): Promise<{
  scanned: number;
  validated: number;
  attention: number;
}> {
  if (!ssl.isSslConfigured()) {
    return { scanned: 0, validated: 0, attention: 0 };
  }

  const cutoff = new Date(Date.now() - STUCK_AGE_MS);
  const stuck = await prisma.paymentTransaction.findMany({
    where: {
      method: 'sslcommerz',
      status: 'pending',
      createdAt: { lt: cutoff },
    },
    orderBy: { createdAt: 'asc' },
    take: BATCH_LIMIT,
  });

  let validated = 0;
  let attention = 0;

  for (const tx of stuck) {
    const meta = asMeta(tx.metadata);
    if (meta.reconcileStatus === 'needs_attention' && !extractValId(meta, tx.providerTxId)) {
      attention += 1;
      continue;
    }

    let valId = extractValId(meta, tx.providerTxId);
    if (!valId) {
      valId = await tryQueryValId(tx.id);
    }

    if (!valId) {
      await markNeedsAttention(tx.id, meta, 'no_val_id_after_timeout');
      attention += 1;
      continue;
    }

    try {
      const validation = await ssl.validatePayment(valId);
      const amountOk =
        Number.isFinite(Number(validation.amount)) &&
        Math.abs(Number(validation.amount) - Number(tx.amount)) < 0.01;
      const tranOk = !validation.tranId || validation.tranId === tx.id;

      if (!validation.isValid || !amountOk || !tranOk) {
        paymentGatewayFailTotal.inc({ gateway: 'sslcommerz', reason: 'validate_mismatch' });
        await markNeedsAttention(tx.id, { ...meta, val_id: valId }, 'validate_failed');
        attention += 1;
        continue;
      }

      const result = await applyValidatedPaid(tx.id, valId, { ...meta, val_id: valId });
      if (result === 'applied') validated += 1;
    } catch (err) {
      paymentGatewayFailTotal.inc({ gateway: 'sslcommerz', reason: 'validate_error' });
      appLog('error', 'payment_reconcile_validate_error', {
        transactionId: tx.id,
        detail: err instanceof Error ? err.message : String(err),
      });
      await markNeedsAttention(tx.id, { ...meta, val_id: valId }, 'validate_error');
      attention += 1;
    }
  }

  if (stuck.length > 0) {
    appLog('info', 'payment_reconcile_pass', {
      scanned: stuck.length,
      validated,
      attention,
    });
  }

  return { scanned: stuck.length, validated, attention };
}

let running = false;

export function startPaymentReconcileCron(): void {
  if (process.env.PAYMENT_RECONCILE_CRON === 'false') return;
  const intervalMin = Math.max(5, Number(process.env.PAYMENT_RECONCILE_INTERVAL_MIN ?? 7));
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runPaymentReconcile();
    } catch (error) {
      appLog('error', 'payment_reconcile_failed', {
        detail: error instanceof Error ? error.message : String(error),
      });
    } finally {
      running = false;
    }
  };
  void tick();
  setInterval(() => void tick(), intervalMin * 60 * 1000);
  appLog('info', 'payment_reconcile_cron_started', { intervalMin });
}
