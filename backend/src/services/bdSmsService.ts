import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { getGrowthOpsConfig } from './growthOpsConfigService';
import { normalizeSteadfastPhone } from './steadfastService';
import { logCommunication } from './communicationLogService';

const STORE_URL = (process.env.PUBLIC_STORE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export async function sendBdSms(
  rawPhone: string,
  message: string,
  messageType = 'order_update',
): Promise<{ sent: boolean; provider: string; error?: string }> {
  const cfg = await getGrowthOpsConfig();
  const phone11 = normalizeSteadfastPhone(rawPhone);
  if (!/^01\d{9}$/.test(phone11)) {
    return { sent: false, provider: cfg.sms.provider, error: 'Invalid Bangladesh phone number' };
  }

  const provider = cfg.sms.provider;
  const apiKey = cfg.sms.apiKey;
  const senderId = cfg.sms.senderId || 'BloomingBuy';

  let sent = false;
  let errorMsg: string | undefined;

  try {
    if (!apiKey && provider !== 'twilio') {
      return { sent: false, provider, error: 'SMS API key not configured' };
    }

    if (provider === 'bulksmsbd') {
      const { data } = await axios.get('http://bulksmsbd.net/api/smsapi', {
        params: { api_key: apiKey, type: 'text', number: `88${phone11}`, senderid: senderId, message },
        timeout: 10000,
      });
      const code = Number(data?.response_code ?? data?.code ?? 0);
      sent = code === 202 || String(data || '').includes('202') || data?.success === true;
      if (!sent) errorMsg = typeof data === 'string' ? data : JSON.stringify(data);
    } else if (provider === 'alphasms') {
      const { data } = await axios.post(
        'https://api.sms.net.bd/sendsms',
        { api_key: apiKey, msg: message, to: `88${phone11}`, sender_id: senderId || undefined },
        { timeout: 10000 },
      );
      sent = Number(data?.error) === 0;
      if (!sent) errorMsg = data?.msg || JSON.stringify(data);
    } else if (provider === 'sslwireless') {
      const { data } = await axios.post(
        'https://smsplus.sslwireless.com/api/v3/send-sms',
        { api_token: apiKey, sid: senderId, msisdn: `88${phone11}`, sms: message, csms_id: uuidv4().slice(0, 18) },
        { timeout: 10000 },
      );
      sent = String(data?.status || '').toUpperCase() === 'SUCCESS';
      if (!sent) errorMsg = data?.error_message || JSON.stringify(data);
    } else if (provider === 'custom_http' && cfg.sms.customUrl) {
      const url = cfg.sms.customUrl
        .replace(/\{api_key\}/g, encodeURIComponent(apiKey))
        .replace(/\{sender_id\}/g, encodeURIComponent(senderId))
        .replace(/\{phone\}/g, encodeURIComponent(`88${phone11}`))
        .replace(/\{message\}/g, encodeURIComponent(message));
      const res = await axios.get(url, { timeout: 10000 });
      sent = res.status >= 200 && res.status < 300;
      if (!sent) errorMsg = `HTTP ${res.status}`;
    } else if (provider === 'twilio') {
      const { sendSms } = await import('./smsService');
      sent = await sendSms(`+88${phone11}`, message, messageType);
      if (!sent) errorMsg = 'Twilio SMS not configured or failed';
    }
  } catch (err: any) {
    errorMsg = err?.response?.data?.message || err?.message || 'SMS provider error';
    sent = false;
  }

  try {
    await prisma.sms_logs.create({
      data: {
        id: uuidv4(),
        to_phone: phone11,
        message_type: messageType,
        channel: 'sms',
        status: sent ? 'sent' : 'failed',
        error: errorMsg,
        metadata: { provider },
      },
    });
  } catch { /* non-fatal */ }

  try {
    await logCommunication({
      channel: 'sms',
      direction: 'outbound',
      toAddress: phone11,
      body: message,
      status: sent ? 'sent' : 'failed',
      provider,
      metadata: errorMsg ? { error: errorMsg } : undefined,
    });
  } catch { /* non-fatal */ }

  return { sent, provider, error: errorMsg };
}

export async function notifyCustomerOrderSms(
  event: 'received' | 'shipped' | 'delivered',
  order: {
    phone?: string | null;
    customerName?: string | null;
    orderNumber: string;
    total: number;
    trackingCode?: string | null;
  },
): Promise<void> {
  try {
    if (!order.phone) return;
    const cfg = await getGrowthOpsConfig();
    if (!cfg.sms.enabled) return;
    if (event === 'received' && !cfg.sms.onOrderReceived) return;
    if (event === 'shipped' && !cfg.sms.onOrderShipped) return;
    if (event === 'delivered' && !cfg.sms.onOrderDelivered) return;

    const trackingUrl = order.trackingCode
      ? `${STORE_URL}/bn/track?order=${encodeURIComponent(order.orderNumber)}`
      : `${STORE_URL}/bn/track?order=${encodeURIComponent(order.orderNumber)}`;

    const template = cfg.sms.templates[event];
    const text = interpolate(template, {
      name: (order.customerName || 'Customer').split(' ')[0],
      order_id: order.orderNumber,
      total: Math.round(Number(order.total || 0)),
      tracking_url: trackingUrl,
    });

    await sendBdSms(order.phone, text, `order_${event}`);
  } catch (err) {
    console.warn('[bdSms] notifyCustomerOrderSms failed:', (err as Error)?.message);
  }
}
