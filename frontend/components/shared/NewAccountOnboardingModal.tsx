'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import {
  X,
  Coins,
  MessageCircle,
  Mail,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  CheckCircle2,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import LiveChatLink from '@/components/chat/LiveChatLink';

export const ONBOARDING_PENDING_KEY = 'bb_new_account_onboarding_pending';

export function markNewAccountForOnboarding() {
  try {
    localStorage.setItem(ONBOARDING_PENDING_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * First-time-only onboarding modal shown once immediately after a customer
 * creates a new Blooming Buy account. Visual-first 4-step walkthrough covering:
 * 1) Bloom Points savings, 2) Live Chat, 3) Contact Us, 4) Return & Refund.
 */
export default function NewAccountOnboardingModal() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { user, isAuthenticated } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    try {
      const doneKey = `bb_onboarded_v1_${user.id}`;
      if (localStorage.getItem(doneKey) === '1') return;
      const pending = localStorage.getItem(ONBOARDING_PENDING_KEY) === '1';
      if (pending) {
        setOpen(true);
        setStep(0);
      }
    } catch {
      /* ignore */
    }
  }, [isAuthenticated, user?.id]);

  function finish() {
    try {
      localStorage.removeItem(ONBOARDING_PENDING_KEY);
      if (user?.id) localStorage.setItem(`bb_onboarded_v1_${user.id}`, '1');
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  if (!open) return null;

  const slides = [
    {
      Icon: Coins,
      badge: isBn ? 'ধাপ ১ / ৪ · ব্লুম পয়েন্ট' : 'STEP 1 / 4 · BLOOM POINTS',
      gradient: 'linear-gradient(125deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
      title: isBn ? 'স্বাগতম! প্রথম অর্ডার থেকেই টাকা বাঁচান 🎉' : 'Welcome! Save Money From Order #1 🎉',
      body: isBn
        ? 'প্রতি ৳১ শপিং-এ ১ ব্লুম পয়েন্ট, বন্ধু রেফারে +২০০ পয়েন্ট ও রিভিউতে +৫০ পয়েন্ট জিতুন — আর পরের অর্ডারে সরাসরি টাকা ডিসকাউন্ট নিন!'
        : 'Earn 1 Bloom Point per ৳1 spent, +200 Points for referring friends & +50 Points per review — then redeem for real Taka discounts!',
      actionHref: `/${locale}/bloom-points-guide`,
      actionLabel: isBn ? 'সম্পূর্ণ গাইড দেখুন' : 'See Bloom Points Guide',
      isChat: false,
    },
    {
      Icon: MessageCircle,
      badge: isBn ? 'ধাপ ২ / ৪ · লাইভ চ্যাট' : 'STEP 2 / 4 · LIVE CHAT',
      gradient: 'linear-gradient(125deg, #6D28D9 0%, #830283 55%, #EC4899 100%)',
      title: isBn ? '১ ক্লিকে তাৎক্ষণিক লাইভ চ্যাট 💬' : '1-Tap Instant Live Chat 💬',
      body: isBn
        ? 'পণ্য পছন্দ করতে বা অর্ডার নিয়ে যেকোনো প্রশ্ন থাকলে সরাসরি আমাদের লাইভ চ্যাটে মেসেজ দিন — রিয়েল টিম সাথে সাথে সাহায্য করবে।'
        : 'Need help picking a shade, size, or checking delivery? Tap Live Chat anytime to talk directly with our real support team.',
      actionHref: `/${locale}/chat`,
      actionLabel: isBn ? 'লাইভ চ্যাট খুলুন' : 'Open Live Chat',
      isChat: true,
    },
    {
      Icon: Mail,
      badge: isBn ? 'ধাপ ৩ / ৪ · যোগাযোগ' : 'STEP 3 / 4 · CONTACT US',
      gradient: 'linear-gradient(125deg, #4B004B 0%, #9D174D 60%, #F59E0B 100%)',
      title: isBn ? 'যেকোনো সময় যোগাযোগ করুন 📩' : 'Contact Us Anytime 📩',
      body: isBn
        ? 'সাপোর্ট টিকিট, ইমেইল বা বিজনেস ইনকোয়ারি — Contact Us পেজ থেকে যেকোনো সময় আমাদের সাথে যোগাযোগ করতে পারবেন।'
        : 'Reach our support team anytime via Contact Us or Support Tickets for fast, reliable help across all 64 districts.',
      actionHref: `/${locale}/contact`,
      actionLabel: isBn ? 'যোগাযোগ পেজ দেখুন' : 'Visit Contact Us',
      isChat: false,
    },
    {
      Icon: RotateCcw,
      badge: isBn ? 'ধাপ ৪ / ৪ · সহজ রিটার্ন ও রিফান্ড' : 'STEP 4 / 4 · RETURNS & REFUNDS',
      gradient: 'linear-gradient(125deg, #065F46 0%, #059669 55%, #10B981 100%)',
      title: isBn ? '৭ দিনের সহজ রিটার্ন ও রিফান্ড ✅' : '7-Day Easy Return & Refund ✅',
      body: isBn
        ? 'পণ্য হাতে পেয়ে কোনো সমস্যা হলে মাত্র ২ ক্লিকে রিটার্ন ও রিফান্ড আবেদন করতে পারবেন — ১০০% নিশ্চিন্তে শপিং করুন!'
        : 'Shop with 100% peace of mind — apply for a return or refund in 2 taps and track every step live.',
      actionHref: `/${locale}/returns`,
      actionLabel: isBn ? 'রিটার্ন ও রিফান্ড পেজ দেখুন' : 'See Returns & Refunds',
      isChat: false,
    },
  ];

  const current = slides[step];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1D0B24]/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'নতুন অ্যাকাউন্ট গাইড' : 'Welcome Guide'}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border-2 border-[#E5C998] bg-white shadow-[0_30px_80px_-15px_rgba(45,0,54,0.65)] animate-scale-in">
        {/* Top Visual Banner */}
        <div className="relative px-6 pt-6 pb-8 text-white" style={{ background: current.gradient }}>
          <button
            type="button"
            onClick={finish}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[11px] font-extrabold tracking-wider text-[#FDE047]">
            <Sparkles className="h-3 w-3 fill-[#FDE047]" />
            {current.badge}
          </span>

          <div className="mt-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 text-[#FDE047] shadow-inner backdrop-blur-sm">
            <current.Icon className="h-8 w-8" />
          </div>

          <h2 className="mt-4 font-serif text-xl font-black leading-snug sm:text-2xl">
            {current.title}
          </h2>
        </div>

        {/* Body */}
        <div className="p-6">
          <p className="text-sm font-medium leading-relaxed text-[#3d2a48]">
            {current.body}
          </p>

          {/* Direct 1-tap shortcut for this step */}
          <div className="mt-4">
            {current.isChat ? (
              <LiveChatLink
                href={current.actionHref}
                onOpen={finish}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C5E8] bg-[#FAF5FF] px-4 py-2 text-xs font-extrabold text-[#830283] transition hover:bg-[#F3E8FF]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {current.actionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </LiveChatLink>
            ) : (
              <Link
                href={current.actionHref}
                onClick={finish}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C5E8] bg-[#FAF5FF] px-4 py-2 text-xs font-extrabold text-[#830283] transition hover:bg-[#F3E8FF]"
              >
                {current.actionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {/* Step Dots */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Step ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? 'w-7 bg-[#830283]' : 'w-2 bg-[#E5D3B3]'
                }`}
              />
            ))}
          </div>

          {/* Navigation Controls */}
          <div className="mt-6 flex items-center justify-between gap-3">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#DFC79E] px-4 py-2 text-xs font-extrabold text-[#4B004B] transition hover:bg-[#FAF8F4]"
              >
                <ChevronLeft className="h-4 w-4" />
                {isBn ? 'পূর্ববর্তী' : 'Back'}
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="min-h-[44px] px-3 text-xs font-bold text-[#6E5A7A] hover:text-[#4B004B]"
              >
                {isBn ? 'এড়িয়ে যান' : 'Skip'}
              </button>
            )}

            {step < slides.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(slides.length - 1, s + 1))}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110"
                style={{ background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
              >
                <span>{isBn ? 'পরবর্তী ধাপ' : 'Next Step'}</span>
                <ArrowRight className="h-4 w-4 text-[#FDE047]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110"
                style={{ background: 'linear-gradient(95deg, #059669 0%, #10B981 100%)' }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isBn ? 'শপিং শুরু করুন!' : 'Start Shopping!'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
