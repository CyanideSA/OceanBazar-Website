import { prisma } from './prisma';

function isUserId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9]{8}$/.test(id);
}

function adminKey(id: unknown): string | null {
  const n = Number(id);
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

export async function userAvatarMap(ids: unknown[]): Promise<Record<string, string | null>> {
  const unique = [...new Set(ids.filter(isUserId))];
  if (!unique.length) return {};
  const rows = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, profileImage: true },
  });
  const out: Record<string, string | null> = {};
  for (const row of rows) out[row.id] = row.profileImage || null;
  return out;
}

export async function adminAvatarMap(ids: unknown[]): Promise<Record<string, { name: string | null; profileImage: string | null }>> {
  const unique = [...new Set(ids.map(adminKey).filter((v): v is string => Boolean(v)))].map(Number);
  if (!unique.length) return {};
  try {
    const rows = await prisma.adminUser.findMany({
      where: { id: { in: unique } },
      select: { id: true, name: true, profileImage: true },
    });
    const out: Record<string, { name: string | null; profileImage: string | null }> = {};
    for (const row of rows) {
      out[String(row.id)] = { name: row.name || null, profileImage: row.profileImage || null };
    }
    return out;
  } catch {
    const rows = await prisma.$queryRaw<{ id: number; name: string | null; profile_image: string | null }[]>`
      SELECT id, name, profile_image FROM admin_users WHERE id = ANY(${unique})
    `;
    const out: Record<string, { name: string | null; profileImage: string | null }> = {};
    for (const row of rows) {
      out[String(row.id)] = { name: row.name || null, profileImage: row.profile_image || null };
    }
    return out;
  }
}

export async function decorateChatSession<T extends Record<string, any> | null | undefined>(session: T): Promise<T> {
  if (!session) return session;
  const [users, admins] = await Promise.all([
    userAvatarMap([session.user_id, ...(Array.isArray(session.messages) ? session.messages.map((m: any) => m.sender === 'user' ? session.user_id : null) : [])]),
    adminAvatarMap([session.agent_id, ...(Array.isArray(session.messages) ? session.messages.map((m: any) => m.senderId) : [])]),
  ]);
  const customerAvatar = users[String(session.user_id)] || null;
  const agentMeta = session.agent_id ? admins[String(session.agent_id)] : null;
  const messages = Array.isArray(session.messages)
    ? session.messages.map((m: any) => {
        if (m?.sender === 'user') return { ...m, senderAvatar: m.senderAvatar || customerAvatar };
        if (m?.sender === 'agent') {
          const meta = admins[String(m.senderId)] || agentMeta;
          return { ...m, senderAvatar: m.senderAvatar || meta?.profileImage || null, senderName: m.senderName || meta?.name || null };
        }
        return m;
      })
    : session.messages;
  return {
    ...session,
    customer_avatar: customerAvatar,
    agent_avatar: agentMeta?.profileImage || null,
    messages,
  };
}

export async function decorateChatSessions<T extends Record<string, any>>(sessions: T[]): Promise<T[]> {
  if (!sessions.length) return sessions;
  return Promise.all(sessions.map((s) => decorateChatSession(s)));
}

export async function decorateTicket<T extends Record<string, any> | null | undefined>(ticket: T): Promise<T> {
  if (!ticket) return ticket;
  const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
  const customerAvatar = ticket.user?.profileImage || (await userAvatarMap([ticket.userId]))[String(ticket.userId)] || null;
  const admins = await adminAvatarMap(msgs.map((m: any) => m.senderId));
  return {
    ...ticket,
    user: ticket.user ? { ...ticket.user, profileImage: ticket.user.profileImage || customerAvatar } : ticket.user,
    admin: ticket.admin
      ? { ...ticket.admin, profileImage: ticket.admin.profileImage || admins[String(ticket.admin.id)]?.profileImage || null }
      : ticket.admin,
    messages: msgs.map((m: any) => {
      if (m?.senderType === 'admin') {
        const meta = admins[String(m.senderId)];
        return { ...m, senderAvatar: meta?.profileImage || null, senderName: meta?.name || 'Support' };
      }
      return { ...m, senderAvatar: customerAvatar || null, senderName: ticket.user?.name || 'You' };
    }),
  };
}

export async function decorateTickets<T extends Record<string, any>>(tickets: T[]): Promise<T[]> {
  if (!tickets.length) return tickets;
  return Promise.all(tickets.map((t) => decorateTicket(t)));
}
