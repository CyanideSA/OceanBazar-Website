'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { api } from '@/lib/api';
import {
  getCurrentPushSubscription,
  initPushNotifications,
  isPushSupported,
  sendTestPushNotification,
  unsubscribePushNotifications,
} from '@/lib/pushNotifications';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

export default function AccountNotificationsPage() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { items, markRead, markAllRead } = useNotifications();
  const remove = useNotificationsStore((s) => s.remove);

  const [pushState, setPushState] = useState<'checking' | 'unsupported' | 'prompt' | 'granted' | 'denied'>('checking');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!isPushSupported()) {
        if (active) setPushState('unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        if (active) setPushState('denied');
        return;
      }
      const [browserSub, serverStatus] = await Promise.all([
        getCurrentPushSubscription(),
        api.get('/push/status').then((r) => r.data).catch(() => null),
      ]);
      if (!active) return;
      if (Notification.permission === 'granted' && (browserSub || serverStatus?.subscribed)) {
        setPushState('granted');
      } else {
        setPushState('prompt');
      }
    })();
    return () => { active = false; };
  }, []);

  async function handleEnablePush() {
    setBusy(true);
    setFeedback(null);
    const res = await initPushNotifications();
    setBusy(false);
    if (res.ok) {
      setPushState('granted');
      setFeedback({
        kind: 'ok',
        text: isBn
          ? 'ব্রাউজার পুশ নোটিফিকেশন সফলভাবে চালু হয়েছে!'
          : 'Browser push notifications connected! Click "Send Test Alert" to verify.',
      });
    } else {
      if (res.reason === 'denied') setPushState('denied');
      else if (res.reason === 'unsupported') setPushState('unsupported');
      setFeedback({ kind: 'err', text: res.message || 'Could not enable push notifications.' });
    }
  }

  async function handleDisablePush() {
    setBusy(true);
    setFeedback(null);
    await unsubscribePushNotifications();
    setBusy(false);
    setPushState('prompt');
    setFeedback({
      kind: 'ok',
      text: isBn ? 'এই ব্রাউজারে পুশ নোটিফিকেশন বন্ধ করা হয়েছে।' : 'Push notifications paused on this browser.',
    });
  }

  async function handleTestPush() {
    setTesting(true);
    setFeedback(null);
    const res = await sendTestPushNotification();
    setTesting(false);
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        text: isBn
          ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে — আপনার ব্রাউজার/ডিভাইসে দেখুন!'
          : 'Test notification sent! Check your browser / device notification tray.',
      });
    } else {
      setFeedback({ kind: 'err', text: res.error || 'Could not send test notification.' });
    }
  }

  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <div className="space-y-6">
      {/* Header Hero */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE68A]">
            <Bell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-black sm:text-2xl">{t('title')}</h1>
            <p className="text-xs font-medium text-white/85">
              {unreadCount > 0
                ? isBn
                  ? `${unreadCount}টি অপঠিত নোটিফিকেশন`
                  : `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}`
                : isBn
                  ? 'সব নোটিফিকেশন পড়া হয়েছে'
                  : 'You are all caught up'}
            </p>
          </div>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-extrabold text-[#FDE68A] backdrop-blur-xs transition hover:bg-white/25"
          >
            <CheckCheck className="h-4 w-4" />
            {t('markAllAsRead')}
          </button>
        )}
      </div>

      {/* Live Browser Push Notification Connection Card */}
      <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                pushState === 'granted'
                  ? 'bg-emerald-100 text-emerald-700'
                  : pushState === 'denied'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white'
              }`}
            >
              {pushState === 'granted' ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : pushState === 'denied' ? (
                <ShieldAlert className="h-6 w-6" />
              ) : (
                <BellRing className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-[#2E0030] sm:text-base">
                  {isBn ? 'লাইভ অর্ডার ও অফার পুশ অ্যালার্ট' : 'Live Order & Offer Push Alerts'}
                </p>
                {pushState === 'granted' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    <Sparkles className="h-3 w-3" /> {isBn ? 'সংযুক্ত' : 'Connected'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#6E5C6E]">
                {pushState === 'granted'
                  ? isBn
                    ? 'এই ব্রাউজারে পুশ নোটিফিকেশন চালু আছে। শিপমেন্ট, কুরিয়ার ও ফ্ল্যাশ সেলের তাৎক্ষণিক আপডেট পাবেন।'
                    : 'Connected to this browser. You will receive real-time order tracking, courier, and flash deal alerts even when the tab is closed.'
                  : pushState === 'denied'
                    ? isBn
                      ? 'আপনার ব্রাউজার সেটিংস থেকে bloomingbuy.shop-এর নোটিফিকেশন ব্লক করা আছে। অ্যাড্রেস বারের লক আইকনে ক্লিক করে Allow করুন।'
                      : 'Notifications are blocked in your browser settings. Click the lock/site-settings icon in the address bar and set Notifications to Allow.'
                    : pushState === 'unsupported'
                      ? isBn
                        ? 'এই ব্রাউজারে ওয়েব পুশ সাপোর্ট করে না। Chrome/Edge বা হোম স্ক্রিনে অ্যাড করে চেষ্টা করুন।'
                        : 'Web Push is not supported in this browser. Try Chrome, Edge, Firefox, or add Blooming Buy to your home screen.'
                      : isBn
                        ? 'অর্ডার আপডেট, ডেলিভারি ও এক্সক্লুসিভ অফার পেতে ব্রাউজার পুশ নোটিফিকেশন চালু করুন।'
                        : 'Connect this browser to receive instant delivery updates, Steadfast tracking alerts, and exclusive flash deals.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pushState === 'granted' ? (
              <>
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTestPush}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
                >
                  {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {isBn ? 'টেস্ট অ্যালার্ট পাঠান' : 'Send Test Alert'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDisablePush}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-xs font-bold text-[#6E5C6E] hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                >
                  <BellOff className="h-3.5 w-3.5" />
                  {isBn ? 'বন্ধ করুন' : 'Disable'}
                </button>
              </>
            ) : pushState === 'prompt' || pushState === 'checking' ? (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={busy || pushState === 'checking'}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4 text-[#FDE047]" />}
                {busy ? (isBn ? 'চালু হচ্ছে…' : 'Connecting…') : (isBn ? 'পুশ নোটিফিকেশন চালু করুন' : 'Enable Push Alerts')}
              </button>
            ) : null}
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Mobile App Instant Push Alerts Promo */}
      <AppStoreBadges
        variant="compact"
        titleEn="Get Instant Mobile Push Alerts on the Blooming Buy App"
        titleBn="ব্লুমিং বাই অ্যাপে তাৎক্ষণিক মোবাইল পুশ অ্যালার্ট পান"
        subtitleEn="Never miss a Steadfast delivery update, flash sale drop, or Bloom Points bonus."
        subtitleBn="অর্ডার ডেলিভারি, ফ্ল্যাশ সেল ও ব্লুম পয়েন্ট আপডেট সরাসরি ফোনেই পান।"
      />

      {/* Notification Feed */}
      {items.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white px-6 py-14 text-center">
          <Bell className="mx-auto mb-3 h-12 w-12 text-[#D8C5E0]" />
          <p className="text-base font-extrabold text-[#2E0030]">{t('noNotifications')}</p>
          <p className="mt-1 text-xs text-[#6E5C6E]">
            {isBn ? 'আপনার নতুন অর্ডার ও অফারের আপডেট এখানে দেখা যাবে।' : 'Your order updates, rewards, and offers will appear here.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((n) => (
            <li
              key={n.id}
              className={`rounded-2xl border p-4 transition-all ${
                n.read
                  ? 'border-[#EFE2CE] bg-white'
                  : 'border-[#D9266E]/40 bg-gradient-to-r from-[#FFF8FC] to-[#FAF3FA] shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => !n.read && markRead(n.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    {!n.read && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D9266E]" />}
                    <p className="text-sm font-extrabold text-[#2E0030]">{n.title}</p>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5C6E] sm:text-sm">{n.body}</p>
                  <p className="mt-2 text-[11px] font-medium text-[#9A8B9A]">
                    {new Date(n.createdAt).toLocaleString(isBn ? 'bn-BD' : 'en-US')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => remove(n.id)}
                  aria-label={t('remove')}
                  className="rounded-xl p-2 text-[#9A8B9A] transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
