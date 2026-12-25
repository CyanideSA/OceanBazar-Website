import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';

import { requireRole } from '../../middleware/auth';
import { brevoSmtpConfig, emailWrapper, sendMail } from '../../services/emailService';
import { v4 as uuidv4 } from 'uuid';
import { logCommunication, resolveCustomerIdByEmail } from '../../services/communicationLogService';

const router = Router();

function senderAddress() {
  return process.env.EMAIL_FROM || 'Blooming Buy <noreply@bloomingbuy.com>';
}

/** GET /api/admin/email/status — Brevo SMTP */
router.get('/status', (_req: Request, res: Response) => {
  const cfg = brevoSmtpConfig();
  res.json({
    provider: 'brevo_smtp',
    graphConfigured: false,
    smtpConfigured: Boolean(cfg.user && cfg.pass),
    host: cfg.host,
    port: cfg.port,
    user: cfg.user ? cfg.user.replace(/(.{2}).+(@.*)/, '$1***$2') : '',
    mailboxes: [],
    defaultSender: senderAddress(),
  });
});

/** POST /api/admin/email/test — send a Brevo SMTP probe */
router.post('/test', requireRole('super_admin', 'admin'), async (req: Request, res: Response) => {
  const to = String(req.body?.to || '').trim();
  if (!to) {
    res.status(400).json({ error: 'to is required' });
    return;
  }
  const ok = await sendMail(
    to,
    'Blooming Buy SMTP test',
    emailWrapper('<p>This is a Brevo SMTP test from the Blooming Buy Admin CRM.</p>'),
    'smtp_test',
  );
  res.status(ok ? 200 : 502).json({ ok, provider: 'brevo_smtp' });
});

/** GET /api/admin/email/logs — unified communication log (default: email channel) */
router.get('/logs', async (req: Request, res: Response) => {
  const channel = (req.query.channel as string) || 'email';
  const customerId = req.query.customerId as string | undefined;
  const take = Math.min(Math.max(parseInt(String(req.query.limit || '50')), 1), 200);

  const where: Record<string, unknown> = {};
  if (channel !== 'all') where.channel = channel;
  if (customerId) where.customerId = customerId;

  const logs = await prisma.communicationLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
  });
  res.json({ logs });
});

/** GET /api/admin/email/inbox — Brevo SMTP is outbound-only; the sent log is the mailbox. */
router.get('/inbox', async (_req: Request, res: Response) => {
  res.json({
    configured: false,
    provider: 'brevo_smtp',
    messages: [],
    note: 'Brevo SMTP sends mail. Inbound mailbox sync is not used. See Sent Log.',
  });
});

/** GET /api/admin/email/message/:id — inbound Graph mailbox is not used with Brevo SMTP */
router.get('/message/:id', async (_req: Request, res: Response) => {
  res.status(404).json({ error: 'not_found', detail: 'Brevo SMTP does not sync an inbound mailbox. Use Sent Log.' });
});

/** POST /api/admin/email/send — compose + send a new email */
router.post(
  '/send',
  requireRole('super_admin', 'admin', 'support', 'staff'),
  async (req: Request, res: Response) => {
    const { to, subject, body, from } = req.body || {};
    if (!to || !subject || !body) {
      res.status(400).json({ error: 'to, subject and body are required' });
      return;
    }
    const html = emailWrapper(`<div style="font-size:15px;color:#374151;line-height:1.6;">${body}</div>`);
    const ok = await sendMail(String(to), String(subject), html, 'admin_compose', { from });

    const customerId = await resolveCustomerIdByEmail(String(to));
    await logCommunication({
      customerId,
      channel: 'email',
      direction: 'outbound',
      subject: String(subject),
      body: String(body),
      toAddress: String(to),
      fromAddress: from || senderAddress(),
      status: ok ? 'sent' : 'failed',
      provider: 'brevo_smtp',
      refType: 'admin_compose',
      adminId: req.admin?.adminId ?? null,
    });

    if (!ok) {
      res.status(502).json({ error: 'send_failed' });
      return;
    }
    res.json({ ok: true });
  }
);

/** POST /api/admin/email/reply/:id — send a new Brevo message (no Graph thread) */
router.post(
  '/reply/:id',
  requireRole('super_admin', 'admin', 'support', 'staff'),
  async (req: Request, res: Response) => {
    const { body, to, subject } = req.body || {};
    if (!body || !to) {
      res.status(400).json({ error: 'to and body are required' });
      return;
    }
    const html = emailWrapper(`<div style="font-size:15px;color:#374151;line-height:1.6;">${body}</div>`);
    const ok = await sendMail(String(to), String(subject || 'Re: Blooming Buy'), html, 'admin_reply');
    res.status(ok ? 200 : 502).json({ ok, provider: 'brevo_smtp' });
  }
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
  const { to, subject, body, cc, bcc } = req.body || {};
  if (!to) { res.status(400).json({ error: 'to required' }); return; }
  const prismaAny = prisma as any;
  const local = await prismaAny.email_drafts.create({
    data: {
      id: uuidv4(),
      mailbox: senderAddress(),
      to_address: String(to),
      cc: cc || null,
      bcc: bcc || null,
      subject: subject || null,
      body_html: body || null,
      created_by: String(req.admin?.adminId || 'admin'),
    },
  });
  res.status(201).json({ draft: local });
});

/** GET /api/admin/email/drafts — local draft cache */
router.get('/drafts', async (_req: Request, res: Response) => {
  const prismaAny = prisma as any;
  const drafts = await prismaAny.email_drafts.findMany({ orderBy: { updated_at: 'desc' }, take: 50 });
  res.json({ drafts });
});

export default router;
