import crypto from 'crypto';
import { prisma } from '../lib/prisma';

const CLIENT = (process.env.CLIENT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');

function secret(): string {
  return (
    process.env.JWT_SECRET_KEY ||
    process.env.JWT_ACCESS_SECRET ||
    'oceanbazar-secret-key-change-in-production'
  );
}

function hmac(value: string): string {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

function normEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function signUnsubToken(email: string): string {
  const e = normEmail(email);
  const payload = Buffer.from(JSON.stringify({ e, p: 'unsub' })).toString('base64url');
  return `${payload}.${hmac(`unsub|${e}`)}`;
}

export function verifyUnsubToken(token: string | undefined | null): string | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadPart, sig] = token.split('.');
  if (!payloadPart || !sig) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
      e?: string;
      p?: string;
    };
    if (!parsed.e || parsed.p !== 'unsub') return null;
    const expected = hmac(`unsub|${parsed.e}`);
    const left = Buffer.from(sig);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null;
    return parsed.e;
  } catch {
    return null;
  }
}

export function unsubscribeUrl(email: string): string {
  const token = signUnsubToken(email);
  return `${CLIENT}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

export async function ensureUnsubTable(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS email_unsubscribes (
      email      VARCHAR(255) PRIMARY KEY,
      source     VARCHAR(64),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export async function isUnsubscribed(email: string): Promise<boolean> {
  const e = normEmail(email);
  if (!e) return false;
  await ensureUnsubTable();
  const rows = await prisma.$queryRaw<Array<{ email: string }>>`
    SELECT email FROM email_unsubscribes WHERE email = ${e} LIMIT 1
  `;
  return rows.length > 0;
}

export async function clearUnsubscribe(email: string): Promise<void> {
  const e = normEmail(email);
  if (!e) return;
  await ensureUnsubTable();
  await prisma.$executeRaw`DELETE FROM email_unsubscribes WHERE email = ${e}`;
}

export async function recordUnsubscribe(email: string, source = 'one-click'): Promise<void> {
  const e = normEmail(email);
  if (!e) return;
  await ensureUnsubTable();
  await prisma.$executeRaw`
    INSERT INTO email_unsubscribes (email, source, created_at)
    VALUES (${e}, ${source}, NOW())
    ON CONFLICT (email) DO UPDATE SET source = EXCLUDED.source
  `;
  try {
    await prisma.$executeRaw`
      DELETE FROM catalog_newsletter_subscribers WHERE email = ${e}
    `;
  } catch {
    /* table may not exist yet */
  }
}

export function brandedUnsubHtml(ok: boolean): string {
  const logo = `${CLIENT}/ob-brand-logo.png?v=13`;
  const title = ok ? 'You are unsubscribed' : 'This unsubscribe link is not valid';
  const copy = ok
    ? 'You will no longer receive BloomingBuy catalogue and marketing email. Order and account messages may still be sent when needed.'
    : 'The link may have been copied incorrectly. Reply to contact@bloomingbuy.shop if you still want to stop marketing email.';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${title} · BloomingBuy</title>
</head>
<body style="margin:0;padding:32px 16px;background:#f4f7f9;font-family:'Segoe UI',Arial,sans-serif;color:#0c2f4a;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#fff;border-radius:16px;padding:32px 28px;text-align:center;">
      <tr><td>
        <a href="${CLIENT}"><img src="${logo}" alt="BloomingBuy" width="160" style="width:160px;max-width:70%;height:auto;border:0;"/></a>
        <h1 style="margin:20px 0 10px;font-size:22px;">${title}</h1>
        <p style="margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;">${copy}</p>
        <p style="margin:0;color:#64748b;font-size:13px;line-height:1.6;">
          <a href="${CLIENT}" style="color:#0D7377;text-decoration:none;">bloomingbuy.shop</a> ·
          <a href="mailto:contact@bloomingbuy.shop" style="color:#0D7377;text-decoration:none;">contact@bloomingbuy.shop</a> ·
          <a href="tel:+8801349358825" style="color:#0D7377;text-decoration:none;">+880 1349 358 825</a>
        </p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}
