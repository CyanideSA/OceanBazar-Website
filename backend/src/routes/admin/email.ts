import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

import { requireRole } from '../../middleware/auth';
import {
  brevoSmtpConfig,
  CONTACT_EMAIL,
  CONTACT_FROM,
  emailWrapper,
  sendMail,
  SYSTEM_EMAIL,
  SYSTEM_FROM,
} from '../../services/emailService';
import { v4 as uuidv4 } from 'uuid';
import { logCommunication, resolveCustomerIdByEmail } from '../../services/communicationLogService';

const router = Router();

function resolveSender(requested?: string): { from: string; variant: 'system' | 'contact'; replyTo?: string } {
  const raw = String(requested || '').trim().toLowerCase();
  if (raw.includes('no-reply@') || raw.includes('noreply@')) {
    return { from: SYSTEM_FROM, variant: 'system' };
  }
  return { from: CONTACT_FROM, variant: 'contact', replyTo: CONTACT_EMAIL };
}

/** GET /api/admin/email/status — Brevo SMTP & Blooming Buy sender roles */
router.get('/status', (_req: Request, res: Response) => {
  const cfg = brevoSmtpConfig();
  res.json({
    provider: 'brevo_smtp',
    graphConfigured: false,
    smtpConfigured: Boolean(cfg.user && cfg.pass),
    host: cfg.host,
    port: cfg.port,
    user: cfg.user ? cfg.user.replace(/(.{2}).+(@.*)/, '$1***$2') : '',
    mailboxes: [CONTACT_FROM, SYSTEM_FROM],
    defaultSender: CONTACT_FROM,
    contactEmail: CONTACT_EMAIL,
    contactSender: CONTACT_FROM,
    systemEmail: SYSTEM_EMAIL,
    systemSender: SYSTEM_FROM,
  });
});

/** POST /api/admin/email/test — send a Brevo SMTP probe using Blooming Buy layout */
router.post('/test', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  try {
    const to = String(req.body?.to || '').trim();
    if (!to) {
      res.status(400).json({ error: 'to is required' });
      return;
    }
    const ok = await sendMail(
      to,
      'Blooming Buy Mail Verification',
      emailWrapper(
        `<h2 style="margin:0 0 10px;color:#4B004B;font-size:22px;font-weight:800;">Brevo SMTP Connected</h2>
         <p style="margin:0;color:#2D1F36;font-size:15px;">Your Blooming Buy email pipeline is live and sending cleanly via Brevo SMTP from <strong>${SYSTEM_EMAIL}</strong>.</p>`,
        { variant: 'system', preheader: 'Brevo SMTP test from Blooming Buy Admin CRM.' },
      ),
      'smtp_test',
      { from: SYSTEM_FROM },
    );
    res.status(ok ? 200 : 502).json({ ok, provider: 'brevo_smtp', from: SYSTEM_FROM });
  } catch (err: any) {
    console.error('[admin/email] test failed:', err?.message || err);
    res.status(500).json({ error: 'smtp_test_failed' });
  }
});

/** GET /api/admin/email/logs — unified communication log (default: email channel) */
router.get('/logs', async (req: Request, res: Response) => {
  try {
    const channel = (req.query.channel as string) || 'email';
    const customerId = req.query.customerId as string | undefined;
    const direction = req.query.direction as string | undefined;
    const take = Math.min(Math.max(parseInt(String(req.query.limit || '100'), 10) || 100, 1), 200);

    const where: Record<string, unknown> = {};
    if (channel !== 'all') where.channel = channel;
    if (customerId) where.customerId = customerId;
    if (direction === 'inbound' || direction === 'outbound') where.direction = direction;

    const logs = await prisma.communicationLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
    });
    res.json({ logs });
  } catch (err: any) {
    console.error('[admin/email] logs failed:', err?.message || err);
    res.status(500).json({ error: 'failed_to_load_logs', logs: [] });
  }
});

/** GET /api/admin/email/inbox — returns any logged inbound email records */
router.get('/inbox', async (_req: Request, res: Response) => {
  try {
    const inbound = await prisma.communicationLog.findMany({
      where: { channel: 'email', direction: 'inbound' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({
      configured: true,
      provider: 'brevo_smtp',
      contactEmail: CONTACT_EMAIL,
      systemEmail: SYSTEM_EMAIL,
      messages: inbound.map((row) => ({
        id: row.id,
        from: row.fromAddress || '',
        fromName: row.fromAddress || '',
        to: row.toAddress || CONTACT_EMAIL,
        subject: row.subject || '(No subject)',
        preview: String(row.body || '').replace(/<[^>]+>/g, ' ').slice(0, 140),
        bodyHtml: row.body || '',
        receivedAt: row.createdAt,
        isRead: true,
      })),
    });
  } catch (err: any) {
    console.error('[admin/email] inbox failed:', err?.message || err);
    res.json({ configured: false, provider: 'brevo_smtp', messages: [] });
  }
});

/** GET /api/admin/email/message/:id */
router.get('/message/:id', async (req: Request, res: Response) => {
  try {
    const row = await prisma.communicationLog.findUnique({ where: { id: String(req.params.id) } });
    if (!row) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    res.json({
      id: row.id,
      from: row.fromAddress || '',
      to: row.toAddress || '',
      subject: row.subject || '(No subject)',
      bodyHtml: row.body || '',
      receivedAt: row.createdAt,
    });
  } catch {
    res.status(404).json({ error: 'not_found' });
  }
});

/** POST /api/admin/email/send — compose + send a branded Blooming Buy email */
router.post(
  '/send',
  requireRole('super_admin', 'admin', 'support', 'staff'),
  async (req: Request, res: Response) => {
    try {
      const { to, subject, body, from, cc, bcc } = req.body || {};
      if (!to || !subject || !body) {
        res.status(400).json({ error: 'to, subject and body are required' });
        return;
      }
      const sender = resolveSender(from);
      const html = emailWrapper(
        `<div style="font-size:15px;color:#2D1F36;line-height:1.7;">${body}</div>`,
        { variant: sender.variant, preheader: String(subject) },
      );
      const ok = await sendMail(String(to).trim(), String(subject).trim(), html, 'admin_compose', {
        from: sender.from,
        replyTo: sender.replyTo,
        cc: cc ? String(cc).trim() : undefined,
        bcc: bcc ? String(bcc).trim() : undefined,
        skipLog: true,
      });

      const customerId = await resolveCustomerIdByEmail(String(to).trim());
      await logCommunication({
        customerId,
        channel: 'email',
        direction: 'outbound',
        subject: String(subject).trim(),
        body: String(body),
        toAddress: String(to).trim(),
        fromAddress: sender.from,
        status: ok ? 'sent' : 'failed',
        provider: 'brevo_smtp',
        refType: 'admin_compose',
        adminId: req.admin?.adminId ?? null,
      });

      if (!ok) {
        res.status(502).json({ error: 'send_failed' });
        return;
      }
      res.json({ ok: true, from: sender.from });
    } catch (err: any) {
      console.error('[admin/email] send failed:', err?.message || err);
      res.status(500).json({ error: 'send_failed' });
    }
  },
);

/** POST /api/admin/email/reply/:id — send a reply from contact@bloomingbuy.shop */
router.post(
  '/reply/:id',
  requireRole('super_admin', 'admin', 'support', 'staff'),
  async (req: Request, res: Response) => {
    try {
      const { body, to, subject } = req.body || {};
      if (!body || !to) {
        res.status(400).json({ error: 'to and body are required' });
        return;
      }
      const html = emailWrapper(
        `<div style="font-size:15px;color:#2D1F36;line-height:1.7;">${body}</div>`,
        { variant: 'contact' },
      );
      const ok = await sendMail(String(to).trim(), String(subject || 'Re: Blooming Buy'), html, 'admin_reply', {
        from: CONTACT_FROM,
        replyTo: CONTACT_EMAIL,
      });
      res.status(ok ? 200 : 502).json({ ok, provider: 'brevo_smtp', from: CONTACT_FROM });
    } catch (err: any) {
      console.error('[admin/email] reply failed:', err?.message || err);
      res.status(500).json({ error: 'reply_failed' });
    }
  },
);

router.get('/folders', async (_req: Request, res: Response) => {
  res.json({ configured: false, folders: [], provider: 'brevo_smtp' });
});

router.post('/message/:id/move', async (_req: Request, res: Response) => {
  res.json({ ok: false, detail: 'Mailbox folders are not used with Brevo SMTP' });
});

router.patch('/message/:id/read', async (_req: Request, res: Response) => {
  res.json({ ok: true });
});

router.get('/message/:id/attachments', async (_req: Request, res: Response) => {
  res.json({ attachments: [] });
});

/** POST /api/admin/email/draft — local draft only */
router.post('/draft', async (req: Request, res: Response) => {
  try {
    const { to, subject, body, cc, bcc } = req.body || {};
    if (!to) { res.status(400).json({ error: 'to required' }); return; }
    const prismaAny = prisma as any;
    const local = await prismaAny.email_drafts.create({
      data: {
        id: uuidv4(),
        mailbox: CONTACT_FROM,
        to_address: String(to),
        cc: cc || null,
        bcc: bcc || null,
        subject: subject || null,
        body_html: body || null,
        created_by: String(req.admin?.adminId || 'admin'),
      },
    });
    res.status(201).json({ draft: local });
  } catch (err: any) {
    console.error('[admin/email] draft create failed:', err?.message || err);
    res.status(500).json({ error: 'draft_failed' });
  }
});

/** GET /api/admin/email/drafts — local draft cache */
router.get('/drafts', async (_req: Request, res: Response) => {
  try {
    const prismaAny = prisma as any;
    const drafts = await prismaAny.email_drafts.findMany({ orderBy: { updated_at: 'desc' }, take: 50 });
    res.json({ drafts });
  } catch (err: any) {
    console.error('[admin/email] drafts list failed:', err?.message || err);
    res.json({ drafts: [] });
  }
});

export default router;
