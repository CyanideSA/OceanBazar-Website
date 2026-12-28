'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  MessageCircle,
  X,
  Minus,
  Send,
  Paperclip,
  Bot,
  RefreshCw,
  Headphones,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/authStore';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { getVisitorId } from '@/lib/visitorId';
import { LIVE_CHAT_ENABLED } from '@/lib/features';
import { ChatMessageRenderer, type ChatMessage } from './ChatMessageRenderer';

const BFF_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');

const QUICK_ACTIONS = [
  'Track Order',
  'Browse Products',
  'My Cart',
  'Return Item',
  'Payment Help',
  'Talk to Human',
] as const;

const QUICK_ACTION_KEYS = new Set([
  'track_order',
  'browse_products',
  'my_cart',
  'view_cart',
  'return_item',
  'start_return',
  'payment_help',
  'talk_to_human',
]);

interface ChatSession {
  id: string;
  user_id: string;
  customer_name: string;
  customer_email: string | null;
  customer_issue: string | null;
  agent_name?: string | null;
  agent_avatar?: string | null;
  messages: ChatMessage[];
  is_active: boolean;
  agent_engaged: boolean;
  status: string;
  last_message_at: string | null;
}

type WidgetState = 'closed' | 'open' | 'minimised';

export default function ChatWidget() {
  const t = useTranslations('chat');
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthStore();
  const [visitorId, setVisitorId] = useState('');
  useEffect(() => { setVisitorId(getVisitorId()); }, []);
  const [widgetState, setWidgetState] = useState<WidgetState>('closed');
  const [session, setSession] = useState<ChatSession | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<string[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [agentTyping, setAgentTyping] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const widgetStateRef = useRef(widgetState);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const agentTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmit = useRef(0);

  useEffect(() => { widgetStateRef.current = widgetState; }, [widgetState]);
  useEffect(() => {
    sessionIdRef.current = session?.id;
    if (session?.id && socketRef.current?.connected) {
      socketRef.current.emit('join:chat', session.id);
    }
  }, [session?.id]);

  useEffect(() => {
    const openChat = () => setWidgetState('open');
    window.addEventListener('ob:open-chat', openChat);
    return () => window.removeEventListener('ob:open-chat', openChat);
  }, []);

  /* ── Scroll to bottom ── */
  useEffect(() => {
    if (widgetState === 'open') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session?.messages, widgetState, agentTyping]);

  /* ── Clear unread & mark agent messages read when opened ── */
  useEffect(() => {
    if (widgetState === 'open') {
      setUnread(0);
      if (session?.id) {
        api.post('/chat/read', { sessionId: session.id }).catch(() => {});
      }
    }
  }, [widgetState, session?.id]);

  /* ── Load or start session on open ── */
  const loadSession = useCallback(async () => {
    try {
      let s: ChatSession | null = null;
      if (isAuthenticated && visitorId) {
        const claimed = await api.post('/chat/claim-visitor', { visitorId }).catch(() => null);
        s = (claimed?.data?.session as ChatSession | undefined) ?? null;
      }
      if (!s) {
        const { data } = await api.get('/chat/session', {
          params: { visitorId: isAuthenticated ? undefined : visitorId },
        });
        s = data?.session ?? null;
      }
      if (!s && isAuthenticated && user) {
        const { data } = await api.post('/chat/start', {
          name: user.name || 'Customer',
          email: user.email || null,
          phone: user.phone || null,
          visitorId,
        });
        s = data?.session ?? null;
      }
      setSession(s);
      return s;
    } catch {
      setSession(null);
      return null;
    }
  }, [isAuthenticated, user, visitorId]);

  useEffect(() => {
    if (widgetState === 'open') {
      void loadSession();
    }
  }, [widgetState, loadSession]);

  /* ── Socket.IO connection to BFF ── */
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    let token = '';
    try {
      token = localStorage.getItem('ob_access_token') || '';
    } catch {
      token = '';
    }
    const socket = io(BFF_URL, {
      withCredentials: true,
      transports: ['polling', 'websocket'],
      auth: { token },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setWsConnected(true);
      socket.emit('join:user', user.id);
      if (sessionIdRef.current) {
        socket.emit('join:chat', sessionIdRef.current);
      }
    });

    socket.on('disconnect', () => setWsConnected(false));

    socket.on('chat:message', (payload: { sessionId: string; message: ChatMessage }) => {
      setAgentTyping(false);
      setSession((prev) => {
        if (!prev || prev.id !== payload.sessionId) return prev;
        const exists = prev.messages.find((m) => m.id === payload.message?.id);
        if (exists) return prev;
        return { ...prev, messages: [...prev.messages, payload.message] };
      });
      if (widgetStateRef.current !== 'open') {
        setUnread((n) => n + 1);
      } else {
        api.post('/chat/read', { sessionId: payload.sessionId }).catch(() => {});
      }
    });

    socket.on('chat:agent_joined', (payload: { sessionId: string; agentName: string; agentAvatar?: string | null; message: ChatMessage; systemMessage: ChatMessage }) => {
      setAgentTyping(false);
      setSession((prev) => {
        if (!prev || prev.id !== payload.sessionId) return prev;
        const newMsgs = [...prev.messages];
        if (payload.systemMessage && !newMsgs.find((m) => m.id === payload.systemMessage.id)) {
          newMsgs.push(payload.systemMessage);
        }
        if (payload.message && !newMsgs.find((m) => m.id === payload.message.id)) {
          newMsgs.push(payload.message);
        }
        return {
          ...prev,
          messages: newMsgs,
          agent_engaged: true,
          agent_name: payload.agentName,
          agent_avatar: payload.agentAvatar ?? prev.agent_avatar,
          status: 'active',
        };
      });
      if (widgetStateRef.current !== 'open') setUnread((n) => n + 1);
    });

    socket.on('chat:session_finished', (payload: { sessionId?: string }) => {
      setSession((prev) => {
        if (!prev) return null;
        if (payload?.sessionId && prev.id !== payload.sessionId) return prev;
        return { ...prev, status: 'finished', is_active: false };
      });
    });

    socket.on('chat:agent_typing', (payload: { sessionId?: string }) => {
      if (payload?.sessionId && sessionIdRef.current && payload.sessionId !== sessionIdRef.current) return;
      setAgentTyping(true);
      if (agentTypingTimer.current) clearTimeout(agentTypingTimer.current);
      agentTypingTimer.current = setTimeout(() => setAgentTyping(false), 3500);
    });

    socket.on('chat:messages_read', () => {
      setSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          messages: prev.messages.map((m) =>
            m.sender === 'user' && !m.readAt ? { ...m, readAt: new Date().toISOString(), status: 'read' } : m
          ),
        };
      });
    });

    socket.on('chat:not_resolved', (payload: { message: string }) => {
      setSession((prev) => {
        if (!prev) return null;
        const sysMsg: ChatMessage = {
          id: `sys-${Date.now()}`,
          sender: 'system',
          message: payload.message,
          timestamp: new Date().toISOString(),
        };
        return { ...prev, messages: [...prev.messages, sysMsg], status: 'waiting_agent', agent_engaged: false, agent_name: null };
      });
    });

    return () => {
      socket.emit('leave:user', user.id);
      if (sessionIdRef.current) socket.emit('leave:chat', sessionIdRef.current);
      socket.disconnect();
      socketRef.current = null;
      setWsConnected(false);
      if (agentTypingTimer.current) clearTimeout(agentTypingTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?.id]);

  /* ── Customer typing emission (throttled to once per 2 s) ── */
  const emitCustomerTyping = useCallback(() => {
    if (!session?.id) return;
    const now = Date.now();
    if (now - lastTypingEmit.current < 2000) return;
    lastTypingEmit.current = now;
    api.post('/chat/typing', { sessionId: session.id }).catch(() => {});
  }, [session?.id]);

  /* ── Send message (supports direct text override from quick replies) ── */
  const sendMessage = useCallback(async (overrideText?: string) => {
    const text = (overrideText !== undefined ? overrideText : inputText).trim();
    const filesToSend = overrideText !== undefined ? [] : pendingFiles;
    if (!text && filesToSend.length === 0) return;
    if (sending) return;
    setSending(true);

    const optimistic: ChatMessage = {
      id: `opt-${Date.now()}`,
      message: text,
      sender: 'user',
      timestamp: new Date().toISOString(),
      attachments: filesToSend,
    };

    setSession((prev) =>
      prev ? { ...prev, messages: [...prev.messages, optimistic] } : null
    );
    if (overrideText === undefined) {
      setInputText('');
      setPendingFiles([]);
    }

    try {
      const { data } = await api.post('/chat/message', {
        sessionId: session?.id,
        message: text || 'Attachment',
        attachments: filesToSend,
        visitorId: isAuthenticated ? undefined : visitorId,
      });
      if (data?.session) {
        setSession(data.session as ChatSession);
      }
    } catch {
      setSession((prev) =>
        prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== optimistic.id) } : null
      );
    } finally {
      setSending(false);
    }
  }, [inputText, pendingFiles, sending, session?.id, isAuthenticated, visitorId]);

  /* ── Run quick action (forwards payload properly!) ── */
  const runQuickAction = useCallback(async (action: string, payload?: Record<string, unknown>) => {
    if (actionBusy || sending) return;
    setActionBusy(true);
    const key = action.toLowerCase().replace(/\s+/g, '_');

    try {
      let currentSessionId = session?.id;
      if (!currentSessionId) {
        const started = await loadSession();
        currentSessionId = started?.id;
      }

      if (key === 'talk_to_human' || key === 'human') {
        const { data } = await api.post('/chat/escalate', {
          sessionId: currentSessionId,
          visitorId: isAuthenticated ? undefined : visitorId,
        });
        if (data?.session) setSession(data.session as ChatSession);
        else await loadSession();
        return;
      }

      const { data } = await api.post('/chat/action', {
        sessionId: currentSessionId,
        action: key,
        payload,
        visitorId: isAuthenticated ? undefined : visitorId,
      });
      if (data?.session) {
        setSession(data.session as ChatSession);
      } else {
        await loadSession();
      }
    } catch {
      await loadSession();
    } finally {
      setActionBusy(false);
    }
  }, [actionBusy, sending, session?.id, isAuthenticated, visitorId, loadSession]);

  /* ── Quick reply chip tap: immediately execute! ── */
  const handleQuickReply = useCallback((text: string) => {
    const normalized = text.trim().toLowerCase().replace(/\s+/g, '_');
    if (normalized.includes('human')) {
      void runQuickAction('talk_to_human');
      return;
    }
    if (QUICK_ACTION_KEYS.has(normalized)) {
      void runQuickAction(normalized);
      return;
    }
    // Category ("Ornaments", "Skin Care", "Hair Care"), Order ("OB-8960A36E"), Return reason ("Damaged item"), etc.
    void sendMessage(text);
  }, [runQuickAction, sendMessage]);

  /* ── File upload ── */
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post('/tickets/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPendingFiles((prev) => [...prev, data.url]);
    } catch { /* ignore */ } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /* ── Explicitly end & restart conversation (separate from X close!) ── */
  const resetConversation = async () => {
    if (typeof window !== 'undefined' && !window.confirm('End this conversation and start a new chat?')) {
      return;
    }
    try {
      if (session?.id) {
        await api.post('/chat/session/close', { sessionId: session.id });
      }
    } catch { /* ignore */ }
    setSession(null);
    await loadSession();
  };

  /* ── Keyboard send ── */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const messages = session?.messages ?? [];
  const isFinished = session?.status === 'finished';

  // Guests use the dedicated /chat page. Auth users on /chat already have the
  // full-page surface, so hide the floating launcher there.
  const onFullPageChat = Boolean(pathname?.includes('/chat'));
  if (!LIVE_CHAT_ENABLED || !isAuthenticated || onFullPageChat) return null;

  const Launcher = (
    <button
      type="button"
      onClick={() => setWidgetState('open')}
      className={cn(
        'fixed bottom-6 right-6 z-50 hidden h-14 w-14 items-center justify-center rounded-full border-2 border-[#F2E4C6]/80 shadow-[0_14px_32px_-6px_rgba(75,0,75,0.65)] ring-4 ring-[#830283]/20 transition-transform hover:scale-105 active:scale-95 md:flex print:hidden'
      )}
      style={{
        background: 'linear-gradient(145deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
      }}
      aria-label="Open chat"
    >
      <MessageCircle className="h-6 w-6 text-[#FFF8E7]" />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#FDE047] text-[10px] font-black text-[#4B004B] ring-2 ring-[#4B004B]">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );

  if (widgetState === 'closed') return Launcher;

  return (
    <>
      {/* Solid tint only — backdrop-blur paints white on old iOS Safari */}
      <div
        className={cn(
          'fixed inset-0 z-40 sm:hidden',
          widgetState !== 'open' ? 'hidden' : ''
        )}
        style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
        onClick={() => setWidgetState('closed')}
        aria-hidden
      />
      <div
        className={cn(
          'fixed bottom-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border-2 border-[#E9D7B7] bg-[#FAF8F4] text-[#381538] shadow-[0_24px_60px_-14px_rgba(75,0,75,0.45)] transition-all sm:bottom-6 sm:right-6 sm:w-[430px] print:hidden',
          widgetState === 'minimised' ? 'h-14' : 'h-[min(540px,76vh)] max-h-[76vh]',
        )}
        data-ob-chat-widget="1"
      >
        {/* Header */}
        <div
          className="flex h-14 flex-none items-center justify-between gap-2 border-b border-[#F2E4C6]/40 px-4 text-white"
          style={{
            background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#F2E4C6]/50 bg-white/15">
              {session?.status === 'active' ? (
                <Headphones className="h-4 w-4 text-[#FDE047]" />
              ) : (
                <Bot className="h-4 w-4 text-[#FDE047]" />
              )}
              <span className={cn(
                'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#4B004B]',
                wsConnected ? 'bg-emerald-400' : 'bg-amber-400'
              )} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">
                {session?.status === 'active' && session.agent_name
                  ? session.agent_name
                  : t('title')}
              </p>
              <p className="truncate text-[10px] font-semibold text-[#FCE7F3]">
                {session?.status === 'active'
                  ? 'Live Human Agent • Online'
                  : session?.status === 'waiting_agent'
                    ? 'Support Queue • Agent joining soon'
                    : t('subtitle')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {session && !isFinished && (
              <button
                type="button"
                title="Start a fresh chat"
                onClick={() => void resetConversation()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white/85 hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              title={widgetState === 'minimised' ? 'Expand' : 'Minimise'}
              onClick={() => setWidgetState(widgetState === 'minimised' ? 'open' : 'minimised')}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Close popup (keeps chat active)"
              onClick={() => setWidgetState('closed')}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {widgetState === 'open' && (
          <>
            {/* Live Agent / Queue Status Strip */}
            {session?.status === 'waiting_agent' && (
              <div className="flex flex-none items-center gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] font-semibold text-amber-900">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600" />
                <span>In live support queue — an agent will join shortly. You can still use the assistant below!</span>
              </div>
            )}
            {session?.status === 'active' && (
              <div className="flex flex-none items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-3.5 py-2 text-[11px] font-semibold text-emerald-900">
                <Headphones className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>Connected live with {session.agent_name || 'Blooming Buy Support'}</span>
              </div>
            )}

            {/* Chat messages */}
            <div className="flex-1 overflow-y-auto scroll-smooth px-3 py-4 space-y-3">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <MessageCircle className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm font-medium text-muted-foreground">Connecting Blooming Buy Support…</p>
                </div>
              )}

              {messages.map((msg) => (
                <ChatMessageRenderer
                  key={msg.id}
                  msg={msg}
                  userInitial={user?.name?.[0]?.toUpperCase() ?? 'G'}
                  onQuickReply={handleQuickReply}
                  onAction={(action, payload) => void runQuickAction(action, payload)}
                />
              ))}

              {(agentTyping || actionBusy || sending) && (
                <div className="flex items-end gap-2">
                  <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#4B004B]/10 text-[#4B004B]">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                  <div className="rounded-2xl rounded-bl-sm border border-[#EAD9BC] bg-white px-4 py-2.5">
                    <div className="flex gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#830283]/60 animate-bounce [animation-delay:0ms]" />
                      <span className="h-2 w-2 rounded-full bg-[#830283]/60 animate-bounce [animation-delay:150ms]" />
                      <span className="h-2 w-2 rounded-full bg-[#830283]/60 animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Wrapped Quick Actions (ALL 6 buttons always visible & reachable!) */}
            {!isFinished && (
              <div className="flex flex-none flex-wrap gap-1.5 border-t border-[#EAD9BC] bg-[#FFFDF9] px-2.5 py-2">
                {QUICK_ACTIONS.map((a) => {
                  const isHuman = a === 'Talk to Human';
                  const isPayment = a === 'Payment Help';
                  return (
                    <button
                      key={a}
                      type="button"
                      disabled={actionBusy || sending}
                      onClick={() => void runQuickAction(a)}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-50',
                        isHuman
                          ? 'border-[#D9266E] bg-gradient-to-r from-[#4B004B] to-[#D9266E] text-white hover:brightness-110'
                          : isPayment
                            ? 'border-[#C9A86A] bg-[#FFF8E7] text-[#78530E] hover:bg-[#FDEFC7]'
                            : 'border-[#E6D3B3] bg-white text-[#4B004B] hover:border-[#830283] hover:bg-[#FAF5FF]'
                      )}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Finished banner */}
            {isFinished && (
              <div className="border-t border-[#EAD9BC] bg-[#FFF8EC] px-4 py-3 text-center">
                <p className="text-xs font-medium text-[#6E5C6E]">This conversation has been resolved.</p>
                <button
                  type="button"
                  onClick={() => { setSession(null); void loadSession(); }}
                  className="mt-1.5 rounded-full bg-gradient-to-r from-[#4B004B] to-[#D9266E] px-4 py-1.5 text-xs font-bold text-white"
                >
                  Start a new conversation
                </button>
              </div>
            )}

            {/* Pending file chips */}
            {!isFinished && pendingFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-[#EAD9BC] px-3 py-2">
                {pendingFiles.map((url, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-full bg-[#4B004B]/10 px-2.5 py-1 text-xs font-medium text-[#4B004B]">
                    <Paperclip className="h-3 w-3" />
                    File {i + 1}
                    <button type="button" onClick={() => setPendingFiles((p) => p.filter((_, j) => j !== i))}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Input */}
            {!isFinished && (
              <div className="flex flex-none items-end gap-2 border-t border-[#EAD9BC] bg-white px-3 py-2.5">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-[#E6D3B3] text-[#6E5C6E] transition-colors hover:border-[#830283] hover:text-[#4B004B] disabled:opacity-50"
                >
                  {uploading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFile}
                  accept="image/*,.pdf,.doc,.docx,.txt"
                />
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => { setInputText(e.target.value); emitCustomerTyping(); }}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message…"
                  className="flex-1 resize-none rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3 py-2 text-sm leading-snug text-[#2E0030] placeholder:text-[#8A7A8A] focus:border-[#830283] focus:outline-none focus:ring-2 focus:ring-[#830283]/20"
                  style={{ maxHeight: 80, overflowY: 'auto' }}
                />
                <button
                  type="button"
                  disabled={sending || (!inputText.trim() && pendingFiles.length === 0)}
                  onClick={() => void sendMessage()}
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-xl text-white transition-all hover:brightness-110 disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
