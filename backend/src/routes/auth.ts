import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import {
  sendOtp, verifyOtp,
  registerUser, loginWithPassword,
  findOrCreateUserByEmail, findOrCreateUserByPhone,
  issueAccessToken,
  changePassword, resetPassword, upsertSocialUser,
} from '../services/authService';
import { requireAuth } from '../middleware/auth';
import { emitAdminEvent } from '../lib/adminEvents';
import { authLimiter, otpLimiter } from '../middleware/rateLimiter';
import { prisma } from '../lib/prisma';

import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as FacebookStrategy } from 'passport-facebook';
import { verifyFirebaseToken } from '../services/firebaseService';
import { verifyRecaptchaToken } from '../services/recaptchaService';
import {
  issueRefreshSession,
  rotateRefreshSession,
  revokeRefreshSessionByToken,
  getLoginVerificationDecision,
} from '../services/userSessionService';
import { buildGoogleHandoffHtml, googleHandoffContentSecurityPolicy } from '../lib/googleHandoff';
import { applyReferralCodeForNewUser } from './referral';

const router = Router();

/** Native / Expo clients send X-Client-Platform: mobile (or body.clientPlatform). */
function isMobileClient(req: Request): boolean {
  const header = String(req.headers['x-client-platform'] || '').toLowerCase();
  if (header === 'mobile') return true;
  const bodyPlatform = String((req.body as { clientPlatform?: string } | undefined)?.clientPlatform || '').toLowerCase();
  return bodyPlatform === 'mobile';
}

function authTokenPayload(
  req: Request,
  access: string,
  refresh: string,
  extra: Record<string, unknown> = {},
) {
  if (isMobileClient(req)) {
    return { access, refreshToken: refresh, refresh, ...extra };
  }
  return { access, ...extra };
}

/** HttpOnly refresh cookie — must survive laptop sleep / browser reopen. */
function refreshCookieOptions() {
  const secure =
    process.env.NODE_ENV === 'production' ||
    process.env.TRUST_PROXY === '1' ||
    process.env.COOKIE_SECURE === 'true';
  const domain = (process.env.COOKIE_DOMAIN || '').trim() || undefined;
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: '/',
    maxAge: 7 * 86400_000,
    ...(domain ? { domain } : {}),
  };
}

function liteAccessCookieOptions() {
  return { ...refreshCookieOptions(), maxAge: 55 * 60_000 };
}

/** Shared apex cookies so live + lite stay in sync for login/logout. */
function setSharedSessionCookies(res: Response, access: string, refresh: string) {
  res
    .cookie('refreshToken', refresh, refreshCookieOptions())
    .cookie('ob_lite_access', access, liteAccessCookieOptions())
    .cookie('ob_lite_refresh', refresh, refreshCookieOptions());
}

function clearSharedSessionCookies(res: Response) {
  const clearOpts = refreshCookieOptions();
  res
    .clearCookie('refreshToken', clearOpts)
    .clearCookie('ob_lite_access', clearOpts)
    .clearCookie('ob_lite_refresh', clearOpts);
}

// ─── Setup Passport strategies (only if real OAuth creds are configured) ─────

const hasGoogle = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  && !process.env.GOOGLE_CLIENT_ID.startsWith('your_'));
const hasFacebook = !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET
  && !process.env.FACEBOOK_APP_ID.startsWith('your_'));

if (hasGoogle) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackURL: process.env.GOOGLE_CALLBACK_URL!,
      },
      async (_at, _rt, profile, done) => {
        try {
          const user = await upsertSocialUser({
            provider: 'google',
            providerId: profile.id,
            name: profile.displayName,
            email: profile.emails?.[0]?.value,
            accessToken: _at,
          });
          done(null, user);
        } catch (e) {
          done(e as Error);
        }
      }
    )
  );
}

if (hasFacebook) {
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FACEBOOK_APP_ID!,
        clientSecret: process.env.FACEBOOK_APP_SECRET!,
        callbackURL: process.env.FACEBOOK_CALLBACK_URL!,
        profileFields: ['id', 'displayName', 'emails'],
      },
      async (_at, _rt, profile, done) => {
        try {
          const user = await upsertSocialUser({
            provider: 'facebook',
            providerId: profile.id,
            name: profile.displayName,
            email: profile.emails?.[0]?.value,
            accessToken: _at,
          });
          done(null, user);
        } catch (e) {
          done(e as Error);
        }
      }
    )
  );
}

// ─── POST /api/auth/register ──────────────────────────────────────────────────

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name required'),
    body('email').optional({ values: 'falsy' }).isEmail(),
    body('phone').optional({ values: 'falsy' }).customSanitizer((v) => {
      if (typeof v !== 'string' || !v.trim()) return v;
      // Normalize BD local formats before mobile validation
      const t = v.trim();
      if (t.includes('@')) return t;
      let digits = t.replace(/[^\d+]/g, '');
      if (digits.startsWith('+')) return digits;
      if (digits.startsWith('00')) digits = digits.slice(2);
      if (digits.startsWith('88') && digits.length >= 11) return `+${digits}`;
      if (digits.startsWith('0')) return `+880${digits.slice(1)}`;
      return `+880${digits}`;
    }).isMobilePhone('any'),
    body('password').notEmpty(),
  ],
  async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }
    try {
      const recaptchaToken = (req.body as { recaptchaToken?: string }).recaptchaToken;
      const captcha = await verifyRecaptchaToken(recaptchaToken || '', 'register', {
        isMobile: isMobileClient(req),
        deviceId: String(req.headers['x-device-id'] || ''),
      });
      if (!captcha.ok) {
        res.status(403).json({ error: 'reCAPTCHA verification failed', reason: captcha.reason });
        return;
      }
      console.log(`[AUTH] Register attempt for email: ${req.body.email}, phone: ${req.body.phone}`);
      const user = await registerUser(req.body);
      console.log(`[AUTH] Register successful for user: ${user.id}, email: ${user.email}, phone: ${user.phone}`);
      const referralCode = (req.body as { referralCode?: string }).referralCode;
      const referralResult = referralCode ? await applyReferralCodeForNewUser(user.id, referralCode) : null;
      try { emitAdminEvent('admin:user:new', { userId: user.id, userType: user.userType }); } catch { /* non-fatal */ }
      try {
        const { enrollAccountForCatalogNewsletter } = await import('../services/catalogNewsletter');
        void enrollAccountForCatalogNewsletter({
          email: user.email,
          userId: user.id,
          name: user.name,
        });
      } catch { /* non-fatal */ }
      const access = issueAccessToken(user.id, user.userType);
      const refresh = await issueRefreshSession(user.id, req);
      setSharedSessionCookies(res, access, refresh);
      res.json(authTokenPayload(req, access, refresh, {
        user: sanitizeUser(user),
        ...(referralResult?.applied ? { referralApplied: referralResult } : {}),
      }));
    } catch (e: unknown) {
      const err = e as Error & { status?: number };
      console.error(`[AUTH] Register failed for email: ${req.body.email}, phone: ${req.body.phone}, error: ${err.message}`);
      res.status(err.status || 500).json({ error: err.message });
    }
  }
);

// ─── POST /api/auth/send-otp ──────────────────────────────────────────────────

router.post('/send-otp', otpLimiter, async (req: Request, res: Response) => {
  const { target, type = 'login' } = req.body as { target: string; type: string };
  if (!target) { res.status(400).json({ error: 'target (email or phone) required' }); return; }
  await sendOtp(target, type as 'login' | 'forgot_password' | 'verify_email');
  res.json({ message: 'Verification code sent to your configured email or phone channel.' });
});

// ─── POST /api/auth/verify-otp ────────────────────────────────────────────────

router.post('/verify-otp', authLimiter, async (req: Request, res: Response) => {
  const { target, code, type = 'login', referralCode } = req.body as { target: string; code: string; type?: string; referralCode?: string };
  if (!target || !code) { res.status(400).json({ error: 'target and code required' }); return; }

  const otpType = (type === 'verify_email' ? 'verify_email' : 'login') as 'login' | 'verify_email';
  const ok = await verifyOtp(target, code, otpType);
  if (!ok) { res.status(401).json({ error: 'Invalid or expired OTP' }); return; }

  // Any successful email OTP proves ownership of that address.
  if (target.includes('@')) {
    await prisma.user.updateMany({
      where: { email: target },
      data: { emailVerified: true },
    });
  }

  // For verify_email type, just confirm verification without creating a session
  if (otpType === 'verify_email') {
    res.json({ verified: true, message: 'OTP verified successfully' });
    return;
  }

  const isEmail = target.includes('@');
  const user = isEmail
    ? await findOrCreateUserByEmail(target)
    : await findOrCreateUserByPhone(target);

  const referralResult = referralCode ? await applyReferralCodeForNewUser(user.id, referralCode) : null;

  const access = issueAccessToken(user.id, user.userType);
  const refresh = await issueRefreshSession(user.id, req, { verified: true });
  setSharedSessionCookies(res, access, refresh);
  res.json(authTokenPayload(req, access, refresh, {
    user: sanitizeUser(user),
    ...(referralResult?.applied ? { referralApplied: referralResult } : {}),
  }));
});

// ─── POST /api/auth/login (password) ─────────────────────────────────────────

router.post('/login', authLimiter, async (req: Request, res: Response) => {
  const { identifier, password, recaptchaToken } = req.body as { identifier: string; password: string; recaptchaToken?: string };
  if (!identifier || !password) {
    res.status(400).json({ error: 'identifier and password required' });
    return;
  }
  try {
    const captcha = await verifyRecaptchaToken(recaptchaToken || '', 'login', {
      isMobile: isMobileClient(req),
      deviceId: String(req.headers['x-device-id'] || ''),
    });
    if (!captcha.ok) {
      res.status(403).json({ error: 'reCAPTCHA verification failed' });
      return;
    }
    console.log(`[AUTH] Login attempt for identifier: ${identifier}`);
    const user = await loginWithPassword(identifier, password);
    console.log(`[AUTH] Login successful for user: ${user.id}, email: ${user.email}, phone: ${user.phone}`);
    if (user.email) {
      const verification = await getLoginVerificationDecision(user.id, req);
      if (verification.required) {
        await sendOtp(user.email, 'login');
        res.status(202).json({
          requiresEmailOtp: true,
          verificationTarget: user.email,
          reason: verification.reason,
        });
        return;
      }
    }
    const access = issueAccessToken(user.id, user.userType);
    const refresh = await issueRefreshSession(user.id, req);
    setSharedSessionCookies(res, access, refresh);
    res.json(authTokenPayload(req, access, refresh, { user: sanitizeUser(user) }));
  } catch (e: unknown) {
    const err = e as Error & { status?: number };
    console.error(`[AUTH] Login failed for identifier: ${identifier}, error: ${err.message}`);
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────

router.post('/refresh', async (req: Request, res: Response) => {
  const token =
    req.cookies?.refreshToken ||
    req.cookies?.ob_lite_refresh ||
    (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);
  if (!token) { res.status(401).json({ error: 'No refresh token' }); return; }
  try {
    const payload = await rotateRefreshSession(token, req);
    if (!payload) { res.status(401).json({ error: 'Invalid refresh token' }); return; }
    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) { res.status(401).json({ error: 'User not found' }); return; }
    const access = issueAccessToken(user.id, user.userType);
    const refresh = await issueRefreshSession(user.id, req);
    setSharedSessionCookies(res, access, refresh);
    res.json(authTokenPayload(req, access, refresh));
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }
  res.json({ user: sanitizeUser(user) });
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────

router.post('/logout', async (req: Request, res: Response) => {
  const token =
    req.cookies?.refreshToken ||
    req.cookies?.ob_lite_refresh ||
    (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);
  if (token) await revokeRefreshSessionByToken(token);
  clearSharedSessionCookies(res);
  res.json({ message: 'Logged out' });
});

// ─── POST /api/auth/forgot-password ──────────────────────────────────────────

router.post('/forgot-password', otpLimiter, async (req: Request, res: Response) => {
  const { target } = req.body as { target: string };
  if (!target) { res.status(400).json({ error: 'Email or phone required' }); return; }
  await sendOtp(target, 'forgot_password');
  res.json({ message: 'Reset OTP sent.' });
});

// ─── POST /api/auth/reset-password ───────────────────────────────────────────

router.post('/reset-password', async (req: Request, res: Response) => {
  const { target, otp, newPassword } = req.body as { target: string; otp: string; newPassword: string };
  const ok = await verifyOtp(target, otp, 'forgot_password');
  if (!ok) { res.status(401).json({ error: 'Invalid or expired OTP' }); return; }
  try {
    await resetPassword(target, newPassword);
    res.json({ message: 'Password reset successfully.' });
  } catch (e: unknown) {
    const err = e as Error & { status?: number };
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── POST /api/auth/resend-verification ─────────────────────────────────────

router.post('/resend-verification', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
    if (!user) { res.status(404).json({ error: 'User not found' }); return; }
    if (user.emailVerified) { res.json({ success: true, message: 'Email is already verified' }); return; }
    if (!user.email) { res.status(400).json({ error: 'No email on file' }); return; }
    await sendOtp(user.email, 'verify_email' as any);
    res.json({ success: true, message: 'Verification OTP resent' });
  } catch (e: unknown) {
    const err = e as Error & { status?: number };
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── PUT /api/auth/change-password ───────────────────────────────────────────

router.put('/change-password', requireAuth, async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  try {
    await changePassword(req.user!.userId, currentPassword, newPassword);
    res.json({ message: 'Password changed. Notifications sent via email and SMS.' });
  } catch (e: unknown) {
    const err = e as Error & { status?: number };
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ─── GET /api/auth/google-handoff — zero-React Firebase redirect for lite handoff ─

router.get('/google-handoff', (req: Request, res: Response) => {
  const html = buildGoogleHandoffHtml(req);
  if (!html) {
    const hasFirebase =
      (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim() &&
      (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '').trim() &&
      (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim() &&
      (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '').trim();
    const msg = hasFirebase
      ? 'Invalid or missing handoff parameters. Use from=lite&next=<lite-url>.'
      : 'Google handoff is not configured (missing Firebase client env on API).';
    res.status(400).send(msg);
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', googleHandoffContentSecurityPolicy());
  res.send(html);
});

// ─── POST /api/auth/firebase — verify Firebase ID token and issue JWT ────────

router.post('/firebase', async (req: Request, res: Response) => {
  const { idToken, referralCode } = req.body as { idToken: string; referralCode?: string };
  if (!idToken) { res.status(400).json({ error: 'idToken required' }); return; }

  try {
    const fbUser = await verifyFirebaseToken(idToken);
    if (!fbUser) { res.status(401).json({ error: 'Invalid or expired Google sign-in token. Please try again.' }); return; }

    // Facebook sign-in is coming soon — enforce Google-only social login for now
    if (fbUser.provider === 'facebook.com') {
      res.status(400).json({ error: 'Facebook login is coming soon. Please continue with Google.' });
      return;
    }

    let provider: 'google' | 'phone';
    let user;

    if (fbUser.provider === 'phone') {
      if (!fbUser.phone) {
        res.status(401).json({ error: 'Firebase phone number is missing' });
        return;
      }
      provider = 'phone';
      user = await findOrCreateUserByPhone(fbUser.phone);
    } else {
      provider = 'google';
      user = await upsertSocialUser({
        provider: 'google',
        providerId: fbUser.uid,
        name: fbUser.name || (fbUser.email ? fbUser.email.split('@')[0] : 'Customer'),
        email: fbUser.email,
        accessToken: idToken,
      });
      if (fbUser.emailVerified && !user.emailVerified) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { emailVerified: true },
        });
      }
    }

    const referralResult = referralCode ? await applyReferralCodeForNewUser(user.id, referralCode) : null;

    const access = issueAccessToken(user.id, user.userType);
    const refresh = await issueRefreshSession(user.id, req);

    console.log(`[AUTH] Firebase login for uid: ${fbUser.uid}, provider: ${provider}, user: ${user.id}`);

    setSharedSessionCookies(res, access, refresh);
    res.json(authTokenPayload(req, access, refresh, {
      user: sanitizeUser(user),
      ...(referralResult?.applied ? { referralApplied: referralResult } : {}),
    }));
  } catch (e: unknown) {
    const err = e as Error;
    console.error('[AUTH] Firebase auth error:', err.message);
    res.status(500).json({ error: 'Google sign-in failed. Please try again.' });
  }
});

// ─── Social OAuth routes ──────────────────────────────────────────────────────

if (hasGoogle) {
  router.get('/social/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));
  router.get(
    '/social/google/callback',
    passport.authenticate('google', { session: false, failureRedirect: '/auth/login?error=social' }),
    socialCallback
  );
} else {
  // OAuth credentials not configured — do NOT mint demo users (that leaked into storefront login).
  router.get('/social/google', (_req: Request, res: Response) => {
    res.status(501).json({
      error: 'Google OAuth is not configured on the API. Use Firebase social login from the storefront.',
      code: 'SOCIAL_OAUTH_NOT_CONFIGURED',
    });
  });
}

if (hasFacebook) {
  router.get('/social/facebook', passport.authenticate('facebook', { scope: ['email'], session: false }));
  router.get(
    '/social/facebook/callback',
    passport.authenticate('facebook', { session: false, failureRedirect: '/auth/login?error=social' }),
    socialCallback
  );
} else {
  router.get('/social/facebook', (_req: Request, res: Response) => {
    res.status(501).json({
      error: 'Facebook OAuth is not configured on the API. Use Firebase social login from the storefront.',
      code: 'SOCIAL_OAUTH_NOT_CONFIGURED',
    });
  });
}

async function socialCallback(req: Request, res: Response) {
  const user = req.user as { id: string; userType: string } | undefined;
  if (!user) { res.redirect(`${process.env.CLIENT_URL}/auth/login?error=social`); return; }
  const access = issueAccessToken(user.id, user.userType);
  const refresh = await issueRefreshSession(user.id, req);
  setSharedSessionCookies(res, access, refresh);
  res.redirect(`${process.env.CLIENT_URL}/auth/callback?token=${access}`);
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function sanitizeUser(user: { id: string; name: string; email: string | null; phone: string | null; userType: string; accountStatus: string; preferredLang: string; emailVerified: boolean; profileImage: string | null; lifetimeSpend: unknown }) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    userType: user.userType,
    accountStatus: user.accountStatus,
    preferredLang: user.preferredLang,
    emailVerified: user.emailVerified,
    profileImage: user.profileImage,
    lifetimeSpend: Number(user.lifetimeSpend),
  };
}

export default router;
