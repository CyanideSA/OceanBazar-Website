import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

import bcrypt from 'bcryptjs';
import { requireRole } from '../../middleware/auth';
import { routeParam } from '../../utils/params';
import { recordAdminAudit } from '../../lib/adminAudit';
import { requireAdminReauth } from '../../middleware/adminReauth';
import { sendTeamInviteEmail } from '../../services/emailService';

const router = Router();

// GET /api/admin/team/members
router.get('/members', async (req: Request, res: Response) => {
  const page = parseInt(String(req.query.page || '1'));
  const limit = 20;
  const members = await prisma.adminUser.findMany({
    select: { id: true, name: true, username: true, email: true, role: true, active: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * limit,
    take: limit,
  });
  const total = await prisma.adminUser.count();
  res.json({ members, total, page, limit });
});

// GET /api/admin/team/members/:id
router.get('/members/:id', async (req: Request, res: Response) => {
  const member = await prisma.adminUser.findUnique({
    where: { id: parseInt(routeParam(req.params.id)) },
    select: { id: true, name: true, username: true, email: true, role: true, active: true, createdAt: true },
  });
  if (!member) { res.status(404).json({ error: 'Member not found' }); return; }
  res.json({ member });
});

// POST /api/admin/team/members — create staff/admin & send official Blooming Buy invite email
router.post('/members', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { name, username, email, password, role } = req.body || {};
    if (!name || !username || !email || !password) {
      res.status(400).json({ error: 'name, username, email, password required' });
      return;
    }

    // Only super_admin can create admin/super_admin
    const callerRole = req.admin!.role;
    if (role === 'super_admin' && callerRole !== 'super_admin') {
      res.status(403).json({ error: 'Only super_admin can create super_admin accounts' });
      return;
    }

    const cleanEmail = String(email).trim();
    const cleanUsername = String(username).trim();
    const cleanName = String(name).trim();

    const existing = await prisma.adminUser.findFirst({
      where: { OR: [{ username: cleanUsername }, { email: cleanEmail }] },
    });
    if (existing) { res.status(409).json({ error: 'Username or email already exists' }); return; }

    const passwordHash = await bcrypt.hash(String(password), 12);
    const member = await prisma.adminUser.create({
      data: {
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        passwordHash,
        role: (role as 'super_admin' | 'admin' | 'staff') || 'staff',
        mustChangePassword: true,
        twoFaEnabled: false,
        twoFaSecret: null,
      },
    });

    let inviterName = 'Blooming Buy Leadership';
    try {
      const inviter = await prisma.adminUser.findUnique({
        where: { id: req.admin!.adminId },
        select: { name: true },
      });
      if (inviter?.name) inviterName = inviter.name;
    } catch { /* non-fatal */ }

    const emailSent = await sendTeamInviteEmail({
      to: cleanEmail,
      name: cleanName,
      username: cleanUsername,
      password: String(password),
      role: member.role,
      invitedBy: inviterName,
    });

    await prisma.auditLog.create({
      data: {
        adminId: req.admin!.adminId,
        action: 'CREATE_TEAM_MEMBER',
        targetType: 'admin_user',
        targetId: String(member.id),
        details: { username: cleanUsername, role: member.role, emailSent },
      },
    });

    res.status(201).json({
      member: { id: member.id, name: member.name, username: member.username, email: member.email, role: member.role },
      emailSent,
    });
  } catch (err: any) {
    console.error('[team] create member failed:', err?.message || err);
    res.status(500).json({ error: 'Failed to invite team member' });
  }
});

// PUT /api/admin/team/members/:id — edit role/details/username
router.put('/members/:id', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const { name, username, email, role, active } = req.body;
    const targetId = parseInt(routeParam(req.params.id));

    // Prevent non-super_admin from editing super_admins
    if (req.admin!.role !== 'super_admin') {
      const target = await prisma.adminUser.findUnique({ where: { id: targetId } });
      if (target?.role === 'super_admin') {
        res.status(403).json({ error: 'Cannot edit super_admin accounts' });
        return;
      }
    }

    let cleanUsername: string | undefined;
    if (username !== undefined && String(username).trim()) {
      cleanUsername = String(username).trim();
      if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
        res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, ., _, -)' });
        return;
      }
      const clash = await prisma.adminUser.findFirst({
        where: { id: { not: targetId }, username: { equals: cleanUsername, mode: 'insensitive' } },
        select: { id: true },
      });
      if (clash) {
        res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
        return;
      }
    }

    const member = await prisma.adminUser.update({
      where: { id: targetId },
      data: {
        ...(name && { name: String(name).trim() }),
        ...(cleanUsername && { username: cleanUsername }),
        ...(email && { email: String(email).trim().toLowerCase() }),
        ...(role && { role: role as any }),
        ...(active !== undefined && { active: Boolean(active) }),
      },
    });

    await prisma.auditLog.create({
      data: {
        adminId: req.admin!.adminId,
        action: 'UPDATE_TEAM_MEMBER',
        targetType: 'admin_user',
        targetId: String(member.id),
        details: { name, username: cleanUsername, email, role, active },
      },
    });

    res.json({ member: { id: member.id, name: member.name, username: member.username, email: member.email, role: member.role, active: member.active } });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update team member' });
  }
});

// PUT /api/admin/team/members/:id/password — reset password
router.put('/members/:id/password', requireRole('super_admin', 'admin'), requireAdminReauth(), async (req: Request, res: Response) => {
  const { password } = req.body;
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  const targetId = parseInt(routeParam(req.params.id));
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.adminUser.update({ where: { id: targetId }, data: { passwordHash } });

  await prisma.auditLog.create({
    data: { adminId: req.admin!.adminId, action: 'RESET_PASSWORD', targetType: 'admin_user', targetId: String(targetId), details: {} },
  });

  res.json({ message: 'Password updated' });
});

// DELETE /api/admin/team/members/:id — deactivate (soft delete)
router.delete('/members/:id', requireRole('super_admin'), requireAdminReauth(), async (req: Request, res: Response) => {
  const targetId = parseInt(routeParam(req.params.id));
  if (targetId === req.admin!.adminId) {
    res.status(400).json({ error: 'Cannot deactivate your own account' });
    return;
  }
  await prisma.adminUser.update({ where: { id: targetId }, data: { active: false } });
  await prisma.auditLog.create({
    data: { adminId: req.admin!.adminId, action: 'DEACTIVATE_ADMIN', targetType: 'admin_user', targetId: String(targetId), details: {} },
  });
  res.json({ message: 'Member deactivated' });
});

// GET /api/admin/team/members/:id/sessions — device/session visibility
router.get('/members/:id/sessions', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const targetId = parseInt(routeParam(req.params.id));
  const sessions = await prisma.adminSession.findMany({
    where: { adminId: targetId },
    orderBy: { lastSeenAt: 'desc' },
    select: {
      deviceId: true,
      userAgent: true,
      ipAddress: true,
      createdAt: true,
      lastSeenAt: true,
      revokedAt: true,
    },
  });
  res.json({ sessions });
});

// POST /api/admin/team/members/:id/sessions/revoke-all — emergency lockout
router.post('/members/:id/sessions/revoke-all', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const targetId = parseInt(routeParam(req.params.id));
  const callerIsSuper = req.admin!.role === 'super_admin';
  const callerIsSelf = targetId === req.admin!.adminId;
  if (!callerIsSuper && !callerIsSelf) {
    res.status(403).json({ error: 'Only super_admin can revoke sessions for other members' });
    return;
  }
  const result = await prisma.adminSession.updateMany({
    where: { adminId: targetId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await recordAdminAudit(req, {
    action: 'REVOKE_ADMIN_SESSIONS',
    targetType: 'admin_user',
    targetId: String(targetId),
    details: { revokedSessions: result.count },
  });
  res.json({ revokedSessions: result.count });
});

export default router;
