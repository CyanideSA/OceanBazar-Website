import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { requireAuth } from '../middleware/auth';
import { generateEntityId } from '../utils/hexId';
import { ADMIN_PORTAL_URL, sendAdminAlertEmail } from '../services/emailService';

const router = Router();

router.use(requireAuth);

// POST /api/wholesale/apply
router.post('/apply', async (req: Request, res: Response) => {
  try {
    const {
      businessName,
      tradeLicense,
      address,
      notes,
      contactPerson,
      email,
      phone,
      businessType,
      expectedVolume,
    } = req.body as {
      businessName?: string;
      tradeLicense?: string;
      address?: string;
      notes?: string;
      contactPerson?: string;
      email?: string;
      phone?: string;
      businessType?: string;
      expectedVolume?: string;
    };

    if (!String(businessName ?? '').trim() || !String(tradeLicense ?? '').trim() || !String(address ?? '').trim()) {
      res.status(400).json({ error: 'businessName, tradeLicense, and address are required' });
      return;
    }

    const prismaAny = prisma as any;
    const existing = await prismaAny.wholesale_applications.findFirst({
      where: {
        user_id: req.user!.userId,
        status: { in: ['pending', 'approved'] },
      },
      orderBy: { created_at: 'desc' },
    });

    if (existing) {
      res.status(409).json({
        error: existing.status === 'approved'
          ? 'Wholesale access is already approved for this account'
          : 'A wholesale application is already pending review',
        application: existing,
      });
      return;
    }

    const userRow = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { name: true, email: true, phone: true },
    });

    const created = await prismaAny.wholesale_applications.create({
      data: {
        id: generateEntityId(),
        user_id: req.user!.userId,
        business_name: String(businessName).trim(),
        business_type: businessType ? String(businessType).trim().slice(0, 100) : null,
        tax_id: String(tradeLicense).trim().slice(0, 100),
        contact_person: String(contactPerson || userRow?.name || '').trim().slice(0, 255) || null,
        email: String(email || userRow?.email || '').trim().slice(0, 255) || null,
        phone: String(phone || userRow?.phone || '').trim().slice(0, 50) || null,
        address: String(address).trim(),
        business_description: notes ? String(notes).trim() : null,
        expected_volume: expectedVolume ? String(expectedVolume).trim().slice(0, 100) : null,
        status: 'pending',
      },
    });

    // Notify admin@bloomingbuy.shop immediately (non-blocking)
    void sendAdminAlertEmail(
      `New Wholesale Partner Application — ${String(businessName).trim()}`,
      `<h2 style="margin:0 0 12px;color:#4B004B;font-size:21px;font-weight:800;">New Wholesale Application Received</h2>
       <p style="margin:0 0 14px;color:#2D1F36;font-size:14.5px;">A customer has applied for a verified Blooming Buy Wholesale Partner account:</p>
       <div style="background:#FBF7F0;border:1px solid #E8DCC8;border-radius:12px;padding:16px;font-size:14px;line-height:1.7;">
         <div><strong>Business Name:</strong> ${String(businessName).trim()}</div>
         ${businessType ? `<div><strong>Business Type:</strong> ${String(businessType).trim()}</div>` : ''}
         <div><strong>Contact Person:</strong> ${String(contactPerson || userRow?.name || 'Customer').trim()}</div>
         <div><strong>Email / Phone:</strong> ${String(email || userRow?.email || '—')} · ${String(phone || userRow?.phone || '—')}</div>
         <div><strong>Trade License / Tax ID:</strong> ${String(tradeLicense).trim()}</div>
         <div><strong>Address:</strong> ${String(address).trim()}</div>
         ${expectedVolume ? `<div><strong>Expected Monthly Volume:</strong> ${String(expectedVolume).trim()}</div>` : ''}
         ${notes ? `<div><strong>Notes:</strong> ${String(notes).trim()}</div>` : ''}
       </div>
       <p style="margin:16px 0 0;"><a href="${ADMIN_PORTAL_URL}" style="display:inline-block;padding:12px 24px;background:#830283;color:#FFFFFF;border-radius:999px;text-decoration:none;font-weight:700;font-size:13.5px;">Review in Admin CRM &rarr;</a></p>`,
      'wholesale_application_admin_alert',
    ).catch(() => {});

    res.status(201).json({ application: created, message: 'Wholesale application submitted' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to submit wholesale application' });
  }
});

// GET /api/wholesale/status
router.get('/status', async (req: Request, res: Response) => {
  try {
    const prismaAny = prisma as any;
    const latest = await prismaAny.wholesale_applications.findFirst({
      where: { user_id: req.user!.userId },
      orderBy: { created_at: 'desc' },
    });

    res.json({
      userType: req.user!.userType,
      application: latest ?? null,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to fetch wholesale status' });
  }
});

export default router;
