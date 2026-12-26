import nodemailer from 'nodemailer';
import { prisma } from '../lib/prisma';

import { v4 as uuidv4 } from 'uuid';
import { logCommunication, resolveCustomerIdByEmail } from './communicationLogService';

export function brevoSmtpConfig() {
  const user = (process.env.BREVO_SMTP_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.BREVO_SMTP_PASS || process.env.SMTP_PASS || '').trim();
  const host = (process.env.SMTP_HOST || 'smtp-relay.brevo.com').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  return { user, pass, host, port, secure: port === 465 };
}

const smtp = brevoSmtpConfig();
const transporter = nodemailer.createTransport({
  host: smtp.host,
  port: smtp.port,
  secure: smtp.secure,
  auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
});

// ─── Brand & sender identity (Blooming Buy only — no OceanBazar / no M365) ──

const RAW_CLIENT = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').trim().replace(/\/$/, '');
export const CLIENT_URL = RAW_CLIENT.includes('oceanbazar') || RAW_CLIENT.includes('localhost')
  ? 'https://bloomingbuy.shop'
  : RAW_CLIENT;

const RAW_ADMIN = (process.env.ADMIN_URL || 'https://admin.bloomingbuy.shop').trim().replace(/\/$/, '');
export const ADMIN_PORTAL_URL = RAW_ADMIN.includes('oceanbazar') || RAW_ADMIN.includes('localhost')
  ? 'https://admin.bloomingbuy.shop'
  : RAW_ADMIN;

/** Outgoing-only automated system address (no incoming mail). */
export const SYSTEM_EMAIL = 'no-reply@bloomingbuy.shop';
export const SYSTEM_FROM = `Blooming Buy <${SYSTEM_EMAIL}>`;

/** Two-way customer & support contact address (incoming + outgoing). */
export const CONTACT_EMAIL = 'contact@bloomingbuy.shop';
export const CONTACT_FROM = `Blooming Buy <${CONTACT_EMAIL}>`;

/** Two-way executive administration, team onboarding & B2B operations address (incoming + outgoing). */
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@bloomingbuy.shop').trim() || 'admin@bloomingbuy.shop';
export const ADMIN_FROM = `Blooming Buy Admin <${ADMIN_EMAIL}>`;

/** Backward-compatible exports used by other backend modules (phone is never rendered in emails). */
export const SUPPORT_EMAIL = CONTACT_EMAIL;
export const SUPPORT_PHONE = process.env.SUPPORT_PHONE || '';

const EMAIL_LOGO_URL =
  process.env.EMAIL_LOGO_URL && !process.env.EMAIL_LOGO_URL.includes('oceanbazar')
    ? process.env.EMAIL_LOGO_URL
    : `${CLIENT_URL}/brand/blooming-buy-logo-480.png`;

// Design tokens from DESIGN.md
const BG_IVORY = '#FAF8F4';
const INK_PLUM = '#4B004B';
const INK_BODY = '#2D1F36';
const INK_MUTED = '#6E5A7A';
const ACTION_MAGENTA = '#830283';
const ACCENT_GOLD = '#C9A86A';
const BORDER_WARM = '#E8DCC8';
const SURFACE_TINT = '#FBF7F0';

function escapeHtml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function logEmail(
  to: string,
  subject: string,
  template: string,
  status: string,
  provider: string,
  fromAddress?: string,
  error?: string,
) {
  try {
    await prisma.email_logs.create({
      data: { id: uuidv4(), to_address: to, subject, template, status, error, metadata: { provider, from: fromAddress } },
    });
  } catch { /* non-fatal */ }

  const customerId = await resolveCustomerIdByEmail(to);
  await logCommunication({
    customerId,
    channel: 'email',
    direction: 'outbound',
    subject,
    toAddress: to,
    fromAddress: fromAddress || SYSTEM_FROM,
    status,
    provider,
    refType: 'email_template',
    refId: template,
    metadata: error ? { error } : undefined,
  });
}

/**
 * Sends a transactional or support email via Brevo SMTP.
 * System emails default to `Blooming Buy <no-reply@bloomingbuy.shop>` (outgoing only).
 */
export async function sendMail(
  to: string,
  subject: string,
  html: string,
  template: string,
  options?: { from?: string; replyTo?: string; cc?: string; bcc?: string; skipLog?: boolean },
): Promise<boolean> {
  const devOnly = process.env.OTP_TERMINAL_ONLY === 'true';
  const cfg = brevoSmtpConfig();
  const smtpAvailable = Boolean(cfg.user && cfg.pass);
  const from = (options?.from && !options.from.includes('oceanbazar') ? options.from : SYSTEM_FROM).trim();

  if (devOnly || !smtpAvailable) {
    console.log(`[email] (DEV/Brevo unconfigured) From: ${from}, To: ${to}, Subject: ${subject}`);
    if (!options?.skipLog) {
      await logEmail(to, subject, template, 'dev_logged', 'brevo_smtp', from);
    }
    return true;
  }

  try {
    await transporter.sendMail({
      from,
      to,
      subject,
      html,
      ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
      ...(options?.cc ? { cc: options.cc } : {}),
      ...(options?.bcc ? { bcc: options.bcc } : {}),
    });
    if (!options?.skipLog) {
      await logEmail(to, subject, template, 'sent', 'brevo_smtp', from);
    }
    return true;
  } catch (err: any) {
    console.error('[email] Brevo SMTP send failed:', err.message);
    if (!options?.skipLog) {
      await logEmail(to, subject, template, 'failed', 'brevo_smtp', from, err.message);
    }
    return false;
  }
}

// ─── Shared high-conversion luxury layout ───────────────────────────────────

export function emailWrapper(
  body: string,
  opts?: { variant?: 'system' | 'contact' | 'admin'; preheader?: string },
): string {
  const variant = opts?.variant === 'contact' ? 'contact' : opts?.variant === 'admin' ? 'admin' : 'system';
  const preheader = opts?.preheader ? escapeHtml(opts.preheader) : '';
  const footerNote =
    variant === 'admin'
      ? `Sent by Blooming Buy Administration (<a href="mailto:${ADMIN_EMAIL}" style="color:${ACTION_MAGENTA};text-decoration:none;font-weight:600;">${ADMIN_EMAIL}</a>). Reply directly for administrative, team, or partnership inquiries.`
      : variant === 'contact'
        ? `Have a question? Reply directly to this email or write to <a href="mailto:${CONTACT_EMAIL}" style="color:${ACTION_MAGENTA};text-decoration:none;font-weight:600;">${CONTACT_EMAIL}</a>.`
        : `This is an automated email from <strong>${SYSTEM_EMAIL}</strong> (outgoing only — please do not reply directly). Need assistance? Reach us at <a href="mailto:${CONTACT_EMAIL}" style="color:${ACTION_MAGENTA};text-decoration:none;font-weight:600;">${CONTACT_EMAIL}</a>.`;

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light only">
  <title>Blooming Buy</title>
  <style>
    :root { color-scheme: light only; supported-color-schemes: light only; }
    html, body { background-color: ${BG_IVORY} !important; color: ${INK_BODY} !important; }
    @media (prefers-color-scheme: dark) {
      html, body, .bb-outer { background-color: ${BG_IVORY} !important; color: ${INK_BODY} !important; }
      .bb-card { background-color: #FFFFFF !important; color: ${INK_BODY} !important; border-color: ${BORDER_WARM} !important; }
      .bb-header { background-color: ${BG_IVORY} !important; }
      .bb-logo-pill { background-color: #FFFFFF !important; border-color: ${BORDER_WARM} !important; }
      .bb-footer { background-color: ${SURFACE_TINT} !important; color: ${INK_MUTED} !important; }
      .bb-body { background-color: #FFFFFF !important; color: ${INK_BODY} !important; }
      h1, h2, h3, strong { color: ${INK_PLUM} !important; }
      p, td, li { color: ${INK_BODY} !important; }
    }
    [data-ogsc] .bb-outer, [data-ogsb] .bb-outer { background-color: ${BG_IVORY} !important; }
    [data-ogsc] .bb-card, [data-ogsb] .bb-card { background-color: #FFFFFF !important; }
    [data-ogsc] .bb-logo-pill, [data-ogsb] .bb-logo-pill { background-color: #FFFFFF !important; }
  </style>
</head>
<body bgcolor="${BG_IVORY}" class="bb-outer" style="margin:0;padding:0;background-color:${BG_IVORY};background:${BG_IVORY};font-family:'Segoe UI',-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:${INK_BODY};-webkit-font-smoothing:antialiased;">
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;">${preheader}</div>` : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${BG_IVORY}" class="bb-outer" style="background-color:${BG_IVORY};background:linear-gradient(180deg,#F5EFE4 0%,${BG_IVORY} 50%,#F6F0E6 100%);padding:32px 16px;">
    <tr>
      <td align="center" bgcolor="${BG_IVORY}" style="background-color:transparent;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" class="bb-card" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid ${BORDER_WARM};border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(75,0,75,0.08);">
          <!-- Top luxury plum + gold accent -->
          <tr>
            <td bgcolor="${INK_PLUM}" style="height:6px;background-color:${INK_PLUM};background:linear-gradient(90deg,${INK_PLUM} 0%,${ACTION_MAGENTA} 55%,${ACCENT_GOLD} 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Brand header with locked Blooming Buy light backdrop so dark-mode clients never distort logo -->
          <tr>
            <td bgcolor="${BG_IVORY}" class="bb-header" style="background-color:${BG_IVORY};background:linear-gradient(180deg,#FAF5EC 0%,#FFFFFF 100%);padding:26px 36px 22px;text-align:center;border-bottom:1px solid #EFE5D5;">
              <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto;">
                <tr>
                  <td bgcolor="#FFFFFF" class="bb-logo-pill" style="background-color:#FFFFFF;border:1px solid ${BORDER_WARM};border-radius:14px;padding:12px 24px;text-align:center;">
                    <a href="${CLIENT_URL}" style="text-decoration:none;display:inline-block;">
                      <img src="${EMAIL_LOGO_URL}" alt="Blooming Buy" width="156" style="display:block;margin:0 auto;width:156px;max-width:100%;height:auto;border:0;" />
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:12px 0 0;color:#9A7A42;font-size:11px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;">Style That Blooms &middot; Quality &amp; Integrity</p>
            </td>
          </tr>
          <!-- Main content -->
          <tr>
            <td bgcolor="#FFFFFF" class="bb-body" style="background-color:#FFFFFF;padding:34px 36px 30px;color:${INK_BODY};font-size:15px;line-height:1.68;">
              ${body}
            </td>
          </tr>
          <!-- Clean business footer (web address only, no phone or physical address) -->
          <tr>
            <td bgcolor="${SURFACE_TINT}" class="bb-footer" style="background-color:${SURFACE_TINT};border-top:1px solid #EFE5D5;padding:24px 36px;text-align:center;">
              <p style="margin:0 0 10px;color:${INK_MUTED};font-size:12px;line-height:1.6;">
                ${footerNote}
              </p>
              <p style="margin:0;color:${INK_MUTED};font-size:12px;">
                <a href="${CLIENT_URL}" style="color:${INK_PLUM};text-decoration:none;font-weight:700;letter-spacing:0.02em;">bloomingbuy.shop</a>
                <span style="color:${ACCENT_GOLD};margin:0 8px;">&bull;</span>
                <span>&copy; ${new Date().getFullYear()} Blooming Buy</span>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function eyebrow(text: string): string {
  return `<div style="display:inline-block;padding:5px 12px;border-radius:999px;background:#F6ECDC;border:1px solid #E5CFA8;color:${INK_PLUM};font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:14px;">${text}</div>`;
}

function btn(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;padding:14px 30px;background:${ACTION_MAGENTA};color:#FFFFFF;border-radius:999px;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:0.02em;margin:18px 0 8px;box-shadow:0 6px 18px rgba(131,2,131,0.22);">${label}</a>`;
}

// ─── Official Team Offer & Invitation Email ─────────────────────────────────

export async function sendTeamInviteEmail(params: {
  to: string;
  name: string;
  username: string;
  password: string;
  role: string;
  invitedBy?: string;
}): Promise<boolean> {
  const roleMap: Record<string, string> = {
    super_admin: 'Super Administrator',
    admin: 'Administrator',
    staff: 'Operations & Store Team',
    support: 'Customer Experience Specialist',
  };
  const roleLabel = roleMap[String(params.role || 'staff').toLowerCase()] || 'Team Member';
  const safeName = escapeHtml(params.name);
  const safeUsername = escapeHtml(params.username);
  const safePassword = escapeHtml(params.password);
  const safeEmail = escapeHtml(params.to);
  const safeInviter = params.invitedBy ? escapeHtml(params.invitedBy) : 'Blooming Buy Leadership';

  const body = `
    ${eyebrow('Official Team Invitation')}
    <h1 style="margin:0 0 12px;color:${INK_PLUM};font-size:26px;line-height:1.25;font-weight:800;">Welcome to Blooming Buy, ${safeName}</h1>
    <p style="margin:0 0 18px;color:${INK_BODY};font-size:15px;line-height:1.7;">
      We are pleased to formally invite you to join the <strong>Blooming Buy</strong> team as <strong>${escapeHtml(roleLabel)}</strong>.
      ${safeInviter} has provisioned your dedicated workspace access on the Blooming Buy Admin CRM so you can begin collaborating with us right away.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SURFACE_TINT};border:1px solid ${BORDER_WARM};border-radius:14px;margin:22px 0;">
      <tr>
        <td style="padding:20px 24px;">
          <p style="margin:0 0 14px;color:${INK_PLUM};font-size:12px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;">Your Official Access Credentials</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.6;">
            <tr>
              <td style="padding:6px 0;color:${INK_MUTED};width:40%;">Assigned Role</td>
              <td style="padding:6px 0;color:${INK_PLUM};font-weight:700;text-align:right;">${escapeHtml(roleLabel)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:${INK_MUTED};border-top:1px solid #EFE5D5;">Admin Portal</td>
              <td style="padding:6px 0;text-align:right;border-top:1px solid #EFE5D5;"><a href="${ADMIN_PORTAL_URL}" style="color:${ACTION_MAGENTA};text-decoration:none;font-weight:700;">admin.bloomingbuy.shop</a></td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:${INK_MUTED};border-top:1px solid #EFE5D5;">Username</td>
              <td style="padding:6px 0;color:${INK_BODY};font-weight:700;text-align:right;font-family:'SFMono-Regular',Consolas,monospace;border-top:1px solid #EFE5D5;">${safeUsername}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:${INK_MUTED};border-top:1px solid #EFE5D5;">Work Email</td>
              <td style="padding:6px 0;color:${INK_BODY};font-weight:600;text-align:right;border-top:1px solid #EFE5D5;">${safeEmail}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:${INK_MUTED};border-top:1px solid #EFE5D5;">Temporary Password</td>
              <td style="padding:6px 0;text-align:right;border-top:1px solid #EFE5D5;">
                <span style="display:inline-block;padding:3px 10px;background:#FFFFFF;border:1px solid ${BORDER_WARM};border-radius:6px;color:${INK_PLUM};font-weight:800;font-family:'SFMono-Regular',Consolas,monospace;letter-spacing:0.04em;">${safePassword}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 10px;color:${INK_PLUM};font-size:13px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">Onboarding Next Steps</p>
    <ol style="margin:0 0 22px;padding-left:20px;color:${INK_BODY};font-size:14px;line-height:1.75;">
      <li>Sign in to the Blooming Buy Admin Portal using the button below.</li>
      <li>Set a personal, strong password when prompted on your first login.</li>
      <li>Complete <strong>Google Authenticator (2FA)</strong> setup to secure your workspace.</li>
    </ol>

    <div style="text-align:center;">
      ${btn(ADMIN_PORTAL_URL, 'Accept Invitation &amp; Sign In &rarr;')}
    </div>

    <div style="margin-top:22px;padding:14px 16px;background:#FAF5FF;border-left:3px solid ${ACTION_MAGENTA};border-radius:8px;font-size:12.5px;color:${INK_MUTED};line-height:1.6;">
      <strong style="color:${INK_PLUM};">Confidentiality Notice:</strong> This invitation and your temporary credentials are intended exclusively for ${safeName}. Please do not forward this message. For onboarding questions, reply directly or write to <a href="mailto:${ADMIN_EMAIL}" style="color:${ACTION_MAGENTA};text-decoration:none;font-weight:600;">${ADMIN_EMAIL}</a>.
    </div>
  `;

  return sendMail(
    params.to,
    `Official Team Invitation — Welcome to Blooming Buy (${roleLabel})`,
    emailWrapper(body, {
      variant: 'admin',
      preheader: `Official invitation to join Blooming Buy as ${roleLabel}. Your Admin Portal credentials are enclosed.`,
    }),
    'team_invite',
    { from: ADMIN_FROM, replyTo: ADMIN_EMAIL },
  );
}

/** Sends an internal operations / executive alert to admin@bloomingbuy.shop. */
export async function sendAdminAlertEmail(
  subject: string,
  bodyHtml: string,
  template = 'admin_alert',
): Promise<boolean> {
  return sendMail(
    ADMIN_EMAIL,
    subject,
    emailWrapper(bodyHtml, {
      variant: 'admin',
      preheader: subject,
    }),
    template,
    { from: SYSTEM_FROM, replyTo: CONTACT_EMAIL },
  );
}

// ─── Transactional & System Templates ───────────────────────────────────────

export async function sendOtpEmail(to: string, otp: string, type: string): Promise<boolean> {
  const subject = `Your Blooming Buy verification code: ${otp}`;
  const body = `
    ${eyebrow('Security Verification')}
    <h2 style="margin:0 0 10px;color:${INK_PLUM};font-size:23px;font-weight:800;">Verify your ${escapeHtml(type)}</h2>
    <p style="color:${INK_MUTED};margin:0 0 22px;font-size:14.5px;">Enter the one-time verification code below to continue securely on Blooming Buy:</p>
    <div style="background:${SURFACE_TINT};border:1.5px solid ${ACCENT_GOLD};border-radius:14px;padding:22px;text-align:center;margin:0 0 22px;">
      <span style="font-size:38px;font-weight:900;letter-spacing:10px;color:${INK_PLUM};font-family:'SFMono-Regular',Consolas,monospace;">${escapeHtml(otp)}</span>
    </div>
    <p style="background:#FFFBF0;border:1px solid #ECD8A8;border-radius:10px;padding:12px 16px;color:#7C5819;font-size:13px;margin:0;">
      This code expires in <strong>${process.env.OTP_EXPIRE_MINUTES || 10} minutes</strong>. Never share your verification code with anyone.
    </p>`;
  return sendMail(
    to,
    subject,
    emailWrapper(body, { variant: 'system', preheader: `Your Blooming Buy verification code is ${otp}` }),
    'otp',
    { from: SYSTEM_FROM },
  );
}

export async function sendOrderConfirmation(
  to: string,
  order: {
    orderNumber: string;
    total: number;
    customerName?: string | null;
    subtotal?: number;
    discount?: number;
    gst?: number;
    shippingFee?: number;
    obDiscount?: number;
    vatInclusive?: boolean;
    vatRatePercent?: number;
    paymentMethod?: string;
    shippingAddress?: string;
    trackUrl?: string;
    isGuest?: boolean;
    items: { productTitle: string; quantity: number; unitPrice: number; lineTotal?: number }[];
  },
): Promise<boolean> {
  const rendered = await renderEmailTemplate('order_confirmation', {
    orderNumber: order.orderNumber,
    total: String(order.total),
  });
  if (rendered) return sendMail(to, rendered.subject, rendered.html, 'order_confirmation', { from: SYSTEM_FROM });

  const money = (n: number) => `৳${Number(n || 0).toLocaleString('en-BD')}`;
  const greetingName = order.customerName ? `, ${escapeHtml(order.customerName.split(' ')[0])}` : '';
  const payLabel =
    String(order.paymentMethod || 'cod').toLowerCase() === 'cod'
      ? 'Cash on Delivery (COD)'
      : escapeHtml(String(order.paymentMethod || '').replace(/_/g, ' '));
  const trackHref = order.trackUrl || `${CLIENT_URL}/en/order-tracking`;
  const vatPct = order.vatRatePercent != null ? `${Number(order.vatRatePercent)}%` : '';

  const itemRows = order.items.map((i, idx) => {
    const lineVal = i.lineTotal != null ? Number(i.lineTotal) : Number(i.unitPrice) * Number(i.quantity || 1);
    return `
    <tr bgcolor="${idx % 2 === 0 ? '#FFFFFF' : SURFACE_TINT}" style="background-color:${idx % 2 === 0 ? '#FFFFFF' : SURFACE_TINT};">
      <td style="padding:11px 14px;border-bottom:1px solid #F1E9DC;color:${INK_BODY};font-size:13.5px;">${escapeHtml(i.productTitle)}</td>
      <td style="padding:11px 10px;border-bottom:1px solid #F1E9DC;text-align:center;color:${INK_MUTED};font-size:13.5px;">${i.quantity}</td>
      <td style="padding:11px 14px;border-bottom:1px solid #F1E9DC;text-align:right;font-weight:700;color:${INK_PLUM};font-size:13.5px;">${money(lineVal)}</td>
    </tr>`;
  }).join('');

  const subtotalVal = order.subtotal != null ? Number(order.subtotal) : Number(order.total);
  const discountVal = Number(order.discount || 0);
  const obVal = Number(order.obDiscount || 0);
  const gstVal = Number(order.gst || 0);
  const shipVal = order.shippingFee != null ? Number(order.shippingFee) : null;
  const inclusive = order.vatInclusive !== false;

  const summaryRows = [
    `<tr><td style="padding:5px 0;color:${INK_MUTED};font-size:13px;">Product Subtotal</td><td style="padding:5px 0;text-align:right;color:${INK_BODY};font-weight:600;font-size:13px;">${money(subtotalVal)}</td></tr>`,
    discountVal > 0
      ? `<tr><td style="padding:5px 0;color:#1A7F37;font-size:13px;">Coupon Discount</td><td style="padding:5px 0;text-align:right;color:#1A7F37;font-weight:600;font-size:13px;">&minus;${money(discountVal)}</td></tr>`
      : '',
    gstVal > 0 && inclusive
      ? `<tr><td style="padding:4px 0;color:${INK_MUTED};font-size:12px;">Includes VAT${vatPct ? ` (${vatPct})` : ''}</td><td style="padding:4px 0;text-align:right;color:${INK_MUTED};font-size:12px;">${money(gstVal)}</td></tr>`
      : '',
    gstVal > 0 && !inclusive
      ? `<tr><td style="padding:5px 0;color:${INK_MUTED};font-size:13px;">VAT${vatPct ? ` (${vatPct})` : ''}</td><td style="padding:5px 0;text-align:right;color:${INK_BODY};font-weight:600;font-size:13px;">+${money(gstVal)}</td></tr>`
      : '',
    shipVal != null
      ? `<tr><td style="padding:5px 0;color:${INK_MUTED};font-size:13px;">Delivery</td><td style="padding:5px 0;text-align:right;color:${shipVal === 0 ? '#1A7F37' : INK_BODY};font-weight:600;font-size:13px;">${shipVal === 0 ? 'Free' : money(shipVal)}</td></tr>`
      : '',
    obVal > 0
      ? `<tr><td style="padding:5px 0;color:#1A7F37;font-size:13px;">Bloom Points</td><td style="padding:5px 0;text-align:right;color:#1A7F37;font-weight:600;font-size:13px;">&minus;${money(obVal)}</td></tr>`
      : '',
  ].filter(Boolean).join('');

  const body = `
    ${eyebrow('Order Received')}
    <h2 style="margin:0 0 8px;color:${INK_PLUM};font-size:24px;font-weight:800;">Thank you for your order${greetingName}!</h2>
    <p style="margin:0 0 18px;color:${INK_MUTED};font-size:14.5px;line-height:1.65;">
      Your Blooming Buy order <strong style="color:${INK_PLUM};">#${escapeHtml(order.orderNumber)}</strong> has been received and is now being prepared for dispatch.
    </p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${SURFACE_TINT}" style="background-color:${SURFACE_TINT};border:1px solid ${BORDER_WARM};border-radius:12px;margin:0 0 20px;">
      <tr>
        <td style="padding:14px 18px;font-size:13px;line-height:1.6;color:${INK_BODY};">
          <div><strong style="color:${INK_PLUM};">Order Number:</strong> #${escapeHtml(order.orderNumber)}</div>
          <div><strong style="color:${INK_PLUM};">Payment Method:</strong> ${payLabel}</div>
          ${order.shippingAddress ? `<div><strong style="color:${INK_PLUM};">Delivery Address:</strong> ${escapeHtml(order.shippingAddress)}</div>` : ''}
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BORDER_WARM};border-radius:12px;overflow:hidden;margin:0 0 18px;">
      <thead><tr bgcolor="${INK_PLUM}" style="background-color:${INK_PLUM};">
        <th style="padding:11px 14px;text-align:left;color:#FFFFFF;font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Item</th>
        <th style="padding:11px 10px;text-align:center;color:#FFFFFF;font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Qty</th>
        <th style="padding:11px 14px;text-align:right;color:#FFFFFF;font-size:11.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Amount</th>
      </tr></thead>
      <tbody>${itemRows}</tbody>
    </table>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${SURFACE_TINT}" style="background-color:${SURFACE_TINT};border:1px solid ${BORDER_WARM};border-radius:12px;margin:0 0 22px;">
      <tr>
        <td style="padding:14px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${summaryRows}
            <tr>
              <td style="padding:10px 0 0;border-top:1px solid ${BORDER_WARM};font-weight:800;color:${INK_PLUM};font-size:15px;">Total Payable</td>
              <td style="padding:10px 0 0;border-top:1px solid ${BORDER_WARM};text-align:right;font-weight:900;color:${ACTION_MAGENTA};font-size:18px;">${money(order.total)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <div style="text-align:center;">
      ${btn(trackHref, 'View Full Order &amp; Track &rarr;')}
    </div>
    ${order.isGuest ? `<p style="margin:14px 0 0;color:${INK_MUTED};font-size:12.5px;text-align:center;line-height:1.6;">Tip: Create a free Blooming Buy account anytime using <strong>${escapeHtml(to)}</strong> and this order will automatically appear in your order history.</p>` : ''}`;

  return sendMail(
    to,
    `Order Received — #${order.orderNumber} | Blooming Buy`,
    emailWrapper(body, {
      variant: 'system',
      preheader: `Order #${order.orderNumber} received — Total ${money(order.total)}. View your full summary inside.`,
    }),
    'order_confirmation',
    { from: SYSTEM_FROM },
  );
}

export async function sendPaymentInvoice(
  to: string,
  order: {
    id: string;
    orderNumber: string;
    subtotal: number;
    discount: number;
    gst: number;
    shippingFee: number;
    serviceFee: number;
    obDiscount: number;
    total: number;
    paymentMethod: string;
    items: { productTitle: string; quantity: number; unitPrice: number; lineTotal: number }[];
  },
): Promise<boolean> {
  const money = (value: number) => `৳${Number(value).toLocaleString('en-BD')}`;
  const itemRows = order.items.map((item, index) => `
    <tr style="background:${index % 2 === 0 ? '#FFFFFF' : SURFACE_TINT};">
      <td style="padding:11px 12px;border-bottom:1px solid #F1E9DC;color:${INK_BODY};font-size:13.5px;">${escapeHtml(item.productTitle)}</td>
      <td style="padding:11px 12px;border-bottom:1px solid #F1E9DC;text-align:center;color:${INK_MUTED};font-size:13.5px;">${item.quantity}</td>
      <td style="padding:11px 12px;border-bottom:1px solid #F1E9DC;text-align:right;color:${INK_BODY};font-size:13.5px;">${money(item.unitPrice)}</td>
      <td style="padding:11px 12px;border-bottom:1px solid #F1E9DC;text-align:right;font-weight:700;color:${INK_PLUM};font-size:13.5px;">${money(item.lineTotal)}</td>
    </tr>`).join('');
  const adjustment = (label: string, value: number, subtract = false) =>
    value > 0
      ? `<tr><td style="padding:5px 0;color:${INK_MUTED};">${label}</td><td style="padding:5px 0;text-align:right;color:${subtract ? '#1A7F37' : INK_BODY};font-weight:${subtract ? '600' : '400'};">${subtract ? '&minus;' : ''}${money(value)}</td></tr>`
      : '';

  const body = `
    ${eyebrow('Official Invoice')}
    <h2 style="margin:0 0 6px;color:${INK_PLUM};font-size:23px;font-weight:800;">Payment Receipt</h2>
    <p style="margin:0 0 20px;color:${INK_MUTED};font-size:14px;">Invoice for order <strong style="color:${INK_PLUM};">#${escapeHtml(order.orderNumber)}</strong></p>
    <div style="margin-bottom:20px;padding:14px 16px;border:1px solid #BBF7D0;border-radius:10px;background:#F0FDF4;color:#166534;font-size:14px;">
      Payment via <strong>${escapeHtml(order.paymentMethod.replace(/_/g, ' '))}</strong> has been recorded for your order.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BORDER_WARM};border-radius:12px;overflow:hidden;">
      <thead><tr style="background:${INK_PLUM};">
        <th style="padding:10px 12px;text-align:left;color:#FFFFFF;font-size:12px;">Product</th>
        <th style="padding:10px 12px;text-align:center;color:#FFFFFF;font-size:12px;">Qty</th>
        <th style="padding:10px 12px;text-align:right;color:#FFFFFF;font-size:12px;">Unit Price</th>
        <th style="padding:10px 12px;text-align:right;color:#FFFFFF;font-size:12px;">Total</th>
      </tr></thead>
      <tbody>${itemRows}</tbody>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:13.5px;">
      ${order.discount > 0 ? adjustment('Items (incl. VAT)', order.subtotal) : ''}
      ${adjustment('Discount', order.discount, true)}
      ${adjustment('Bloom Points', order.obDiscount, true)}
      <tr><td style="padding:5px 0;color:${INK_MUTED};">Subtotal (excl. VAT)</td><td style="padding:5px 0;text-align:right;color:${INK_BODY};">${money(Math.max(0, order.subtotal - order.discount - order.gst))}</td></tr>
      ${adjustment('VAT (7.5%)', order.gst)}
      ${adjustment('Shipping', order.shippingFee)}
      <tr><td style="padding:12px 0 0;border-top:1px solid ${BORDER_WARM};font-weight:800;color:${INK_PLUM};">Total Amount</td><td style="padding:12px 0 0;border-top:1px solid ${BORDER_WARM};text-align:right;font-size:18px;font-weight:900;color:${ACTION_MAGENTA};">${money(order.total)}</td></tr>
    </table>
    <div style="text-align:center;">${btn(`${CLIENT_URL}/en/account/orders/${order.id}/invoice`, 'View or Print Invoice &rarr;')}</div>
    <p style="margin:10px 0 0;text-align:center;color:${INK_MUTED};font-size:11.5px;">This is a system-generated invoice and does not require a physical signature.</p>`;

  return sendMail(
    to,
    `Invoice for Blooming Buy Order #${order.orderNumber}`,
    emailWrapper(body, { variant: 'system', preheader: `Official invoice for Blooming Buy order #${order.orderNumber}.` }),
    'payment_invoice',
    { from: SYSTEM_FROM },
  );
}

export async function sendShippingUpdate(
  to: string,
  orderNumber: string,
  status: string,
  trackingNumber?: string,
  carrier?: string,
): Promise<boolean> {
  const rendered = await renderEmailTemplate('shipping_update', {
    orderNumber,
    status,
    trackingNumber: trackingNumber || '',
    carrier: carrier || '',
  });
  if (rendered) return sendMail(to, rendered.subject, rendered.html, 'shipping_update', { from: SYSTEM_FROM });

  const LABELS: Record<string, { label: string; color: string }> = {
    processing:       { label: 'Being Prepared',   color: INK_PLUM },
    shipped:          { label: 'Shipped',          color: ACTION_MAGENTA },
    in_transit:       { label: 'In Transit',       color: '#2E0A71' },
    out_for_delivery: { label: 'Out for Delivery', color: '#9A742A' },
    delivered:        { label: 'Delivered',        color: '#1A7F37' },
    returned:         { label: 'Returned',         color: '#CF222E' },
  };
  const s = LABELS[status] ?? { label: status, color: INK_PLUM };

  const body = `
    ${eyebrow('Delivery Update')}
    <h2 style="margin:0 0 12px;color:${INK_PLUM};font-size:23px;font-weight:800;">Order #${escapeHtml(orderNumber)} — ${escapeHtml(s.label)}</h2>
    <div style="background:${SURFACE_TINT};border:1.5px solid ${BORDER_WARM};border-radius:14px;padding:22px;text-align:center;margin:18px 0;">
      <div style="font-size:20px;font-weight:800;color:${s.color};">${escapeHtml(s.label)}</div>
      <div style="font-size:13.5px;color:${INK_MUTED};margin-top:4px;">Order #${escapeHtml(orderNumber)}</div>
    </div>
    ${trackingNumber ? `
    <div style="background:#FFFFFF;border:1px solid ${BORDER_WARM};border-radius:10px;padding:14px 16px;margin:16px 0;">
      <p style="margin:0 0 4px;font-size:12px;color:${INK_MUTED};text-transform:uppercase;letter-spacing:0.08em;">Tracking Number &middot; ${escapeHtml(carrier || 'Courier')}</p>
      <code style="font-size:16px;font-weight:800;color:${INK_PLUM};letter-spacing:0.06em;">${escapeHtml(trackingNumber)}</code>
    </div>` : ''}
    <div style="text-align:center;">${btn(`${CLIENT_URL}/en/orders`, 'Track Delivery Status &rarr;')}</div>`;
  return sendMail(
    to,
    `Order #${orderNumber} — ${s.label} | Blooming Buy`,
    emailWrapper(body, { variant: 'system', preheader: `Your Blooming Buy order #${orderNumber} is now ${s.label}.` }),
    'shipping_update',
    { from: SYSTEM_FROM },
  );
}

export async function sendReviewRequestEmail(
  to: string,
  orderNumber: string,
  orderId: string,
  productTitles: string[] = [],
): Promise<boolean> {
  const rendered = await renderEmailTemplate('review_request', {
    orderNumber,
    orderId,
    products: productTitles.join(', '),
  });
  if (rendered) return sendMail(to, rendered.subject, rendered.html, 'review_request', { from: SYSTEM_FROM });

  const items = productTitles.filter(Boolean).slice(0, 6);
  const itemsHtml = items.length
    ? `<ul style="margin:12px 0 0;padding-left:20px;color:${INK_BODY};font-size:14px;line-height:1.7;">${items
        .map((title) => `<li>${escapeHtml(title)}</li>`)
        .join('')}</ul>`
    : '';

  const body = `
    ${eyebrow('Your Feedback Matters')}
    <h2 style="margin:0 0 10px;color:${INK_PLUM};font-size:23px;font-weight:800;">How was your Blooming Buy order?</h2>
    <p style="margin:0 0 10px;color:${INK_BODY};font-size:15px;">
      Your order <strong>#${escapeHtml(orderNumber)}</strong> has been delivered. Share a quick review to help fellow shoppers choose with confidence.
    </p>
    ${itemsHtml}
    <div style="text-align:center;margin-top:20px;">${btn(`${CLIENT_URL}/en/orders/${orderId}`, 'Rate Your Order &rarr;')}</div>`;
  return sendMail(
    to,
    `How was your order #${orderNumber}? | Blooming Buy`,
    emailWrapper(body, { variant: 'system', preheader: `Tell us what you loved about order #${orderNumber}.` }),
    'review_request',
    { from: SYSTEM_FROM },
  );
}

export async function sendCartAbandonmentReminder(to: string, userName: string, itemCount: number): Promise<boolean> {
  const body = `
    ${eyebrow('Saved For You')}
    <h2 style="margin:0 0 10px;color:${INK_PLUM};font-size:23px;font-weight:800;">Your curated picks are waiting</h2>
    <p style="color:${INK_BODY};margin:0 0 18px;">Hi <strong>${escapeHtml(userName)}</strong>, you left <strong>${itemCount} item${itemCount > 1 ? 's' : ''}</strong> in your Blooming Buy bag.</p>
    <div style="background:${SURFACE_TINT};border:1px solid ${BORDER_WARM};border-radius:10px;padding:14px 16px;margin:0 0 20px;color:${INK_PLUM};font-size:14px;">
      Popular styles sell out quickly — complete your order with fast Cash on Delivery anytime.
    </div>
    <div style="text-align:center;">${btn(`${CLIENT_URL}/en/cart`, 'Return to My Bag &rarr;')}</div>`;
  return sendMail(
    to,
    'Your Blooming Buy bag is waiting',
    emailWrapper(body, { variant: 'system', preheader: `Complete your order for ${itemCount} saved item(s) on Blooming Buy.` }),
    'cart_abandonment',
    { from: SYSTEM_FROM },
  );
}

export async function sendSupportReply(
  to: string,
  ticketSubject: string,
  ticketId: string,
  replyMessage: string,
): Promise<boolean> {
  const body = `
    ${eyebrow('Customer Care')}
    <h2 style="margin:0 0 8px;color:${INK_PLUM};font-size:23px;font-weight:800;">Reply from Blooming Buy Support</h2>
    <p style="color:${INK_MUTED};margin:0 0 4px;font-size:13.5px;">Reference Ticket <strong style="color:${INK_PLUM};">#${escapeHtml(ticketId)}</strong></p>
    <p style="color:${INK_MUTED};margin:0 0 18px;font-size:14px;">${escapeHtml(ticketSubject)}</p>
    <div style="background:${SURFACE_TINT};border-left:4px solid ${ACTION_MAGENTA};border-radius:10px;padding:18px 20px;margin:0 0 22px;color:${INK_BODY};font-size:15px;line-height:1.7;">
      ${replyMessage}
    </div>
    <div style="text-align:center;">${btn(`${CLIENT_URL}/en/tickets`, 'View Conversation &rarr;')}</div>`;
  return sendMail(
    to,
    `Re: ${ticketSubject} — Ticket #${ticketId}`,
    emailWrapper(body, { variant: 'contact', preheader: `Blooming Buy Support replied to ticket #${ticketId}.` }),
    'support_reply',
    { from: CONTACT_FROM, replyTo: CONTACT_EMAIL },
  );
}

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<boolean> {
  const body = `
    ${eyebrow('Account Security')}
    <h2 style="margin:0 0 10px;color:${INK_PLUM};font-size:23px;font-weight:800;">Reset your password</h2>
    <p style="color:${INK_BODY};margin:0 0 18px;">We received a request to reset your Blooming Buy account password. Use the button below to choose a new password.</p>
    <div style="text-align:center;">${btn(resetLink, 'Reset My Password &rarr;')}</div>
    <p style="background:#FFFBF0;border:1px solid #ECD8A8;border-radius:10px;padding:12px 16px;color:#7C5819;font-size:13px;margin:20px 0 0;">
      This link expires in <strong>30 minutes</strong>. If you did not request a password reset, you can safely ignore this email.
    </p>`;
  return sendMail(
    to,
    'Reset your Blooming Buy password',
    emailWrapper(body, { variant: 'system', preheader: 'Reset your Blooming Buy password securely.' }),
    'password_reset',
    { from: SYSTEM_FROM },
  );
}

export async function sendPasswordChangedEmail(to: string): Promise<boolean> {
  const body = `
    ${eyebrow('Security Alert')}
    <h2 style="margin:0 0 10px;color:${INK_PLUM};font-size:23px;font-weight:800;">Your password was updated</h2>
    <p style="color:${INK_BODY};margin:0 0 18px;">Your Blooming Buy account password was changed successfully.</p>
    <p style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:13px 16px;color:#991B1B;font-size:13.5px;margin:0;">
      If you did not authorize this change, please contact <a href="mailto:${CONTACT_EMAIL}" style="color:${ACTION_MAGENTA};font-weight:700;text-decoration:none;">${CONTACT_EMAIL}</a> immediately.
    </p>`;
  return sendMail(
    to,
    'Your Blooming Buy password was updated',
    emailWrapper(body, { variant: 'system', preheader: 'Confirmation that your Blooming Buy password was updated.' }),
    'password_changed',
    { from: SYSTEM_FROM },
  );
}

/** Render a DB email template with {{var}} substitution. */
export async function renderEmailTemplate(
  templateIdOrCategory: string,
  vars: Record<string, string> = {},
): Promise<{ subject: string; html: string } | null> {
  let template = await prisma.emailTemplate.findUnique({ where: { id: templateIdOrCategory } });
  if (!template) {
    template = await prisma.emailTemplate.findFirst({
      where: { category: templateIdOrCategory },
      orderBy: { updatedAt: 'desc' },
    });
  }
  if (!template) return null;
  let subject = template.subject;
  let html = template.bodyHtml;
  for (const [k, v] of Object.entries(vars)) {
    const re = new RegExp(`\\{\\{${k}\\}\\}`, 'g');
    subject = subject.replace(re, v);
    html = html.replace(re, v);
  }
  return { subject, html: emailWrapper(html, { variant: 'system' }) };
}
