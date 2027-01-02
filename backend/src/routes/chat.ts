/**
 * Storefront Live Chat — BFF-native (Node.js Socket.IO, NOT proxied to Java).
 * Handles session start, message sending (bot + human), escalation, typing, close.
 */
import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

import { optionalAuth, requireAuth } from '../middleware/auth';
import { generateEntityId } from '../utils/hexId';
import { getWelcomeMessages, processMessage, processAction } from '../services/chatbotService';
import { parseBotContext } from '../services/chat/chatEngine';
import { emitToRoom, emitBroadcast } from '../lib/adminEvents';
import { decorateChatSession } from '../lib/profileAvatars';
import { sendMobilePushToAdmins } from '../services/fcmPushService';

const router = Router();
const prismaAny = prisma as any;

/* ── helpers ──────────────────────────────────────────────────────────────── */

function userMsg(text: string, senderId: string, senderName?: string, senderAvatar?: string | null, attachments?: string[]) {
  return {
    id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sender: 'user' as const,
    senderId,
    senderName: senderName || 'Customer',
    senderAvatar: senderAvatar || null,
    message: text,
    attachments: Array.isArray(attachments) ? attachments.filter((u) => typeof u === 'string' && u.trim()).slice(0, 5) : [],
    timestamp: new Date().toISOString(),
    status: 'sent' as const,
    readAt: null as string | null,
  };
}

function systemMsg(text: string) {
  return {
    id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sender: 'system' as const,
    message: text,
    timestamp: new Date().toISOString(),
    status: 'sent' as const,
  };
}

async function pushAndSave(sessionId: string, newMessages: object[]) {
  const session = await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } });
  if (!session) return null;
  const existing = Array.isArray(session.messages) ? session.messages : [];
  const merged = [...existing, ...newMessages];
  return prismaAny.chat_sessions.update({
    where: { id: sessionId },
    data: { messages: merged, last_message_at: new Date() },
  });
}

async function resolveOrCreateSession(req: Request, sessionId: string | undefined, userId: string) {
  let session: any = null;
  if (sessionId) {
    session = await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } });
    if (session && session.user_id !== userId) session = null;
    if (session && (!session.is_active || session.status === 'finished')) session = null;
  }
  if (!session) {
    session = await prismaAny.chat_sessions.findFirst({
      where: { user_id: userId, is_active: true, status: { not: 'finished' } },
      orderBy: { last_message_at: 'desc' },
    });
  }
  if (!session) {
    let customerName = 'Guest';
    let customerEmail: string | null = (req as any).user?.email || null;
    let customerPhone: string | null = null;
    if (/^[A-Za-z0-9]{8}$/.test(userId)) {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true } });
      if (u) {
        customerName = u.name || customerName;
        customerEmail = u.email || customerEmail;
        customerPhone = u.phone || null;
      }
    }
    const resolvedChannel = String(req.body?.channel || req.headers['x-client-platform'] || 'web').toLowerCase() === 'mobile' ? 'mobile' : 'web';
    session = await prismaAny.chat_sessions.create({
      data: {
        id: generateEntityId(),
        user_id: userId,
        visitor_id: (req as any).user ? null : userId,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        customer_issue: null,
        customer_form: { name: customerName, email: customerEmail, phone: customerPhone },
        status: 'bot',
        channel: resolvedChannel,
        messages: getWelcomeMessages(customerName),
        bot_context: { memory: [], flow: null, step: 0, slots: {} },
        is_active: true,
        agent_engaged: false,
      },
    });
    const decorated = await decorateChatSession(session);
    emitToRoom('admin:chat', 'chat:session_started', { sessionId: session.id, session: decorated });
  }
  return session;
}

/** Bot assists whenever no human agent has actively claimed the session yet. */
function isBotResponding(session: { status?: string; agent_engaged?: boolean }): boolean {
  if (session.agent_engaged && session.status === 'active') return false;
  return session.status === 'bot' || session.status === 'waiting_agent' || session.status === 'not_resolved';
}

/* ── POST /api/chat/start ─────────────────────────────────────────────────── */
router.post('/start', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { name, email, phone, issue, visitorId, channel } = req.body;
    const userId: string = (req as any).user?.userId ?? visitorId ?? `visitor-${generateEntityId()}`;
    let customerName = name || 'Guest';
    let customerEmail = email || (req as any).user?.email || null;
    let customerPhone = phone || null;

    if (/^[A-Za-z0-9]{8}$/.test(userId)) {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true } });
      if (u) {
        customerName = name || u.name || customerName;
        customerEmail = email || u.email || customerEmail;
        customerPhone = phone || u.phone || customerPhone;
      }
    }

    const resolvedChannel = String(channel || req.headers['x-client-platform'] || 'web').toLowerCase() === 'mobile' ? 'mobile' : 'web';

    let session = await prismaAny.chat_sessions.findFirst({
      where: { user_id: userId, is_active: true, status: { not: 'finished' } },
      orderBy: { last_message_at: 'desc' },
    });

    if (!session) {
      const welcomeMsgs = getWelcomeMessages(customerName);
      session = await prismaAny.chat_sessions.create({
        data: {
          id: generateEntityId(),
          user_id: userId,
          visitor_id: (req as any).user ? null : userId,
          customer_name: customerName,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          customer_issue: issue || null,
          customer_form: { name: customerName, email: customerEmail, phone: customerPhone, issue },
          status: 'bot',
          channel: resolvedChannel,
          messages: welcomeMsgs,
          bot_context: { memory: [], flow: null, step: 0, slots: {} },
          is_active: true,
          agent_engaged: false,
        },
      });
      const decorated = await decorateChatSession(session);
      emitToRoom('admin:chat', 'chat:session_started', { sessionId: session.id, session: decorated });
      res.json({ session: decorated });
      return;
    }

    res.json({ session: await decorateChatSession(session) });
  } catch (err) {
    console.error('[chat/start]', err);
    res.status(500).json({ error: 'Failed to start chat session' });
  }
});

/* ── GET /api/chat/session ────────────────────────────────────────────────── */
router.get('/session', optionalAuth, async (req: Request, res: Response) => {
  try {
    const userId: string | undefined = (req as any).user?.userId ?? (req.query.visitorId as string);
    if (!userId) { res.json({ session: null }); return; }

    const session = await prismaAny.chat_sessions.findFirst({
      where: { user_id: userId, is_active: true, status: { not: 'finished' } },
      orderBy: { last_message_at: 'desc' },
    });
    res.json({ session: await decorateChatSession(session) });
  } catch {
    res.json({ session: null });
  }
});

/* ── POST /api/chat/claim-visitor ─────────────────────────────────────────── */
router.post('/claim-visitor', requireAuth, async (req: Request, res: Response) => {
  try {
    const visitorId = String(req.body?.visitorId || '').trim();
    if (!visitorId) { res.json({ session: null, claimed: false }); return; }

    const userId = req.user!.userId;
    const [visitorSession, accountSession, user] = await Promise.all([
      prismaAny.chat_sessions.findFirst({
        where: {
          visitor_id: visitorId,
          user_id: visitorId,
          is_active: true,
          status: { not: 'finished' },
        },
        orderBy: { last_message_at: 'desc' },
      }),
      prismaAny.chat_sessions.findFirst({
        where: { user_id: userId, is_active: true, status: { not: 'finished' } },
        orderBy: { last_message_at: 'desc' },
      }),
      prisma.user.findUnique({ where: { id: userId } }),
    ]);

    if (!visitorSession) {
      res.json({ session: await decorateChatSession(accountSession), claimed: false });
      return;
    }

    if (accountSession && accountSession.id !== visitorSession.id) {
      const existing = Array.isArray(accountSession.messages) ? accountSession.messages : [];
      const incoming = Array.isArray(visitorSession.messages) ? visitorSession.messages : [];
      const seen = new Set(existing.map((m: any) => String(m?.id || '')));
      const merged = [...existing, ...incoming.filter((m: any) => !seen.has(String(m?.id || '')))]
        .sort((a: any, b: any) => String(a?.timestamp || '').localeCompare(String(b?.timestamp || '')));

      const session = await prismaAny.$transaction(async (tx: any) => {
        const updated = await tx.chat_sessions.update({
          where: { id: accountSession.id },
          data: {
            messages: merged,
            visitor_id: visitorId,
            customer_name: user?.name || accountSession.customer_name,
            customer_email: user?.email || accountSession.customer_email,
            customer_phone: user?.phone || accountSession.customer_phone,
            last_message_at: new Date(),
          },
        });
        await tx.chat_sessions.update({
          where: { id: visitorSession.id },
          data: { is_active: false, status: 'finished', resolved_at: new Date() },
        });
        return updated;
      });
      res.json({ session: await decorateChatSession(session), claimed: true, merged: true });
      return;
    }

    const session = await prismaAny.chat_sessions.update({
      where: { id: visitorSession.id },
      data: {
        user_id: userId,
        visitor_id: visitorId,
        customer_name: user?.name || visitorSession.customer_name,
        customer_email: user?.email || visitorSession.customer_email,
        customer_phone: user?.phone || visitorSession.customer_phone,
      },
    });
    res.json({ session: await decorateChatSession(session), claimed: true, merged: false });
  } catch (err) {
    console.error('[chat/claim-visitor]', err);
    res.status(500).json({ error: 'Failed to move visitor conversation' });
  }
});

/* ── POST /api/chat/message ───────────────────────────────────────────────── */
router.post('/message', optionalAuth, async (req: Request, res: Response) => {
  try {
    let { sessionId, message, content, visitorId, attachments } = req.body;
    const textBody = String(message ?? content ?? '').trim();
    const userId: string = (req as any).user?.userId ?? visitorId;
    if (!userId || !textBody) { res.status(400).json({ error: 'Missing fields' }); return; }
    message = textBody;

    const session = await resolveOrCreateSession(req, sessionId, userId);
    sessionId = session.id;

    let customerAvatar: string | null = null;
    if (/^[A-Za-z0-9]{8}$/.test(userId)) {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { profileImage: true } });
      customerAvatar = u?.profileImage || null;
    }
    const uMsg = userMsg(message.trim(), userId, session.customer_name, customerAvatar, attachments);
    const toAdd: object[] = [uMsg];
    const botReplies: object[] = [];
    let botReply = null;
    let escalated = false;

    // Bot responds while in bot mode OR waiting in queue (until a human agent actively claims)
    let contextPatch = parseBotContext(session.bot_context);
    if (isBotResponding(session)) {
      const result = await processMessage({
        session,
        text: message.trim(),
        userId,
        isAuthenticated: Boolean((req as any).user?.userId),
        userName: session.customer_name || undefined,
      });
      for (const m of result.messages) {
        botReply = m;
        botReplies.push(m);
        toAdd.push(m);
      }
      contextPatch = result.contextPatch as typeof contextPatch;
      if (result.escalate) escalated = true;
    }

    let updated = await pushAndSave(sessionId, toAdd);
    if (isBotResponding(session)) {
      updated = await prismaAny.chat_sessions.update({
        where: { id: sessionId },
        data: { bot_context: contextPatch },
      });
    }

    // Handle escalation to human support queue
    if (escalated) {
      if (session.status !== 'active') {
        await prismaAny.chat_sessions.update({
          where: { id: sessionId },
          data: { status: 'waiting_agent', agent_engaged: false },
        });
        const sysMsg = systemMsg('You are in our live support queue. A human agent will join you shortly! 🙏');
        await pushAndSave(sessionId, [sysMsg]);
      }

      const fullSession = await decorateChatSession(
        await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } }),
      );
      emitToRoom('admin:chat', 'chat:human_requested', {
        sessionId,
        customerName: session.customer_name,
        customerIssue: session.customer_issue || message.trim().slice(0, 120),
        session: fullSession,
      });
      emitBroadcast('chat:human_requested', {
        sessionId,
        customerName: session.customer_name,
        customerIssue: session.customer_issue,
      });
      void sendMobilePushToAdmins({
        title: `Live Chat Request — ${session.customer_name || 'Customer'}`,
        body: message.trim().slice(0, 140),
        channelId: 'chat',
        screen: 'chat',
        entityId: sessionId,
      }).catch(() => {});

      res.json({ message: uMsg, botReply, escalated: true, session: fullSession });
      return;
    }

    const decorated = await decorateChatSession(updated);
    // Sync both customer message and any bot replies into Admin CRM live view
    emitToRoom('admin:chat', 'chat:message', {
      sessionId,
      message: uMsg,
      session: decorated,
    });
    for (const bm of botReplies) {
      emitToRoom('admin:chat', 'chat:message', {
        sessionId,
        message: bm,
        session: decorated,
      });
    }

    res.json({ message: uMsg, botReply, escalated: false, session: decorated });
  } catch (err) {
    console.error('[chat/message]', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

/* ── POST /api/chat/action ────────────────────────────────────────────────── */
router.post('/action', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { sessionId, action, payload, visitorId } = req.body;
    const userId: string = (req as any).user?.userId ?? visitorId;
    if (!userId || !action) { res.status(400).json({ error: 'Missing fields' }); return; }

    const session = await resolveOrCreateSession(req, sessionId, userId);
    const actionKey = String(action).toLowerCase().replace(/\s+/g, '_');

    const result = await processAction({
      session,
      action: actionKey,
      payload,
      userId,
      isAuthenticated: Boolean((req as any).user?.userId),
      userName: session.customer_name || undefined,
    });

    const toAdd: object[] = [...result.messages];
    await pushAndSave(session.id, toAdd);
    await prismaAny.chat_sessions.update({
      where: { id: session.id },
      data: { bot_context: result.contextPatch },
    });

    if (result.escalate) {
      if (session.status !== 'active') {
        await prismaAny.chat_sessions.update({
          where: { id: session.id },
          data: { status: 'waiting_agent', agent_engaged: false },
        });
        const sysMsg = systemMsg('You are in our live support queue. Our next available agent will join you shortly.');
        await pushAndSave(session.id, [sysMsg]);
      }
      const full = await decorateChatSession(await prismaAny.chat_sessions.findUnique({ where: { id: session.id } }));
      emitToRoom('admin:chat', 'chat:human_requested', {
        sessionId: session.id,
        customerName: session.customer_name,
        customerIssue: session.customer_issue,
        session: full,
      });
      emitBroadcast('chat:human_requested', { sessionId: session.id, customerName: session.customer_name });
      void sendMobilePushToAdmins({
        title: `Live Chat Request — ${session.customer_name || 'Customer'}`,
        body: session.customer_issue || 'A customer requested a human support agent.',
        channelId: 'chat',
        screen: 'chat',
        entityId: session.id,
      }).catch(() => {});
      res.json({ messages: result.messages, escalated: true, session: full });
      return;
    }

    const full = await decorateChatSession(await prismaAny.chat_sessions.findUnique({ where: { id: session.id } }));
    for (const bm of result.messages) {
      emitToRoom('admin:chat', 'chat:message', { sessionId: session.id, message: bm, session: full });
    }

    res.json({ messages: result.messages, escalated: false, session: full });
  } catch (err) {
    console.error('[chat/action]', err);
    res.status(500).json({ error: 'Failed to process action' });
  }
});

/* ── POST /api/chat/escalate ──────────────────────────────────────────────── */
router.post('/escalate', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { sessionId, visitorId } = req.body;
    const userId: string = (req as any).user?.userId ?? visitorId;
    if (!userId) { res.status(400).json({ error: 'Missing user' }); return; }

    const session = await resolveOrCreateSession(req, sessionId, userId);

    // Already actively chatting with a claimed human agent
    if (session.status === 'active' && session.agent_engaged) {
      const infoMsg = systemMsg(`You are already connected with ${session.agent_name || 'our support agent'}. Send your message below and they will reply right away!`);
      const updated = await pushAndSave(session.id, [infoMsg]);
      res.json({ session: await decorateChatSession(updated), alreadyConnected: true });
      return;
    }

    // Already waiting in queue — re-alert admins AND reassure customer clearly
    if (session.status === 'waiting_agent' || session.status === 'not_resolved') {
      const nudgeMsg = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        message: "You're already in our priority queue — I've pinged our support team again! A human agent will join shortly. Feel free to leave your question below or browse in the meantime. 🙏",
        timestamp: new Date().toISOString(),
        status: 'sent',
      };
      const updated = await pushAndSave(session.id, [nudgeMsg]);
      const decorated = await decorateChatSession(updated);
      emitToRoom('admin:chat', 'chat:human_requested', {
        sessionId: session.id,
        customerName: session.customer_name,
        customerIssue: session.customer_issue || 'Customer waiting for human agent',
        session: decorated,
      });
      emitBroadcast('chat:human_requested', { sessionId: session.id, customerName: session.customer_name });
      void sendMobilePushToAdmins({
        title: `Customer Waiting — ${session.customer_name || 'Customer'}`,
        body: 'Customer tapped Talk to Human again.',
        channelId: 'chat',
        screen: 'chat',
        entityId: session.id,
      }).catch(() => {});
      res.json({ session: decorated, queued: true });
      return;
    }

    // Transition from bot -> waiting_agent
    const botApology = {
      id: `bot-${Date.now()}`,
      sender: 'bot',
      message: "I'm connecting you with a human support agent now! Please hold on — someone from our team will join you shortly. 🙏",
      timestamp: new Date().toISOString(),
      status: 'sent',
    };
    const sysMsg2 = systemMsg('You are now in the support queue. Our next available agent will connect with you soon.');

    await pushAndSave(session.id, [botApology, sysMsg2]);
    const updated = await prismaAny.chat_sessions.update({
      where: { id: session.id },
      data: { status: 'waiting_agent', agent_engaged: false },
    });
    const decorated = await decorateChatSession(updated);

    emitToRoom('admin:chat', 'chat:human_requested', {
      sessionId: session.id,
      customerName: session.customer_name,
      customerIssue: session.customer_issue,
      session: decorated,
    });
    emitBroadcast('chat:human_requested', { sessionId: session.id, customerName: session.customer_name });
    void sendMobilePushToAdmins({
      title: `Live Chat Request — ${session.customer_name || 'Customer'}`,
      body: session.customer_issue || 'A customer requested a human support agent.',
      channelId: 'chat',
      screen: 'chat',
      entityId: session.id,
    }).catch(() => {});

    res.json({ session: decorated, queued: true });
  } catch (err) {
    console.error('[chat/escalate]', err);
    res.status(500).json({ error: 'Failed to escalate' });
  }
});

/* ── POST /api/chat/typing ────────────────────────────────────────────────── */
router.post('/typing', optionalAuth, async (req: Request, res: Response) => {
  const { sessionId } = req.body;
  if (!sessionId) { res.json({ ok: true }); return; }
  const session = await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } });
  if (session && (session.agent_id || session.status === 'waiting_agent' || session.status === 'active' || session.status === 'bot')) {
    emitToRoom('admin:chat', 'chat:customer_typing', { sessionId });
  }
  res.json({ ok: true });
});

/* ── POST /api/chat/read ──────────────────────────────────────────────────── */
router.post('/read', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { sessionId, visitorId } = req.body;
    const userId: string = (req as any).user?.userId ?? visitorId;
    const session = await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } });
    if (!session || session.user_id !== userId) { res.status(404).json({ error: 'Not found' }); return; }

    const messages = Array.isArray(session.messages) ? session.messages : [];
    const now = new Date().toISOString();
    const updated = messages.map((m: any) => {
      if ((m.sender === 'agent' || m.sender === 'admin') && !m.readAt) return { ...m, readAt: now, status: 'read' };
      return m;
    });
    await prismaAny.chat_sessions.update({ where: { id: sessionId }, data: { messages: updated } });

    if (session.agent_id) {
      emitToRoom('admin:chat', 'chat:messages_read', { sessionId, readBy: 'customer', at: now });
    }
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

/* ── POST /api/chat/session/close ─────────────────────────────────────────── */
router.post('/session/close', optionalAuth, async (req: Request, res: Response) => {
  try {
    const { sessionId, visitorId } = req.body;
    const userId: string = (req as any).user?.userId ?? visitorId;
    let session = sessionId
      ? await prismaAny.chat_sessions.findUnique({ where: { id: sessionId } })
      : null;
    if (!session && userId) {
      session = await prismaAny.chat_sessions.findFirst({
        where: { user_id: userId, is_active: true, status: { not: 'finished' } },
        orderBy: { last_message_at: 'desc' },
      });
    }
    if (!session || session.user_id !== userId) { res.status(404).json({ error: 'Not found' }); return; }

    await prismaAny.chat_sessions.update({
      where: { id: session.id },
      data: { is_active: false, status: 'finished', closed_by_agent_at: new Date(), resolved_at: new Date() },
    });

    emitToRoom('admin:chat', 'chat:session_closed_by_customer', { sessionId: session.id });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to close session' });
  }
});

export default router;
