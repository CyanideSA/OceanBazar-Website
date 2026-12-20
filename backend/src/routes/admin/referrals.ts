import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

const router = Router();

/**
 * GET /api/admin/referrals
 * Full Admin CRM referral analytics: KPI summary, top referrers leaderboard, and recent referral signups.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();

    const [codes, events] = await Promise.all([
      prisma.referral_codes.findMany({
        orderBy: [{ signupCount: 'desc' }, { clickCount: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      }),
      prisma.referral_events.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const userIds = Array.from(
      new Set([
        ...codes.map((c) => c.userId),
        ...events.map((e) => e.referrerId),
        ...events.map((e) => e.referredId),
      ].filter(Boolean)),
    );

    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true, phone: true, createdAt: true },
        })
      : [];

    const userMap = new Map(users.map((u) => [u.id, u]));

    const summary = {
      totalCodes: codes.length,
      totalClicks: codes.reduce((sum, c) => sum + Number(c.clickCount || 0), 0),
      totalSignups: codes.reduce((sum, c) => sum + Number(c.signupCount || 0), 0),
      totalPointsAwarded: codes.reduce((sum, c) => sum + Number(c.earnedPoints || 0), 0),
    };

    const topReferrers = codes
      .map((c) => {
        const u = userMap.get(c.userId);
        return {
          id: c.id,
          code: c.code,
          userId: c.userId,
          userName: u?.name || 'Customer',
          userEmail: u?.email || null,
          userPhone: u?.phone || null,
          clickCount: c.clickCount,
          signupCount: c.signupCount,
          earnedPoints: c.earnedPoints,
          createdAt: c.createdAt,
        };
      })
      .filter((row) =>
        !q ||
        row.code.toLowerCase().includes(q) ||
        row.userName.toLowerCase().includes(q) ||
        String(row.userEmail || '').toLowerCase().includes(q),
      );

    const formattedEvents = events
      .map((e) => {
        const referrer = userMap.get(e.referrerId);
        const referred = userMap.get(e.referredId);
        return {
          id: e.id,
          code: e.code,
          event: e.event,
          pointsAwarded: e.pointsAwarded,
          createdAt: e.createdAt,
          referrer: {
            id: e.referrerId,
            name: referrer?.name || 'Customer',
            email: referrer?.email || null,
          },
          referred: {
            id: e.referredId,
            name: referred?.name || 'New Customer',
            email: referred?.email || null,
            phone: referred?.phone || null,
          },
        };
      })
      .filter((row) =>
        !q ||
        row.code.toLowerCase().includes(q) ||
        row.referrer.name.toLowerCase().includes(q) ||
        row.referred.name.toLowerCase().includes(q) ||
        String(row.referred.email || '').toLowerCase().includes(q),
      );

    res.json({
      summary,
      topReferrers,
      events: formattedEvents,
    });
  } catch (err: any) {
    console.error('[admin/referrals GET]', err);
    res.status(500).json({ error: 'Failed to load referral tracking data' });
  }
});

export default router;
