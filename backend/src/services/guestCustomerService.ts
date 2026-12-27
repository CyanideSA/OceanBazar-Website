import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { generateEntityId } from '../utils/hexId';
import { normalizePhoneTarget } from '../utils/phoneNormalize';
import { ensureCustomerForUser } from './customerService';
import { sendMail, emailWrapper } from './emailService';

const CLIENT = process.env.CLIENT_URL || 'https://bloomingbuy.shop';
const PRIMARY = '#830283';
const INK_PLUM = '#4B004B';

export function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = String(email || '').trim().toLowerCase();
  if (!trimmed || !trimmed.includes('@')) return null;
  return trimmed;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  const trimmed = String(phone || '').trim();
  if (!trimmed) return null;
  return normalizePhoneTarget(trimmed);
}

function isRegisteredType(userType: string): boolean {
  return userType === 'retail' || userType === 'wholesale';
}

function isGuestOrConvertReady(userType: string): boolean {
  return userType === 'guest';
}

export function isDeliverableEmail(email: string | null | undefined): boolean {
  const norm = normalizeEmail(email);
  if (!norm) return false;
  if (norm.endsWith('@guest.bloomingbuy.shop') || norm.endsWith('@noemail.bloomingbuy.internal')) {
    return false;
  }
  return true;
}

export async function findOrCreateGuestCustomer(input: {
  name: string;
  email?: string | null;
  phone: string;
}): Promise<User> {
  const name = String(input.name || '').trim() || 'Guest';
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);

  if (!email && !phone) {
    throw Object.assign(new Error('Email or phone is required'), { status: 400 });
  }

  const byEmail = email ? await prisma.user.findUnique({ where: { email } }) : null;
  const byPhone = phone ? await prisma.user.findUnique({ where: { phone } }) : null;

  // Existing retail/wholesale with same email/phone — reuse, do not create guest.
  const registered = [byEmail, byPhone].find((u) => u && isRegisteredType(u.userType));
  if (registered) {
    await ensureCustomerForUser(registered.id);
    return registered;
  }

  const existingGuest = [byEmail, byPhone].find((u) => u && isGuestOrConvertReady(u.userType));
  if (existingGuest) {
    const updated = await prisma.user.update({
      where: { id: existingGuest.id },
      data: {
        name,
        ...(email && (!existingGuest.email || !isDeliverableEmail(existingGuest.email)) ? { email } : {}),
        ...(phone && !existingGuest.phone ? { phone } : {}),
        accountStatus: 'active',
      },
    });
    await ensureCustomerForUser(updated.id);
    return updated;
  }

  // Email and phone point at different users (edge case) — prefer not to overwrite.
  if (byEmail && byPhone && byEmail.id !== byPhone.id) {
    throw Object.assign(
      new Error('Email and phone belong to different accounts. Please use one contact method.'),
      { status: 409 },
    );
  }

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        id: generateEntityId(),
        name,
        email,
        phone,
        passwordHash: null,
        userType: 'guest',
        accountStatus: 'active',
      },
    });
    await tx.customer.create({ data: { userId: created.id } });
    return created;
  });

  return user;
}

export async function convertGuestToRetail(
  userId: string,
  opts?: { passwordHash?: string; emailVerified?: boolean },
): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }
  if (user.userType !== 'guest') {
    return user;
  }

  return prisma.user.update({
    where: { id: userId },
    data: {
      userType: 'retail',
      ...(opts?.passwordHash ? { passwordHash: opts.passwordHash } : {}),
      ...(opts?.emailVerified != null ? { emailVerified: opts.emailVerified } : {}),
    },
  });
}

function benefitsListHtml(): string {
  const items = [
    { title: 'Bloom Points', desc: 'Earn rewards on every eligible purchase and redeem for discounts.' },
    { title: 'Flash sales', desc: 'Get early access to limited-time deals before they sell out.' },
    { title: 'Saved addresses', desc: 'Checkout faster with Pathao-verified delivery addresses.' },
    { title: 'Order history', desc: 'Track, reorder, and manage every purchase in one place.' },
    { title: 'Wishlist', desc: 'Save products you love and buy when the price is right.' },
    { title: 'Support chat', desc: 'Message Blooming Buy support directly from your account.' },
  ];
  return items
    .map(
      (i) => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #EFE5D5;">
        <div style="font-weight:700;color:${INK_PLUM};font-size:15px;">${i.title}</div>
        <div style="color:#6E5A7A;font-size:13px;margin-top:2px;">${i.desc}</div>
      </td>
    </tr>`,
    )
    .join('');
}

export async function sendGuestBenefitsEmail(user: {
  email?: string | null;
  name?: string | null;
}): Promise<boolean> {
  if (!isDeliverableEmail(user.email)) return false;
  const targetEmail = normalizeEmail(user.email)!;
  const firstName = (user.name || 'there').split(' ')[0];
  const registerUrl = `${CLIENT.replace(/\/$/, '')}/en/auth/register`;
  const body = `
    <h2 style="margin:0 0 8px;color:${INK_PLUM};font-size:22px;font-weight:800;">You're shopping as a guest</h2>
    <p style="color:#2D1F36;font-size:15px;margin:0 0 20px;line-height:1.65;">
      Hi ${firstName}, thanks for ordering with Blooming Buy. Create a free account to unlock member benefits — and your guest order will automatically attach to your account:
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
      ${benefitsListHtml()}
    </table>
    <div style="text-align:center;margin:8px 0 16px;">
      <a href="${registerUrl}" style="display:inline-block;padding:14px 28px;background:${PRIMARY};color:#ffffff;border-radius:999px;text-decoration:none;font-weight:700;font-size:14.5px;">
        Create your Blooming Buy account &rarr;
      </a>
    </div>
    <p style="color:#6E5A7A;font-size:12px;text-align:center;margin:0;">
      Sign up with the same email address from your order and your complete order history will appear automatically.
    </p>`;
  return sendMail(targetEmail, 'Unlock Bloom Points & more — create your Blooming Buy account', emailWrapper(body), 'guest_benefits');
}

export async function sendGuestPromoEmail(
  user: { email?: string | null; name?: string | null },
  template: 'benefits' | 'promo' | 'register_reminder',
): Promise<boolean> {
  if (!user.email) return false;
  if (template === 'benefits') return sendGuestBenefitsEmail(user);

  const firstName = (user.name || 'there').split(' ')[0];
  const registerUrl = `${CLIENT.replace(/\/$/, '')}/en/auth/register`;

  if (template === 'promo') {
    const body = `
      <h2 style="margin:0 0 8px;color:${INK_PLUM};font-size:22px;font-weight:800;">A little something for you, ${firstName}</h2>
      <p style="color:#2D1F36;font-size:15px;margin:0 0 20px;line-height:1.65;">
        Register on Blooming Buy to earn Bloom Points on future orders, get flash-sale alerts, and keep your order history in one place.
      </p>
      <div style="text-align:center;">
        <a href="${registerUrl}" style="display:inline-block;padding:14px 28px;background:${PRIMARY};color:#ffffff;border-radius:999px;text-decoration:none;font-weight:700;font-size:14.5px;">
          Register &amp; start earning &rarr;
        </a>
      </div>`;
    return sendMail(user.email, 'Blooming Buy — register and start earning Bloom Points', emailWrapper(body), 'guest_promo');
  }

  const body = `
    <h2 style="margin:0 0 8px;color:${INK_PLUM};font-size:22px;font-weight:800;">Keep your Blooming Buy order history</h2>
    <p style="color:#2D1F36;font-size:15px;margin:0 0 20px;line-height:1.65;">
      Hi ${firstName}, create your free Blooming Buy account with this email address to keep all your orders, wishlists, and Bloom Points in one place.
    </p>
    <div style="text-align:center;">
      <a href="${registerUrl}" style="display:inline-block;padding:14px 28px;background:${PRIMARY};color:#ffffff;border-radius:999px;text-decoration:none;font-weight:700;font-size:14.5px;">
        Finish registration &rarr;
      </a>
    </div>`;
  return sendMail(user.email, 'Reminder: create your Blooming Buy account', emailWrapper(body), 'guest_register_reminder');
}
