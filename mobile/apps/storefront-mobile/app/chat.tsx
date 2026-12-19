import React, { useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Send } from 'lucide-react-native';
import { RADIUS, STOREFRONT_COLORS, TOUCH_MIN } from '@bloomingbuy/design-system';
import { storefrontApi } from '../src/lib/api';
import { useStoreApp } from '../src/stores/useStoreApp';

export default function LiveChatScreen() {
  const { locale } = useStoreApp();
  const isBn = locale === 'bn';
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{ id: string; sender: string; content: string }>>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await storefrontApi.startChat();
        const sid = res?.session?.id || res?.id;
        if (sid) {
          setSessionId(sid);
          const msgs = await storefrontApi.chatMessages(sid);
          setMessages(Array.isArray(msgs?.messages) ? msgs.messages : []);
        }
      } catch { /* offline / guest fallback */ }
    })();
  }, []);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    setMessages((prev) => [...prev, { id: String(Date.now()), sender: 'customer', content: trimmed }]);
    if (sessionId) {
      try {
        await storefrontApi.sendChatMessage(sessionId, trimmed);
      } catch { /* non-fatal */ }
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.welcome}>
              <Text style={styles.welcomeTitle}>
                {isBn ? 'ব্লুমিং বাই লাইভ সাপোর্ট' : 'Blooming Buy Live Support'}
              </Text>
              <Text style={styles.welcomeSub}>
                {isBn
                  ? 'অর্ডার, পণ্য বা হোলসেল নিয়ে যেকোনো প্রশ্ন এখানে লিখুন।'
                  : 'Ask anything about products, delivery, or wholesale — our team replies right here.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = item.sender === 'customer' || item.sender === 'user';
            return (
              <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleAgent]}>
                <Text style={[styles.bubbleText, isMine && { color: '#FFFFFF' }]}>{item.content}</Text>
              </View>
            );
          }}
        />
        <View style={styles.inputBar}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={isBn ? 'মেসেজ লিখুন…' : 'Type your message…'}
            placeholderTextColor={STOREFRONT_COLORS.textMuted}
            style={styles.input}
          />
          <Pressable onPress={handleSend} style={styles.sendBtn} accessibilityLabel="Send">
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: STOREFRONT_COLORS.canvas },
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
  bubble: { maxWidth: '82%', borderRadius: RADIUS.lg, padding: 12 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: STOREFRONT_COLORS.cta },
  bubbleAgent: { alignSelf: 'flex-start', backgroundColor: STOREFRONT_COLORS.surface, borderWidth: 1, borderColor: STOREFRONT_COLORS.border },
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
