import axios from 'axios';
import { getGrowthOpsConfig } from './growthOpsConfigService';

const ADMIN_BASE = (process.env.ADMIN_URL || 'https://admin.bloomingbuy.shop').replace(/\/$/, '');

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function money(n: unknown): string {
  return `৳${Number(n || 0).toLocaleString('en-BD')}`;
}

export async function sendTelegramMessage(
  htmlText: string,
  opts?: { botToken?: string; chatIds?: string[]; buttonUrl?: string; buttonLabel?: string },
): Promise<{ sent: number; failed: number; errors: string[] }> {
  const cfg = await getGrowthOpsConfig();
  const botToken = (opts?.botToken || cfg.telegram.botToken || '').trim();
  const chatIds = (opts?.chatIds && opts.chatIds.length > 0 ? opts.chatIds : cfg.telegram.chatIds).filter(Boolean);

  if (!botToken || chatIds.length === 0) {
    return { sent: 0, failed: 0, errors: ['Telegram botToken or chatIds not configured'] };
  }

  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const replyMarkup =
    opts?.buttonUrl
      ? { inline_keyboard: [[{ text: opts.buttonLabel || 'Open Order in Admin CRM', url: opts.buttonUrl }]] }
      : undefined;

  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  await Promise.all(
    chatIds.map(async (chatId) => {
      try {
        await axios.post(
          endpoint,
          {
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          },
          { timeout: 8000 },
        );
        sent += 1;
      } catch (err: any) {
        failed += 1;
        const msg = err?.response?.data?.description || err?.message || 'Telegram request failed';
        errors.push(`${chatId}: ${msg}`);
        console.warn('[telegram] send failed:', chatId, msg);
      }
    }),
  );

  return { sent, failed, errors };
}

export interface TelegramOrderAlertInput {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string | null;
  customerAddress?: string | null;
  total: number;
  paymentMethod?: string;
  source?: string;
  items: Array<{ title: string; quantity: number; unitPrice?: number }>;
  fraudVerdict?: 'safe' | 'caution' | 'risky';
  fraudSuccessRate?: number | null;
  reason?: string;
}

export async function notifyTelegramOrderEvent(
  event: 'new_order' | 'payment_confirmed' | 'order_cancelled',
  order: TelegramOrderAlertInput,
): Promise<void> {
  try {
    const cfg = await getGrowthOpsConfig();
    if (!cfg.telegram.enabled || !cfg.telegram.botToken || cfg.telegram.chatIds.length === 0) return;
    if (event === 'new_order' && !cfg.telegram.onNewOrder) return;
    if (event === 'payment_confirmed' && !cfg.telegram.onPayment) return;
    if (event === 'order_cancelled' && !cfg.telegram.onCancelled) return;

    const headerMap = {
      new_order: '🛍️ <b>NEW BLOOMING BUY ORDER</b>',
      payment_confirmed: '💳 <b>PAYMENT CONFIRMED</b>',
      order_cancelled: '❌ <b>ORDER CANCELLED</b>',
    };

    const verdictIcon =
      order.fraudVerdict === 'risky'
        ? '🔴 Risky'
        : order.fraudVerdict === 'caution'
          ? '🟡 Caution'
          : order.fraudVerdict === 'safe'
            ? '🟢 Safe'
            : null;

    const itemLines = (order.items || [])
      .slice(0, 6)
      .map((i) => `• ${esc(i.title)} × <b>${i.quantity}</b>${i.unitPrice ? ` (${money(i.unitPrice)})` : ''}`)
      .join('\n');
    const moreCount = Math.max(0, (order.items || []).length - 6);

    const orderUrl = `${ADMIN_BASE}/orders?id=${encodeURIComponent(order.orderId)}`;
    const lines = [
      headerMap[event],
      '',
      `<b>Order:</b> #${esc(order.orderNumber)}`,
      `<b>Customer:</b> ${esc(order.customerName)}`,
      order.customerPhone ? `<b>Phone:</b> <code>${esc(order.customerPhone)}</code>` : null,
      order.customerAddress ? `<b>Address:</b> ${esc(order.customerAddress)}` : null,
      `<b>Total:</b> <b>${money(order.total)}</b> (${esc((order.paymentMethod || 'COD').toUpperCase())})`,
      order.source ? `<b>Source:</b> ${esc(order.source)}` : null,
      verdictIcon
        ? `<b>Fraud Check:</b> ${verdictIcon}${order.fraudSuccessRate != null ? ` (${order.fraudSuccessRate}% success)` : ''}`
        : null,
      order.reason ? `<b>Reason:</b> ${esc(order.reason)}` : null,
      '',
      '<b>Items:</b>',
      itemLines || '• (see order)',
      moreCount > 0 ? `<i>…and ${moreCount} more item(s)</i>` : null,
      '',
      `🔗 <a href="${esc(orderUrl)}">Open Order in Admin CRM</a>`,
    ].filter((x) => x !== null);

    await sendTelegramMessage(lines.join('\n'), {
      buttonUrl: orderUrl,
      buttonLabel: `Open #${order.orderNumber} in CRM`,
    });
  } catch (err) {
    console.warn('[telegram] notifyTelegramOrderEvent error:', (err as Error)?.message);
  }
}

export async function sendTestTelegramAlert(opts?: { botToken?: string; chatIds?: string[] }) {
  const now = new Date().toLocaleString('en-BD', { timeZone: 'Asia/Dhaka' });
  const html = [
    '✅ <b>Blooming Buy Telegram Alerts Connected!</b>',
    '',
    'Your 100% free real-time order, payment, and cancellation alerts are live.',
    `<i>Time (BST): ${esc(now)}</i>`,
  ].join('\n');
  return sendTelegramMessage(html, {
    botToken: opts?.botToken,
    chatIds: opts?.chatIds,
    buttonUrl: `${ADMIN_BASE}/orders`,
    buttonLabel: 'Open Blooming Buy Admin CRM',
  });
}
