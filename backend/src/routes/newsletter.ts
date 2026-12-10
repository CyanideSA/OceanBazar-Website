import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { v4 as uuidv4 } from 'uuid';
import { sendMail, emailWrapper } from '../services/emailService';
import { enrollAccountForCatalogNewsletter } from '../services/catalogNewsletter';
import {
  verifyUnsubToken,
  recordUnsubscribe,
  clearUnsubscribe,
  brandedUnsubHtml,
} from '../services/emailUnsubscribe';

const router = Router();

async function handleUnsubscribe(req: Request, res: Response) {
  const token = String(req.query.token || (req.body && (req.body as { token?: string }).token) || '');
  const email = verifyUnsubToken(token);
  // #region agent log
  // #endregion
  if (!email) {
    if (req.method === 'POST') {
      res.status(400).type('text').send('invalid');
      return;
    }
    res.status(400).type('html').send(brandedUnsubHtml(false));
    return;
  }
  await recordUnsubscribe(email, req.method === 'POST' ? 'one-click' : 'link');
  if (req.method === 'POST') {
    res.status(200).type('text').send('OK');
    return;
  }
  res.type('html').send(brandedUnsubHtml(true));
}

// POST /api/newsletter/subscribe
router.post('/subscribe', async (req: Request, res: Response) => {
  const { email } = req.body as { email: string };
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid email required' }); return;
  }

  try {
    await clearUnsubscribe(email);
  } catch { /* non-fatal */ }

  let catalogWelcomeSent = false;
  try {
    const enrolled = await enrollAccountForCatalogNewsletter({ email });
    catalogWelcomeSent = Boolean(enrolled.emailed);
  } catch { /* catalog table may not exist yet */ }

  try {
    await prisma.$executeRaw`
      INSERT INTO email_logs (id, to_address, subject, template, status, created_at)
      VALUES (${uuidv4()}, ${email}, 'Newsletter signup', 'newsletter_signup', 'success', NOW())
    `;
  } catch { /* non-fatal */ }

  if (!catalogWelcomeSent) {
    try {
      const body = `
      <h2 style="margin:0 0 12px;color:#4c1d95;font-size:22px;">You're on the Blooming Buy list</h2>
      <p style="color:#334155;font-size:15px;line-height:1.6;margin:0 0 12px;">
        Thank you for subscribing. You'll hear first when authentic products arrive, and when a limited offer is worth your attention.
      </p>
      <p style="color:#64748b;font-size:13px;line-height:1.6;margin:0;">
        Catalogue notes come from Blooming Buy at bloomingbuy.shop. You can leave the list any time from the unsubscribe link in our emails.
      </p>`;
      sendMail(email, "You're on the Blooming Buy list", emailWrapper(body), 'newsletter_welcome').catch(() => {});
    } catch { /* non-fatal */ }
  }

  res.json({ success: true, message: 'Subscribed successfully!' });
});

router.get('/unsubscribe', handleUnsubscribe);
router.post('/unsubscribe', handleUnsubscribe);

export default router;
