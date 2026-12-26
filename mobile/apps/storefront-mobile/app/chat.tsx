import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { io, type Socket } from 'socket.io-client';
import {
  Check,
  CheckCheck,
  Headphones,
  ImagePlus,
  Package,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react-native';
import { formatBdt, normalizeMediaUrl, optimizeCloudinaryUrl } from '@bloomingbuy/shared-core';
import { BadgePill, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storeHttpClient, storefrontApi } from '../src/lib/api';
import { storeTokenStorage } from '../src/lib/storage';
import { useStoreApp } from '../src/stores/useStoreApp';

type ChatMsg = {
  id: string;
  sender: string;
  senderName?: string;
  message: string;
  message_type?: string;
  content?: any;
  quickReplies?: string[];
  attachments?: string[];
  timestamp?: string;
  status?: 'sent' | 'read';
  readAt?: string | null;
};

const QUICK_ACTIONS = [
  { key: 'track_order', labelEn: 'Track Order', labelBn: 'অর্ডার ট্র্যাক', Icon: Truck },
  { key: 'browse_products', labelEn: 'Browse Products', labelBn: 'পণ্য খুঁজুন', Icon: ShoppingBag },
  { key: 'my_cart', labelEn: 'My Cart', labelBn: 'আমার কার্ট', Icon: Package },
  { key: 'return_item', labelEn: 'Return Item', labelBn: 'রিটার্ন', Icon: RotateCcw },
  { key: 'payment_help', labelEn: 'COD & Delivery', labelBn: 'ডেলিভারি তথ্য', Icon: Sparkles },
  { key: 'talk_to_human', labelEn: 'Talk to Human', labelBn: 'লাইভ এজেন্ট', Icon: Headphones },
] as const;

function normalizeMessages(raw: unknown): ChatMsg[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m: any, idx: number) => ({
      id: String(m.id || m.timestamp || idx),
      sender: String(m.sender || m.role || 'bot').toLowerCase(),
      senderName: m.senderName,
      message: String(m.message || m.text || (typeof m.content === 'string' ? m.content : '') || '').trim(),
      message_type: m.message_type || 'text',
      content: typeof m.content === 'object' ? m.content : undefined,
      quickReplies: Array.isArray(m.quickReplies) ? m.quickReplies : undefined,
      attachments: Array.isArray(m.attachments) ? m.attachments : undefined,
      timestamp: m.timestamp || m.createdAt,
      status: m.readAt || m.status === 'read' ? 'read' : 'sent',
      readAt: m.readAt || null,
    }))
    .filter((m) => m.message.length > 0 || m.content || (m.attachments && m.attachments.length > 0));
}

function TypingDots() {
  const d1 = useRef(new Animated.Value(0.3)).current;
  const d2 = useRef(new Animated.Value(0.3)).current;
  const d3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const mk = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 350, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.3, duration: 350, useNativeDriver: true }),
        ]),
      );
    const l1 = mk(d1, 0);
    const l2 = mk(d2, 180);
    const l3 = mk(d3, 360);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [d1, d2, d3]);

  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
      {[d1, d2, d3].map((v, i) => (
        <Animated.View key={i} style={[styles.tDot, { opacity: v }]} />
      ))}
    </View>
  );
}

export default function LiveChatScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';
  const listRef = useRef<FlatList<ChatMsg>>(null);
  const visitorIdRef = useRef<string>(`mob-${Date.now().toString(36)}`);
  const lastTypingSentRef = useRef<number>(0);
  const agentTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<string>('bot');
  const [agentName, setAgentName] = useState<string>('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [agentTyping, setAgentTyping] = useState(false);

  const markReadNow = (sid: string) => {
    void storefrontApi.chatRead(sid, user ? undefined : visitorIdRef.current);
  };

  const syncSession = async (isInitial = false) => {
    try {
      const res = isInitial
        ? await storefrontApi.startChat({
            name: user?.name || 'Guest',
            email: user?.email || undefined,
            phone: user?.phone || undefined,
            visitorId: user ? undefined : visitorIdRef.current,
            channel: 'mobile',
          })
        : await storefrontApi.chatSession(user ? undefined : visitorIdRef.current);

      const sess = res?.session;
      if (sess?.id) {
        setSessionId(String(sess.id));
        setSessionStatus(String(sess.status || 'bot'));
        if (sess.agent_name) setAgentName(String(sess.agent_name));
        const norm = normalizeMessages(sess.messages);
        setMessages(norm);
        const hasUnreadAgent = norm.some((m) => (m.sender === 'agent' || m.sender === 'admin') && !m.readAt);
        if (hasUnreadAgent) markReadNow(String(sess.id));
      }
    } catch {
      /* retry on next poll */
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  // Initial load + fallback polling every 8s
  useEffect(() => {
    void syncSession(true);
    const poll = setInterval(() => {
      void syncSession(false);
    }, 8000);
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Real-time Socket.IO connection for instant replies, typing indicator, & read receipts!
  useEffect(() => {
    let socket: Socket | null = null;
    let active = true;
    (async () => {
      const token = await storeTokenStorage.getAccessToken();
      if (!active) return;
      const origin = ((Constants.expoConfig?.extra?.apiUrl as string) || 'https://api.bloomingbuy.shop/api').replace(/\/api\/?$/, '');
      socket = io(origin, {
        auth: token ? { token } : { visitorId: visitorIdRef.current },
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        const uid = user?.id || visitorIdRef.current;
        socket?.emit('join:user', uid);
        if (sessionId) socket?.emit('join:chat', sessionId);
      });

      socket.on('chat:message', (payload: any) => {
        if (!active || !payload?.message) return;
        setAgentTyping(false);
        const incoming = normalizeMessages([payload.message])[0];
        if (!incoming) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) return prev;
          return [...prev, incoming];
        });
        if (payload.sessionId && (incoming.sender === 'agent' || incoming.sender === 'admin')) {
          markReadNow(String(payload.sessionId));
        }
      });

      socket.on('chat:agent_joined', (payload: any) => {
        if (!active) return;
        setSessionStatus('active');
        if (payload?.agentName) setAgentName(String(payload.agentName));
        const extra = normalizeMessages([payload?.systemMessage, payload?.message].filter(Boolean));
        if (extra.length) {
          setMessages((prev) => [...prev, ...extra.filter((e) => !prev.some((p) => p.id === e.id))]);
        }
      });

      socket.on('chat:agent_typing', () => {
        if (!active) return;
        setAgentTyping(true);
        if (agentTypingTimerRef.current) clearTimeout(agentTypingTimerRef.current);
        agentTypingTimerRef.current = setTimeout(() => setAgentTyping(false), 3500);
      });

      socket.on('chat:messages_read', (payload: any) => {
        if (!active) return;
        if (payload?.readBy === 'agent') {
          setMessages((prev) =>
            prev.map((m) =>
              m.sender === 'user' || m.sender === 'customer'
                ? { ...m, status: 'read', readAt: payload.at || new Date().toISOString() }
                : m,
            ),
          );
        }
      });

      socket.on('chat:session_finished', () => {
        if (!active) return;
        setSessionStatus('finished');
      });
    })();

    return () => {
      active = false;
      if (agentTypingTimerRef.current) clearTimeout(agentTypingTimerRef.current);
      socket?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, sessionId]);

  const handleTextChange = (val: string) => {
    setText(val);
    const now = Date.now();
    if (sessionId && val.trim().length > 0 && now - lastTypingSentRef.current > 2200) {
      lastTypingSentRef.current = now;
      void storefrontApi.chatTyping(sessionId);
    }
  };

  const handleSend = async (overrideMsg?: string, attachments?: string[]) => {
    const trimmed = (overrideMsg ?? text).trim();
    if ((!trimmed && !attachments?.length) || sending) return;
    if (!overrideMsg) setText('');
    setSending(true);
    const tempId = `local-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        sender: 'user',
        message: trimmed || 'Attachment',
        attachments,
        timestamp: new Date().toISOString(),
        status: 'sent',
      },
    ]);
    try {
      let sid = sessionId;
      if (!sid) {
        const started = await storefrontApi.startChat({
          name: user?.name || 'Guest',
          visitorId: user ? undefined : visitorIdRef.current,
          channel: 'mobile',
        });
        sid = started?.session?.id || null;
        if (sid) setSessionId(String(sid));
      }
      if (sid) {
        const res = await storefrontApi.sendChatMessage(
          sid,
          trimmed || 'Attachment',
          user ? undefined : visitorIdRef.current,
          attachments,
        );
        if (res?.session?.messages) {
          setMessages(normalizeMessages(res.session.messages));
          setSessionStatus(String(res.session.status || sessionStatus));
        } else {
          await syncSession(false);
        }
      }
    } catch (err: any) {
      Alert.alert('Chat Error', err?.response?.data?.error || 'Could not deliver message.');
    } finally {
      setSending(false);
    }
  };

  const handleQuickAction = async (actionKey: string, label?: string) => {
    if (actionKey === 'talk_to_human' || label?.toLowerCase().includes('human')) {
      await handleEscalate();
      return;
    }
    if (!sessionId) {
      await handleSend(label || actionKey);
      return;
    }
    setSending(true);
    try {
      const res = await storefrontApi.chatAction(
        sessionId,
        actionKey,
        undefined,
        user ? undefined : visitorIdRef.current,
      );
      if (res?.session?.messages) {
        setMessages(normalizeMessages(res.session.messages));
        setSessionStatus(String(res.session.status || sessionStatus));
      } else {
        await syncSession(false);
      }
    } catch {
      await handleSend(label || actionKey);
    } finally {
      setSending(false);
    }
  };

  const handleEscalate = async () => {
    if (!sessionId) return;
    try {
      const res = await storefrontApi.escalateChat(sessionId, user ? undefined : visitorIdRef.current);
      if (res?.session) {
        setSessionStatus(String(res.session.status || 'waiting_agent'));
        setMessages(normalizeMessages(res.session.messages));
      }
    } catch {
      /* non-fatal */
    }
  };

  const handlePickAttachment = async () => {
    if (!user) {
      Alert.alert(isBn ? 'সাইন ইন করুন' : 'Sign In Required', isBn ? 'ছবি পাঠাতে সাইন ইন করুন।' : 'Please sign in to attach images.');
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploading(true);
      const uri = res.assets[0].uri;
      const form = new FormData();
      form.append('file', { uri, name: `chat_${Date.now()}.jpg`, type: 'image/jpeg' } as unknown as Blob);
      const up = await storeHttpClient.post('/tickets/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 45_000,
      });
      const url = normalizeMediaUrl(String(up.data?.url || up.data?.secureUrl || ''));
      if (url) {
        await handleSend(text.trim() || 'Shared an image', [url]);
      }
    } catch {
      Alert.alert('Upload Failed', 'Could not upload image attachment.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Live Status Header + Talk to Human Button */}
      <View style={styles.topStrip}>
        <BadgePill
          label={
            sessionStatus === 'active' || sessionStatus === 'agent'
              ? agentName
                ? `${agentName} · Online`
                : isBn ? 'লাইভ এজেন্ট যুক্ত' : 'Live Agent Connected'
              : sessionStatus === 'waiting_agent'
                ? isBn ? 'এজেন্টের অপেক্ষায়…' : 'Connecting to Agent…'
                : isBn ? 'ব্লুমিং বাই সাপোর্ট' : 'Blooming Buy Concierge'
          }
          tone={sessionStatus === 'active' || sessionStatus === 'agent' ? 'success' : 'plum'}
        />
        {sessionStatus === 'bot' ? (
          <Pressable onPress={handleEscalate} style={styles.agentBtn}>
            <Headphones size={14} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.agentBtnText}>{isBn ? 'লাইভ এজেন্ট' : 'Talk to Human'}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Web-Parity Quick Action Buttons Strip */}
      <View style={styles.quickBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickBar}>
          {QUICK_ACTIONS.map((qa) => {
            const Icon = qa.Icon;
            return (
              <Pressable
                key={qa.key}
                onPress={() => void handleQuickAction(qa.key, qa.labelEn)}
                style={styles.quickBtn}
              >
                <Icon size={13} color={STOREFRONT_COLORS.plum} />
                <Text style={styles.quickBtnText}>{isBn ? qa.labelBn : qa.labelEn}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={STOREFRONT_COLORS.plum} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m, i) => `${m.id}-${i}`}
            contentContainerStyle={styles.list}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
            ListFooterComponent={
              agentTyping ? (
                <View style={styles.typingRow}>
                  <Text style={styles.typingLabel}>
                    {agentName || (isBn ? 'এজেন্ট' : 'Agent')} {isBn ? 'টাইপ করছেন' : 'is typing'}
                  </Text>
                  <TypingDots />
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              const isMine = item.sender === 'customer' || item.sender === 'user';
              const isSystem = item.sender === 'system';

              if (isSystem) {
                return (
                  <View style={styles.sysPill}>
                    <Text style={styles.sysText}>{item.message}</Text>
                  </View>
                );
              }

              return (
                <View style={{ gap: 6 }}>
                  <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleAgent]}>
                    {!isMine ? (
                      <Text style={styles.senderTag}>
                        {item.sender === 'admin' || item.sender === 'agent'
                          ? item.senderName || 'Blooming Buy Agent'
                          : 'Blooming Assistant'}
                      </Text>
                    ) : null}

                    {item.message ? (
                      <Text style={[styles.bubbleText, isMine && { color: '#FFFFFF' }]}>
                        {item.message.replace(/\*\*/g, '')}
                      </Text>
                    ) : null}

                    {/* Attachments */}
                    {Array.isArray(item.attachments) && item.attachments.length > 0 ? (
                      <View style={{ gap: 6, marginTop: 4 }}>
                        {item.attachments.map((att, aIdx) => (
                          <Image
                            key={aIdx}
                            source={{ uri: optimizeCloudinaryUrl(normalizeMediaUrl(att), 600) }}
                            style={styles.attachImg}
                            contentFit="cover"
                          />
                        ))}
                      </View>
                    ) : null}

                    {/* Rich Product Cards inside Chat (Exact Web ProductCardChat Parity) */}
                    {item.message_type === 'product_card' && Array.isArray(item.content) ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
                        {item.content.slice(0, 5).map((prod: any, pIdx: number) => (
                          <Pressable
                            key={prod.id || pIdx}
                            onPress={() => prod.id && router.push(`/product/${prod.id}`)}
                            style={styles.chatProdCard}
                          >
                            {prod.image ? (
                              <Image source={{ uri: optimizeCloudinaryUrl(prod.image, 260) }} style={styles.chatProdImg} contentFit="cover" />
                            ) : null}
                            <Text numberOfLines={2} style={styles.chatProdTitle}>{prod.title}</Text>
                            {prod.price ? (
                              <Text style={styles.chatProdPrice}>{formatBdt(Number(prod.price), locale)}</Text>
                            ) : null}
                          </Pressable>
                        ))}
                      </ScrollView>
                    ) : null}

                    {/* Rich Order Card inside Chat */}
                    {item.message_type === 'order_card' && item.content ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/track',
                            params: { orderNumber: item.content.orderNumber || item.content.id },
                          })
                        }
                        style={styles.chatOrderCard}
                      >
                        <Text style={styles.chatProdTitle}>
                          Order #{item.content.orderNumber || item.content.id}
                        </Text>
                        <Text style={styles.chatOrderSub}>
                          Status: {String(item.content.status || 'pending').replace(/_/g, ' ').toUpperCase()} · Tap to Track →
                        </Text>
                      </Pressable>
                    ) : null}

                    {/* Timestamp + Read Receipt Ticks (✓ Sent / ✓✓ Seen) */}
                    <View style={styles.metaFooter}>
                      {item.timestamp ? (
                        <Text style={[styles.timeText, isMine && { color: 'rgba(255,255,255,0.75)' }]}>
                          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      ) : null}
                      {isMine ? (
                        item.status === 'read' || item.readAt ? (
                          <CheckCheck size={14} color="#FDE68A" />
                        ) : (
                          <Check size={13} color="rgba(255,255,255,0.75)" />
                        )
                      ) : null}
                    </View>
                  </View>

                  {/* Bot Quick Reply Chips */}
                  {!isMine && Array.isArray(item.quickReplies) && item.quickReplies.length > 0 ? (
                    <View style={styles.replyChipsWrap}>
                      {item.quickReplies.map((qr) => (
                        <Pressable
                          key={qr}
                          onPress={() => void handleQuickAction(qr.toLowerCase().replace(/\s+/g, '_'), qr)}
                          style={styles.replyChip}
                        >
                          <Text style={styles.replyChipText}>{qr}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            }}
          />
        )}

        <View style={styles.inputBar}>
          <Pressable
            onPress={handlePickAttachment}
            disabled={uploading}
            style={styles.attachBtn}
            accessibilityLabel="Attach image"
          >
            {uploading ? (
              <ActivityIndicator size="small" color={STOREFRONT_COLORS.plum} />
            ) : (
              <ImagePlus size={19} color={STOREFRONT_COLORS.plum} />
            )}
          </Pressable>
          <TextInput
            value={text}
            onChangeText={handleTextChange}
            onSubmitEditing={() => void handleSend()}
            placeholder={isBn ? 'মেসেজ লিখুন…' : 'Type your message…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={() => void handleSend()} disabled={sending} style={styles.sendBtn} accessibilityLabel="Send">
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  agentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
  },
  agentBtnText: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  quickBarWrap: {
    borderBottomWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
  },
  quickBar: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  quickBtnText: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  list: { padding: 14, gap: 10 },
  sysPill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.surfaceSubtle,
  },
  sysText: { fontSize: 11, fontWeight: '600', color: STOREFRONT_COLORS.textMuted, textAlign: 'center' },
  bubble: { maxWidth: '86%', borderRadius: RADIUS.lg, padding: 12, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: STOREFRONT_COLORS.cta },
  bubbleAgent: {
    alignSelf: 'flex-start',
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  senderTag: { fontSize: 10, fontWeight: '800', color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  bubbleText: { fontSize: 14, color: STOREFRONT_COLORS.plum, lineHeight: 20 },
  attachImg: { width: 180, height: 140, borderRadius: RADIUS.md },
  chatProdCard: {
    width: 136,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.canvas,
    padding: 8,
    gap: 4,
  },
  chatProdImg: { width: '100%', height: 84, borderRadius: 8 },
  chatProdTitle: { fontSize: 12, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  chatProdPrice: { fontSize: 12, fontWeight: '800', color: STOREFRONT_COLORS.cta },
  chatOrderCard: {
    marginTop: 6,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: STOREFRONT_COLORS.goldTint,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.gold,
    gap: 2,
  },
  chatOrderSub: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.cta },
  metaFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 2 },
  timeText: { fontSize: 10, color: STOREFRONT_COLORS.textMuted },
  replyChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 4 },
  replyChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.plum,
    backgroundColor: '#FFFFFF',
  },
  replyChipText: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    marginTop: 4,
  },
  typingLabel: { fontSize: 11.5, fontWeight: '700', color: STOREFRONT_COLORS.textMuted },
  tDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: STOREFRONT_COLORS.plum },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
  },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: TOUCH_MIN,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.borderStrong,
    backgroundColor: STOREFRONT_COLORS.canvas,
    paddingHorizontal: 16,
    fontSize: 14,
    color: STOREFRONT_COLORS.plum,
  },
  sendBtn: {
    width: TOUCH_MIN,
    height: TOUCH_MIN,
    borderRadius: 24,
    backgroundColor: STOREFRONT_COLORS.plum,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
