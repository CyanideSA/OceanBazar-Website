import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { requireAdmin, requireRole } from '../../middleware/auth';
import { routeParam } from '../../utils/params';
import { uploadImage } from '../../services/cloudinaryService';
import {
  getSearchAnalytics,
  getRolePermissions,
  isSuperAdmin,
  listPendingChanges,
  reviewPendingChange,
  saveRolePermissions,
  getAdminFromReq,
} from '../../lib/adminGovernance';
import { prisma } from '../../lib/prisma';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

/** GET /api/admin/governance/permissions/all */
router.get('/permissions/all', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const [admin, staff] = await Promise.all([
      getRolePermissions('admin'),
      getRolePermissions('staff'),
    ]);
    res.json({ admin: admin || {}, staff: staff || {} });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/admin/governance/pending */
router.get('/pending', requireAdmin, requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const status = String(req.query.status || 'pending');
    const items = await listPendingChanges(status, 200);
    res.json({ items });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/admin/governance/pending/:id/review */
router.post('/pending/:id/review', requireAdmin, requireRole('super_admin'), async (req: Request, res: Response) => {
  const id = routeParam(req.params.id);
  const { approve, note, reapply } = req.body as { approve?: boolean; note?: string; reapply?: boolean };
  try {
    const result = await reviewPendingChange(id, !!approve, getAdminFromReq(req).adminId || '', note);
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    if (approve && reapply && result.row) {
      // Re-apply is module-specific; client can trigger after approval for now
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/admin/governance/permissions/:role */
router.get('/permissions/:role', requireAdmin, requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const role = routeParam(req.params.role);
    const custom = await getRolePermissions(role);
    res.json({ role, permissions: custom });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** PUT /api/admin/governance/permissions/:role */
router.put('/permissions/:role', requireAdmin, requireRole('super_admin'), async (req: Request, res: Response) => {
  try {
    const role = routeParam(req.params.role);
    if (role === 'super_admin') {
      res.status(400).json({ error: 'Super Admin permissions cannot be restricted' });
      return;
    }
    await saveRolePermissions(role, req.body.permissions, getAdminFromReq(req).adminId || '');
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/admin/governance/search-analytics */
router.get('/search-analytics', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const data = await getSearchAnalytics(500, 0);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/admin/governance/profile-image */
router.post('/profile-image', requireAdmin, upload.single('file'), async (req: Request, res: Response) => {
  const adminId = getAdminFromReq(req).adminId;
  if (!adminId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const adminIdNum = Number(adminId);
  try {
    if (!req.file) {
      await prisma.$executeRaw`UPDATE admin_users SET profile_image = NULL WHERE id = ${adminIdNum}`;
      res.json({ ok: true, profileImage: null });
      return;
    }
    const uploaded = await uploadImage(req.file.buffer, 'admin-avatars', { publicId: req.file.originalname });
    const url = uploaded.secureUrl;
    await prisma.$executeRaw`UPDATE admin_users SET profile_image = ${url} WHERE id = ${adminIdNum}`;
    res.json({ ok: true, profileImage: url });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/admin/governance/profile-image */
router.delete('/profile-image', requireAdmin, async (req: Request, res: Response) => {
  const adminId = getAdminFromReq(req).adminId;
  if (!adminId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const adminIdNum = Number(adminId);
  try {
    await prisma.$executeRaw`UPDATE admin_users SET profile_image = NULL WHERE id = ${adminIdNum}`;
    res.json({ ok: true, profileImage: null });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/admin/governance/me — Any authenticated admin member can read their own account details */
router.get('/me', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = Number(req.admin?.adminId || 0);
    if (!adminId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const admin = await prisma.adminUser.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        active: true,
        chatGreeting: true,
        profileImage: true,
        twoFaEnabled: true,
        createdAt: true,
      },
    });
    if (!admin) {
      res.status(404).json({ error: 'Admin account not found' });
      return;
    }
    res.json({ admin });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load profile' });
  }
});

/** PUT /api/admin/governance/me — Any authenticated admin member can change their username & own account details */
router.put('/me', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = Number(req.admin?.adminId || 0);
    if (!adminId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const current = await prisma.adminUser.findUnique({ where: { id: adminId } });
    if (!current) {
      res.status(404).json({ error: 'Admin account not found' });
      return;
    }

    const body = req.body || {};
    const updates: Record<string, any> = {};

    if (body.name !== undefined) {
      const cleanName = String(body.name || '').trim();
      if (cleanName.length < 2 || cleanName.length > 120) {
        res.status(400).json({ error: 'Full name must be between 2 and 120 characters.' });
        return;
      }
      updates.name = cleanName;
    }

    if (body.username !== undefined) {
      const cleanUsername = String(body.username || '').trim();
      if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
        res.status(400).json({
          error: 'Username must be 3–40 characters and contain only letters, numbers, dots, underscores, or hyphens.',
        });
        return;
      }
      if (cleanUsername.toLowerCase() !== current.username.toLowerCase()) {
        const clash = await prisma.adminUser.findFirst({
          where: {
            id: { not: adminId },
            username: { equals: cleanUsername, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (clash) {
          res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
          return;
        }
      }
      updates.username = cleanUsername;
    }

    if (body.email !== undefined) {
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (cleanEmail !== current.email.toLowerCase()) {
        const clash = await prisma.adminUser.findFirst({
          where: {
            id: { not: adminId },
            email: { equals: cleanEmail, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (clash) {
          res.status(409).json({ error: `Email "${cleanEmail}" is already in use by another account.` });
          return;
        }
      }
      updates.email = cleanEmail;
    }

    if (body.chatGreeting !== undefined) {
      const cleanGreeting = String(body.chatGreeting || '').trim().slice(0, 500);
      updates.chatGreeting = cleanGreeting || null;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'No account fields provided to update.' });
      return;
    }

    const updated = await prisma.adminUser.update({
      where: { id: adminId },
      data: updates,
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        active: true,
        chatGreeting: true,
        profileImage: true,
        twoFaEnabled: true,
        createdAt: true,
      },
    });

    await prisma.auditLog
      .create({
        data: {
          adminId,
          action: 'UPDATE_OWN_PROFILE',
          targetType: 'admin_user',
          targetId: String(adminId),
          details: {
            fields: Object.keys(updates),
            previousUsername: current.username !== updated.username ? current.username : undefined,
            newUsername: current.username !== updated.username ? updated.username : undefined,
          },
        },
      })
      .catch(() => {});

    res.json({ ok: true, admin: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update profile' });
  }
});

/** PUT /api/admin/governance/me/password — Any authenticated admin member can update their own password */
router.put('/me/password', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = Number(req.admin?.adminId || 0);
    if (!adminId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }
    if (String(newPassword).length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const admin = await prisma.adminUser.findUnique({ where: { id: adminId } });
    if (!admin) {
      res.status(404).json({ error: 'Admin account not found' });
      return;
    }
    const matches = await bcrypt.compare(String(currentPassword), admin.passwordHash);
    if (!matches) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const passwordHash = await bcrypt.hash(String(newPassword), 12);
    await prisma.adminUser.update({
      where: { id: adminId },
      data: { passwordHash, mustChangePassword: false },
    });
    await prisma.auditLog
      .create({
        data: {
          adminId,
          action: 'CHANGE_OWN_PASSWORD',
          targetType: 'admin_user',
          targetId: String(adminId),
          details: {},
        },
      })
      .catch(() => {});

    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update password' });
  }
});

export default router;
