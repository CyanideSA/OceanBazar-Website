import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';

import { generateEntityId } from '../utils/hexId';
import { normalizePhoneTarget } from '../utils/phoneNormalize';
import { validatePassword } from '../utils/passwordRules';
import { ensureCustomerForUser } from './customerService';
import { env } from '../config/env';
import { sendOtpEmail, sendPasswordChangedEmail } from './emailService';
import { sendOtpSms, sendPasswordChangedSms } from './smsService';


// ─── OTP ──────────────────────────────────────────────────────────────────────

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function sendOtp(target: string, type: 'login' | 'forgot_password' | 'verify_email'): Promise<string> {
  target = normalizePhoneTarget(target);
  const otp = generateOtp();
  const expiresAt = new Date(Date.now() + (Number(process.env.OTP_EXPIRE_MINUTES) || 10) * 60_000);

  // Invalidate previous unused OTPs for same target + type
  await prisma.otpCode.updateMany({
    where: { target, type, used: false },
    data: { used: true },
  });

  await prisma.otpCode.create({
    data: { target, code: otp, type, expiresAt },
  });

  // Keep the terminal helper for development without leaking OTPs in production logs.
  if (process.env.NODE_ENV !== 'production' || process.env.OTP_TERMINAL_ONLY === 'true') {
    console.log(`\n╔══════════════════════════════════╗`);
    console.log(`║  OTP CODE [${type.toUpperCase().padEnd(15)}]    ║`);
    console.log(`║  Target : ${target.padEnd(22)}║`);
    console.log(`║  Code   : ${otp.padEnd(22)}  ║`);
    console.log(`╚══════════════════════════════════╝\n`);
  }

  // If not terminal-only, send real email/SMS
  if (process.env.OTP_TERMINAL_ONLY !== 'true') {
    const isEmail = target.includes('@');
    const sent = isEmail
      ? await sendEmailOtp(target, otp, type)
      : await sendSmsOtp(target, otp, type);


    if (!sent) {
      console.error(`[otp] Delivery failed for ${isEmail ? 'email' : 'phone'} target ${target}`);
    }
  }

  return otp;
}

export async function verifyOtp(
  target: string,
  code: string,
  type: 'login' | 'forgot_password' | 'verify_email'
): Promise<boolean> {
  target = normalizePhoneTarget(target);
  const record = await prisma.otpCode.findFirst({
    where: {
      target,
      type,
      used: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.code !== code) return false;

  await prisma.otpCode.update({ where: { id: record.id }, data: { used: true } });
  return true;
}

// ─── JWT ──────────────────────────────────────────────────────────────────────

export function issueAccessToken(userId: string, userType: string): string {
  return jwt.sign(
    { userId, user_id: userId, userType },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES || '15m' } as jwt.SignOptions
  );
}

export function issueRefreshToken(userId: string): string {
  return jwt.sign(
    { userId },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES || '7d' } as jwt.SignOptions
  );
}

// ─── Guest & newsletter history linking by email ─────────────────────────────

function normalizeEmailAddress(email?: string | null): string | undefined {
  const cleaned = String(email || '').trim().toLowerCase();
  return cleaned ? cleaned : undefined;
}

async function mergeGuestRecordsIntoUser(
  targetUserId: string,
  opts: { email?: string | null; phone?: string | null },
) {
  const email = normalizeEmailAddress(opts.email);
  const phone = opts.phone ? normalizePhoneTarget(opts.phone) : undefined;

  // 1. Link any catalog newsletter subscription matching this email
  if (email) {
    try {
      await prisma.$executeRaw`
        UPDATE catalog_newsletter_subscribers
        SET user_id = ${targetUserId}, updated_at = NOW()
        WHERE LOWER(email) = ${email}
          AND (user_id IS NULL OR user_id <> ${targetUserId})
      `;
    } catch { /* newsletter table may not exist yet */ }
  }

  // 2. Find any other guest-only user rows sharing this email or phone and merge their orders/addresses
  const guestMatches = await prisma.user.findMany({
    where: {
      id: { not: targetUserId },
      userType: 'guest',
      passwordHash: null,
      OR: [
        ...(email ? [{ email: { equals: email, mode: 'insensitive' as const } }] : []),
        ...(phone ? [{ phone }] : []),
      ],
    },
    select: { id: true },
  });

  if (guestMatches.length === 0) return;

  for (const guest of guestMatches) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.order.updateMany({ where: { userId: guest.id }, data: { userId: targetUserId } });
        await tx.savedAddress.updateMany({ where: { userId: guest.id }, data: { userId: targetUserId, isDefault: false } });
        await tx.paymentTransaction.updateMany({ where: { userId: guest.id }, data: { userId: targetUserId } }).catch(() => {});
        // Release unique email/phone on the merged guest shell and deactivate it
        await tx.user.update({
          where: { id: guest.id },
          data: { email: null, phone: null, accountStatus: 'suspended' },
        });
      });
    } catch (err) {
      console.warn('[authService] guest order merge skipped for', guest.id, err);
    }
  }
}

// ─── User upsert / login ──────────────────────────────────────────────────────

export async function findOrCreateUserByEmail(rawEmail: string) {
  const email = normalizeEmailAddress(rawEmail) || rawEmail.trim().toLowerCase();
  let user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (!user) {
    user = await prisma.user.create({
      data: { id: generateEntityId(), name: email.split('@')[0], email, userType: 'retail' },
    });
    await ensureCustomerForUser(user.id);
  } else {
    if (user.userType === 'guest') {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { userType: 'retail', email, emailVerified: true },
      });
    }
    await ensureCustomerForUser(user.id);
  }
  await mergeGuestRecordsIntoUser(user.id, { email: user.email, phone: user.phone });
  return user;
}

export async function findOrCreateUserByPhone(phone: string) {
  phone = normalizePhoneTarget(phone);
  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    user = await prisma.user.create({
      data: { id: generateEntityId(), name: phone, phone },
    });
    await ensureCustomerForUser(user.id);
  } else {
    await ensureCustomerForUser(user.id);
  }
  return user;
}

export async function registerUser(data: {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  userType?: 'retail' | 'wholesale';
}) {
  const pwCheck = validatePassword(data.password);
  if (!pwCheck.valid) {
    throw Object.assign(new Error('Weak password: ' + pwCheck.errors.join(', ')), { status: 400 });
  }

  const normalizedEmail = normalizeEmailAddress(data.email);
  const normalizedPhone = data.phone ? normalizePhoneTarget(data.phone) : undefined;

  if (!normalizedEmail && !normalizedPhone) {
    throw Object.assign(new Error('Email or phone required'), { status: 400 });
  }

  const byEmail = normalizedEmail
    ? await prisma.user.findFirst({ where: { email: { equals: normalizedEmail, mode: 'insensitive' } } })
    : null;
  const byPhone = normalizedPhone
    ? await prisma.user.findUnique({ where: { phone: normalizedPhone } })
    : null;

  const isGuestAccount = (u: { userType: string; passwordHash: string | null } | null) =>
    Boolean(u && u.userType === 'guest' && !u.passwordHash);

  if (byEmail && !isGuestAccount(byEmail)) {
    throw Object.assign(new Error('Email already registered'), { status: 409 });
  }
  if (byPhone && !isGuestAccount(byPhone)) {
    throw Object.assign(new Error('Phone already registered'), { status: 409 });
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const targetType = data.userType || 'retail';

  // Prefer upgrading the email-matched guest account in-place so all old & running orders stay attached immediately!
  const guestToUpgrade = (byEmail && isGuestAccount(byEmail) ? byEmail : null)
    || (byPhone && isGuestAccount(byPhone) ? byPhone : null);

  let user;
  if (guestToUpgrade) {
    // If both email and phone matched DIFFERENT guest shells, free the second shell's phone/email first
    const secondaryGuest =
      byEmail && byPhone && byEmail.id !== byPhone.id
        ? (guestToUpgrade.id === byEmail.id ? byPhone : byEmail)
        : null;

    user = await prisma.$transaction(async (tx) => {
      if (secondaryGuest) {
        await tx.order.updateMany({ where: { userId: secondaryGuest.id }, data: { userId: guestToUpgrade.id } });
        await tx.savedAddress.updateMany({ where: { userId: secondaryGuest.id }, data: { userId: guestToUpgrade.id, isDefault: false } });
        await tx.user.update({
          where: { id: secondaryGuest.id },
          data: { email: null, phone: null, accountStatus: 'suspended' },
        });
      }
      const upgraded = await tx.user.update({
        where: { id: guestToUpgrade.id },
        data: {
          name: data.name || guestToUpgrade.name,
          ...(normalizedEmail ? { email: normalizedEmail } : {}),
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          passwordHash,
          userType: targetType,
          accountStatus: 'active',
        },
      });
      return upgraded;
    });
    await ensureCustomerForUser(user.id);
  } else {
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          id: generateEntityId(),
          name: data.name,
          email: normalizedEmail,
          phone: normalizedPhone,
          passwordHash,
          userType: targetType,
        },
      });
      await tx.customer.create({ data: { userId: created.id } });
      return created;
    });
  }

  await mergeGuestRecordsIntoUser(user.id, { email: normalizedEmail, phone: normalizedPhone });
  return user;
}

export async function loginWithPassword(identifier: string, password: string) {
  const isEmail = identifier.includes('@');
  const lookup = isEmail ? identifier.trim().toLowerCase() : normalizePhoneTarget(identifier);
  const user = isEmail
    ? await prisma.user.findFirst({ where: { email: { equals: lookup, mode: 'insensitive' } } })
    : await prisma.user.findUnique({ where: { phone: lookup } });

  if (!user || !user.passwordHash) {
    throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  }

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) throw Object.assign(new Error('Invalid credentials'), { status: 401 });
  if (user.accountStatus === 'suspended') {
    throw Object.assign(new Error('Account suspended'), { status: 403 });
  }

  return user;
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  if (user.passwordHash) {
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) throw Object.assign(new Error('Current password incorrect'), { status: 400 });
  }

  const pwCheck = validatePassword(newPassword);
  if (!pwCheck.valid) {
    throw Object.assign(new Error('Weak password: ' + pwCheck.errors.join(', ')), { status: 400 });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

  // Notify user of password change
  if (user.email) await sendPasswordChangeNotification(user.email, 'email');
  if (user.phone) await sendPasswordChangeNotification(user.phone, 'sms');
}

export async function resetPassword(target: string, newPassword: string) {
  const pwCheck = validatePassword(newPassword);
  if (!pwCheck.valid) {
    throw Object.assign(new Error('Weak password: ' + pwCheck.errors.join(', ')), { status: 400 });
  }

  const isEmail = target.includes('@');
  const lookup = isEmail ? target : normalizePhoneTarget(target);
  const user = isEmail
    ? await prisma.user.findUnique({ where: { email: lookup } })
    : await prisma.user.findUnique({ where: { phone: lookup } });

  if (!user) throw Object.assign(new Error('User not found'), { status: 404 });

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

  if (user.email) await sendPasswordChangeNotification(user.email, 'email');
  if (user.phone) await sendPasswordChangeNotification(user.phone, 'sms');

  return user;
}

// ─── Social auth ──────────────────────────────────────────────────────────────

export async function upsertSocialUser(profile: {
  provider: 'google' | 'facebook' | 'instagram';
  providerId: string;
  name: string;
  email?: string;
  accessToken: string;
}) {
  let socialAccount = await prisma.socialAccount.findUnique({
    where: { provider_providerId: { provider: profile.provider, providerId: profile.providerId } },
    include: { user: true },
  });

  if (socialAccount) {
    await prisma.socialAccount.update({
      where: { id: socialAccount.id },
      data: { accessToken: profile.accessToken },
    });
    await ensureCustomerForUser(socialAccount.user.id);
    return socialAccount.user;
  }

  // Try to link to existing user by email (including guest accounts)
  const normalizedEmail = normalizeEmailAddress(profile.email);
  let user = normalizedEmail
    ? await prisma.user.findFirst({ where: { email: { equals: normalizedEmail, mode: 'insensitive' } } })
    : null;

  if (!user) {
    user = await prisma.user.create({
      data: {
        id: generateEntityId(),
        name: profile.name,
        email: normalizedEmail,
        userType: 'retail',
      },
    });
    await ensureCustomerForUser(user.id);
  } else {
    if (user.userType === 'guest') {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          userType: 'retail',
          name: user.name || profile.name,
          email: normalizedEmail || user.email,
          emailVerified: true,
        },
      });
    }
    await ensureCustomerForUser(user.id);
  }

  await mergeGuestRecordsIntoUser(user.id, { email: normalizedEmail || user.email, phone: user.phone });

  await prisma.socialAccount.create({
    data: {
      userId: user.id,
      provider: profile.provider,
      providerId: profile.providerId,
      accessToken: profile.accessToken,
    },
  });

  return user;
}

async function sendEmailOtp(email: string, otp: string, type: string): Promise<boolean> {
  return sendOtpEmail(email, otp, type);
}

async function sendSmsOtp(phone: string, otp: string, type: string): Promise<boolean> {
  return sendOtpSms(phone, otp, type);
}

async function sendPasswordChangeNotification(target: string, channel: 'email' | 'sms') {
  if (channel === 'email') {
    await sendPasswordChangedEmail(target);
  } else {
    await sendPasswordChangedSms(target);
  }
}
