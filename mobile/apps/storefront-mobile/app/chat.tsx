import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Headphones, Send } from 'lucide-react-native';
import { BadgePill, RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

type ChatMsg = {
  id: string;
  sender: string;
  content: string;
  createdAt?: string;
};

function normalizeMessages(raw: unknown): ChatMsg[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m: any, idx: number) => ({
      id: String(m.id || m.timestamp || idx),
      sender: String(m.sender || m.role || 'bot').toLowerCase(),
      content: String(m.content || m.text || m.message || '').trim(),
      createdAt: m.createdAt || m.timestamp,
    }))
    .filter((m) => m.content.length > 0);
}

export default function LiveChatScreen() {
  const { locale, user } = useStoreApp();
  const isBn = locale === 'bn';
  const listRef = useRef<FlatList<ChatMsg>>(null);
  const visitorIdRef = useRef<string>(`mob-${Date.now().toString(36)}`);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<string>('bot');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const syncSession = async (isInitial = false) => {
    try {
      const res = isInitial
        ? await storefrontApi.startChat({
            name: user?.name || 'Guest',
            email: user?.email || undefined,
            phone: user?.phone || undefined,
            visitorId: user ? undefined : visitorIdRef.current,
          })
        : await storefrontApi.chatSession(user ? undefined : visitorIdRef.current);

      const sess = res?.session;
      if (sess?.id) {
        setSessionId(String(sess.id));
        setSessionStatus(String(sess.status || 'bot'));
        setMessages(normalizeMessages(sess.messages));
      }
    } catch {
      /* retry on next poll */
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    void syncSession(true);
    const poll = setInterval(() => {
      void syncSession(false);
    }, 4000);
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setText('');
    setSending(true);
    const tempId = `local-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, sender: 'customer', content: trimmed }]);
    try {
      let sid = sessionId;
      if (!sid) {
        const started = await storefrontApi.startChat({
          name: user?.name || 'Guest',
          visitorId: user ? undefined : visitorIdRef.current,
        });
        sid = started?.session?.id || null;
        if (sid) setSessionId(String(sid));
      }
      if (sid) {
        const res = await storefrontApi.sendChatMessage(sid, trimmed, user ? undefined : visitorIdRef.current);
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

  const handleEscalate = async () => {
    if (!sessionId) return;
    try {
      const res = await storefrontApi.escalateChat(sessionId, user ? undefined : visitorIdRef.current);
      if (res?.session) {
        setSessionStatus(String(res.session.status || 'waiting_agent'));
        setMessages(normalizeMessages(res.session.messages));
      }
      Alert.alert(
        isBn ? 'এজেন্ট সংযুক্ত হচ্ছে' : 'Live Agent Requested',
        isBn ? 'আমাদের সাপোর্ট টিম শীঘ্রই উত্তর দেবেন।' : 'Our Blooming Buy support specialist has been notified and will reply here shortly.',
      );
    } catch {
      /* non-fatal */
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Live Status Bar + Escalate to Human Agent */}
      <View style={styles.topStrip}>
        <BadgePill
          label={
            sessionStatus === 'agent' || sessionStatus === 'active'
              ? isBn ? 'লাইভ এজেন্ট যুক্ত' : 'Live Agent Connected'
              : sessionStatus === 'waiting_agent'
                ? isBn ? 'এজেন্টের অপেক্ষায়…' : 'Waiting for Agent…'
                : isBn ? 'ব্লুমিং বাই সাপোর্ট' : 'Blooming Buy Support'
          }
          tone={sessionStatus === 'agent' ? 'success' : 'plum'}
        />
        {sessionStatus === 'bot' ? (
          <Pressable onPress={handleEscalate} style={styles.agentBtn}>
            <Headphones size={14} color={STOREFRONT_COLORS.plum} />
            <Text style={styles.agentBtnText}>{isBn ? 'লাইভ এজেন্ট' : 'Talk to Human'}</Text>
          </Pressable>
        ) : null}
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
            ListEmptyComponent={
              <View style={styles.welcome}>
                <Text style={styles.welcomeTitle}>
                  {isBn ? 'ব্লুমিং বাই লাইভ সাপোর্ট' : 'Blooming Buy Live Support'}
                </Text>
                <Text style={styles.welcomeSub}>
                  {isBn
                    ? 'অর্ডার, পণ্য, ডেলিভারি বা হোলসেল নিয়ে যেকোনো প্রশ্ন এখানে লিখুন।'
                    : 'Ask anything about products, delivery, or wholesale — our team replies directly here.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isMine = item.sender === 'customer' || item.sender === 'user';
              return (
                <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleAgent]}>
                  {!isMine ? (
                    <Text style={styles.senderTag}>
                      {item.sender === 'admin' || item.sender === 'agent' ? 'Blooming Buy Agent' : 'Blooming Assistant'}
                    </Text>
                  ) : null}
                  <Text style={[styles.bubbleText, isMine && { color: '#FFFFFF' }]}>{item.content}</Text>
                </View>
              );
            }}
          />
        )}
        <View style={styles.inputBar}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={handleSend}
            placeholder={isBn ? 'মেসেজ লিখুন…' : 'Type your message…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={handleSend} disabled={sending} style={styles.sendBtn} accessibilityLabel="Send">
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
  list: { padding: 16, gap: 10 },
  welcome: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  welcomeTitle: { fontSize: 17, fontWeight: '700', color: STOREFRONT_COLORS.plum },
  welcomeSub: { fontSize: 13, color: STOREFRONT_COLORS.textSecondary, textAlign: 'center', lineHeight: 19 },
  bubble: { maxWidth: '84%', borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: STOREFRONT_COLORS.cta },
  bubbleAgent: {
    alignSelf: 'flex-start',
    backgroundColor: STOREFRONT_COLORS.surface,
    borderWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
  },
  senderTag: { fontSize: 10, fontWeight: '800', color: STOREFRONT_COLORS.goldInk, textTransform: 'uppercase' },
  bubbleText: { fontSize: 14, color: STOREFRONT_COLORS.plum, lineHeight: 20 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderColor: STOREFRONT_COLORS.border,
    backgroundColor: STOREFRONT_COLORS.surface,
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
