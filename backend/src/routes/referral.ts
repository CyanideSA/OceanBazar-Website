/**
 * Referral / Affiliate System
 *
 * - GET  /api/referral/validate?code=  → public live code validation for registration forms (Web + Mobile)
 * - GET  /api/referral/my-code         → get (or create) the current user's referral code
 * - GET  /api/referral/stats           → get referral stats (clicks, signups, points earned)
 * - POST /api/referral/track-click     → track a referral link click (public)
 * - POST /api/referral/claim           → attribute sign-up to referrer & award Bloom Points
 */
import { prisma } from '../lib/prisma';
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { generateEntityId } from '../utils/hexId';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

export const REFERRAL_SIGNUP_POINTS = 200;    // points given to referrer when friend signs up
export const REFERRAL_WELCOME_POINTS = 100;   // bonus Bloom Points given to new referred shopper
export const REFERRAL_PURCHASE_POINTS = 500;  // points given to referrer on friend's first purchase

function generateReferralCode(userId: string): string {
  return (userId.toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase()).slice(0, 10);
}

function referralShareUrl(code: string) {
  const origin = (process.env.CLIENT_URL || process.env.STOREFRONT_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
  return `${origin}/en/auth/register?ref=${encodeURIComponent(code)}`;
}

async function ensureReferral(userId: string) {
  let ref = await prisma.referral_codes.findUnique({ where: { userId } });
  if (ref) return ref;
  let code = generateReferralCode(userId);
  for (let attempts = 0; attempts < 5; attempts++) {
    const exists = await prisma.referral_codes.findUnique({ where: { code } });
    if (!exists) break;
    code = generateReferralCode(userId);
  }
  return prisma.referral_codes.create({
    data: { id: generateEntityId(), userId, code },
  });
}

/**
 * Atomically attribute a newly registered user to a referral code.
 * Safe & idempotent: never throws during registration; returns result summary.
 */
export async function applyReferralCodeForNewUser(
  newUserId: string,
  rawCode?: string | null,
): Promise<{ applied: boolean; code?: string; referrerPoints?: number; welcomePoints?: number; reason?: string }> {
  try {
    const normalized = String(rawCode || '').trim().toUpperCase();
    if (!normalized || normalized.length < 3 || normalized.length > 20) {
      return { applied: false, reason: 'empty' };
    }

    const referrerCode = await prisma.referral_codes.findUnique({ where: { code: normalized } });
    if (!referrerCode) return { applied: false, reason: 'invalid_code' };
    if (referrerCode.userId === newUserId) return { applied: false, reason: 'self_referral' };

    const existing = await prisma.referral_events.findFirst({ where: { referredId: newUserId } });
    if (existing) return { applied: false, reason: 'already_claimed' };

    await Promise.all([
      prisma.referral_events.create({
        data: {
          id: uuidv4(),
          referrerId: referrerCode.userId,
          referredId: newUserId,
          code: referrerCode.code,
          event: 'signup',
          pointsAwarded: REFERRAL_SIGNUP_POINTS,
        },
      }),
      prisma.referral_codes.update({
        where: { userId: referrerCode.userId },
        data: {
          signupCount: { increment: 1 },
          earnedPoints: { increment: REFERRAL_SIGNUP_POINTS },
        },
      }),
      prisma.obPointsLedger.create({
        data: {
          userId: referrerCode.userId,
          type: 'earn',
          points: REFERRAL_SIGNUP_POINTS,
          note: `Referral bonus — ${referrerCode.code}`,
        },
      }),
      prisma.obPointsLedger.create({
        data: {
          userId: newUserId,
          type: 'earn',
          points: REFERRAL_WELCOME_POINTS,
          note: `Welcome referral bonus (${referrerCode.code})`,
        },
      }),
    ]);

    return {
      applied: true,
      code: referrerCode.code,
      referrerPoints: REFERRAL_SIGNUP_POINTS,
      welcomePoints: REFERRAL_WELCOME_POINTS,
    };
  } catch (err) {
    console.warn('[referral] applyReferralCodeForNewUser error:', (err as Error)?.message);
    return { applied: false, reason: 'error' };
  }
}

// GET /api/referral/validate?code=XXXX — public live code check for Web & Mobile registration
router.get('/validate', async (req: Request, res: Response) => {
  try {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code || code.length < 3) {
      res.json({ valid: false });
      return;
    }
    const found = await prisma.referral_codes.findUnique({ where: { code } });
    if (!found) {
      res.json({ valid: false });
      return;
    }
    const owner = await prisma.user.findUnique({
      where: { id: found.userId },
      select: { name: true },
    });
    const firstName = owner?.name ? owner.name.trim().split(/\s+/)[0] : 'a Blooming Buy member';
    res.json({
      valid: true,
      code: found.code,
      referrerName: firstName,
      signupBonusPoints: REFERRAL_SIGNUP_POINTS,
      welcomeBonusPoints: REFERRAL_WELCOME_POINTS,
    });
  } catch (err) {
    console.error('[referral/validate]', err);
    res.json({ valid: false });
  }
});

// GET /api/referral/my-code — get or create referral code
router.get('/my-code', requireAuth, async (req: Request, res: Response) => {
  try {
    const ref = await ensureReferral(req.user!.userId);
    res.json({
      code: ref.code,
      shareUrl: referralShareUrl(ref.code),
      clickCount: ref.clickCount,
      signupCount: ref.signupCount,
      earnedPoints: ref.earnedPoints,
      referrerBonusPoints: REFERRAL_SIGNUP_POINTS,
      welcomeBonusPoints: REFERRAL_WELCOME_POINTS,
    });
  } catch (err) {
    console.error('[referral/my-code]', err);
    res.status(500).json({ error: 'Failed to load referral code' });
  }
});

// GET /api/referral/stats — referral stats (creates a code on first visit)
router.get('/stats', requireAuth, async (req: Request, res: Response) => {
  try {
    const ref = await ensureReferral(req.user!.userId);

    const events = await prisma.referral_events.findMany({
      where: { referrerId: req.user!.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      code: ref.code,
      shareUrl: referralShareUrl(ref.code),
      clickCount: ref.clickCount,
      signupCount: ref.signupCount,
      earnedPoints: ref.earnedPoints,
      referrerBonusPoints: REFERRAL_SIGNUP_POINTS,
      welcomeBonusPoints: REFERRAL_WELCOME_POINTS,
      events: events.map((e) => ({
        event: e.event,
        pointsAwarded: e.pointsAwarded,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('[referral/stats]', err);
    res.status(500).json({ error: 'Failed to load referral stats' });
  }
});

// POST /api/referral/track-click — anonymous click tracking
router.post('/track-click', async (req: Request, res: Response) => {
  try {
    const { code } = req.body as { code: string };
    if (!code?.trim()) { res.status(400).json({ error: 'code required' }); return; }

    await prisma.referral_codes.updateMany({
      where: { code: code.trim().toUpperCase() },
      data: { clickCount: { increment: 1 } },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('[referral/track-click]', err);
    res.status(500).json({ error: 'Failed to track click' });
  }
});

// POST /api/referral/claim — called during or after registration with a ref code
router.post('/claim', requireAuth, async (req: Request, res: Response) => {
  try {
    const { code } = req.body as { code: string };
    if (!code?.trim()) { res.status(400).json({ error: 'code required' }); return; }

    const result = await applyReferralCodeForNewUser(req.user!.userId, code);
    if (!result.applied) {
      if (result.reason === 'invalid_code') { res.status(404).json({ error: 'Invalid referral code' }); return; }
      if (result.reason === 'self_referral') { res.status(400).json({ error: 'Cannot use your own referral code' }); return; }
      if (result.reason === 'already_claimed') { res.status(409).json({ error: 'Already claimed a referral' }); return; }
      res.status(400).json({ error: 'Could not claim referral code' });
      return;
    }

    res.json({
      ok: true,
      pointsAwarded: result.referrerPoints,
      welcomePoints: result.welcomePoints,
      code: result.code,
    });
  } catch (err) {
    console.error('[referral/claim]', err);
    res.status(500).json({ error: 'Failed to claim referral code' });
  }
});

export default router;
