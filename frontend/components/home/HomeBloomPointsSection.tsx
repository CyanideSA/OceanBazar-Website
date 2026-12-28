'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import {
  UserPlus,
  ShoppingBag,
  Coins,
  Gift,
  Users,
  Star,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Crown,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

/**
 * High-conversion, visual-first Bloom Points showcase — final section of the Homepage before Footer.
 * Built for Bangladeshi shoppers who scan visuals & numbers quickly: bold graphics, animated shimmer,
 * visual 1 -> 2 -> 3 -> 4 roadmap, realistic rewards card mockup, and "See How It Works" CTA.
 */
export default function HomeBloomPointsSection() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { isAuthenticated } = useAuthStore();
  const { setLoginDialogOpen } = useUIStore();

  const steps = [
    {
      num: '01',
      Icon: UserPlus,
      color: 'from-[#F59E0B] to-[#F97316]',
      title: isBn ? 'ফ্রি সাইন আপ করুন' : 'Sign Up Free',
      desc: isBn ? 'মাত্র ১০ সেকেন্ডে অ্যাকাউন্ট খুলুন' : 'Create your account in 10 seconds',
      chips: [],
    },
    {
      num: '02',
      Icon: ShoppingBag,
      color: 'from-[#EC4899] to-[#D9266E]',
      title: isBn ? 'অর্ডার করুন' : 'Place Your Order',
      desc: isBn ? 'ক্যাশ অন ডেলিভারিতে শপিং করুন' : 'Shop favorites with Cash on Delivery',
      chips: [],
    },
    {
      num: '03',
      Icon: Coins,
      color: 'from-[#8B5CF6] to-[#6D28D9]',
      title: isBn ? 'ব্লুম পয়েন্ট জিতুন' : 'Earn Bloom Points',
      desc: isBn ? '৩টি সহজ উপায়ে পয়েন্ট আয় করুন' : 'Stack points 3 effortless ways:',
      chips: [
        { Icon: ShoppingBag, text: isBn ? 'শপিং (৳১ = ১pt)' : 'Shopping (৳1=1pt)' },
        { Icon: Users, text: isBn ? 'রেফার (+২০০pt)' : 'Refer (+200pt)' },
        { Icon: Star, text: isBn ? 'রিভিউ (+৫০pt)' : 'Review (+50pt)' },
      ],
    },
    {
      num: '04',
      Icon: Gift,
      color: 'from-[#10B981] to-[#059669]',
      title: isBn ? 'ডিসকাউন্ট রিডিম করুন' : 'Redeem Cash Off',
      desc: isBn ? 'পরবর্তী অর্ডারে সরাসরি টাকা ছাড় পান!' : 'Turn points into instant Taka discounts!',
      chips: [],
    },
  ];

  return (
    <section
      className="relative overflow-x-clip py-7 pb-9 sm:py-14"
      data-ob-bloom-points-home="1"
    >
      <style>{`
        @keyframes bbCoinFloat {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-8px) rotate(3deg); }
        }
        @keyframes bbCardShimmer {
          0% { transform: translateX(-120%) skewX(-18deg); }
          100% { transform: translateX(240%) skewX(-18deg); }
        }
        .bb-coin-float { animation: bbCoinFloat 3.6s ease-in-out infinite; }
        .bb-card-shimmer { animation: bbCardShimmer 3.8s ease-in-out infinite; }
      `}</style>

      <div className="container-tight">
        <div
          className="relative overflow-hidden rounded-[28px] border-2 border-[#E9C98E] p-5 text-white shadow-[0_18px_40px_-14px_rgba(75,0,75,0.34)] sm:rounded-[32px] sm:p-8 lg:p-11"
          style={{
            background:
              'linear-gradient(125deg, #2D0036 0%, #5B0268 40%, #9E0E6F 75%, #D9266E 100%)',
          }}
        >
          {/* Ambient radial champagne & rose light bursts */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="absolute -left-20 -top-20 h-72 w-72 rounded-full opacity-35 blur-3xl"
              style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
            />
            <div
              className="absolute -bottom-24 -right-20 h-80 w-80 rounded-full opacity-35 blur-3xl"
              style={{ background: 'radial-gradient(circle, #F97316 0%, transparent 70%)' }}
            />
          </div>

          {/* Top Hero Split: Visual Promise Left + Realistic Rewards Card Mockup Right */}
          <div className="relative z-10 grid items-center gap-7 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/55 bg-black/25 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#FDE047] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 fill-[#FDE047]" />
                <span>{isBn ? 'ব্লুম পয়েন্ট রিওয়ার্ড ক্লাব' : 'BLOOM POINTS REWARDS'}</span>
              </span>

              <h2
                className={`mt-3 font-serif text-2xl font-black text-white sm:text-4xl ${
                  isBn ? 'leading-[1.35]' : 'leading-[1.12] tracking-tight'
                }`}
              >
                {isBn ? (
                  <>
                    প্রথম অর্ডার থেকেই <span className="text-[#FDE047]">টাকা সাশ্রয় করুন</span> — কেনাকাটায় জিতুন ফ্রি ডিসকাউন্ট!
                  </>
                ) : (
                  <>
                    Save Real Money <span className="text-[#FDE047]">From Your Very First Order</span>
                  </>
                )}
              </h2>

              <p className="mt-2.5 max-w-xl text-sm font-medium text-[#FCE7F3] sm:text-base">
                {isBn
                  ? 'Blooming Buy-তে প্রতিটি অর্ডার, বন্ধু রেফার ও প্রোডাক্ট রিভিউতে ব্লুম পয়েন্ট জমা হয় — যা পরের অর্ডারে সরাসরি টাকা ছাড় হিসেবে ব্যবহার করতে পারবেন।'
                  : 'Every order, friend referral, and review earns Bloom Points — spend them like real cash for instant discounts on your next order.'}
              </p>

              {/* Big Scannable Visual Highlight Counters */}
              <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-3">
                {[
                  { big: isBn ? '৳১ = ১' : '৳1 = 1', sub: isBn ? 'শপিং পয়েন্ট' : 'Point / Taka' },
                  { big: '+200', sub: isBn ? 'রেফার বোনাস' : 'Refer Bonus' },
                  { big: '+50', sub: isBn ? 'রিভিউ বোনাস' : 'Review Bonus' },
                ].map((stat) => (
                  <div
                    key={stat.big}
                    className="rounded-2xl border border-white/20 bg-white/10 px-3 py-2.5 text-center backdrop-blur-md"
                  >
                    <p className="text-lg font-black tabular-nums text-[#FDE047] sm:text-2xl">{stat.big}</p>
                    <p className="mt-0.5 text-[11px] font-bold text-white/90 sm:text-xs">{stat.sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Realistic Animated Bloom Points Card Mockup */}
            <div className="lg:col-span-5">
              <div className="bb-coin-float relative mx-auto max-w-sm overflow-hidden rounded-[26px] border-2 border-[#FDE047]/70 bg-gradient-to-br from-[#2B0033] via-[#4E035C] to-[#830283] p-5 shadow-[0_24px_50px_-10px_rgba(0,0,0,0.55)]">
                {/* Animated luxury shimmer sweep */}
                <div
                  aria-hidden
                  className="bb-card-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                />

                <div className="relative z-10">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDE047]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#FDE047]">
                      <Crown className="h-3.5 w-3.5" />
                      {isBn ? 'গোল্ড মেম্বার কার্ড' : 'GOLD REWARDS CARD'}
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#FDE047] to-[#F59E0B] text-[#4B004B] shadow-md">
                      <Coins className="h-5 w-5" />
                    </span>
                  </div>

                  <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[#F2E4C6]/85">
                    {isBn ? 'আপনার জমানো ব্যালেন্স' : 'Your Reward Balance'}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-black tabular-nums text-white">5,000</span>
                    <span className="text-sm font-extrabold text-[#FDE047]">PTS</span>
                  </div>

                  <div className="mt-4 rounded-2xl border border-emerald-300/40 bg-emerald-500/20 px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-emerald-100">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                        {isBn ? 'পরের অর্ডারে ইনস্ট্যান্ট ছাড়' : 'Instant Cash Off Unlocked'}
                      </span>
                      <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-xs font-black text-[#14261C]">
                        −৳500 OFF
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Visual 4-Step Flow: Step 1 -> Step 2 -> Step 3 -> Step 4 */}
          <div className="relative z-10 mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {steps.map((s, idx) => (
              <div
                key={s.num}
                className="relative flex flex-col rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md transition-transform duration-300 hover:-translate-y-1 hover:bg-white/15"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${s.color} text-white shadow-lg`}
                  >
                    <s.Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-2xl font-black text-white/25">{s.num}</span>
                </div>

                <h3 className="mt-3 text-base font-extrabold text-white">{s.title}</h3>
                <p className="mt-1 text-xs font-medium leading-relaxed text-[#FCE7F3]">{s.desc}</p>

                {s.chips.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {s.chips.map((c) => (
                      <span
                        key={c.text}
                        className="inline-flex items-center gap-1 rounded-full border border-[#FDE047]/40 bg-black/25 px-2 py-0.5 text-[10px] font-bold text-[#FDE047]"
                      >
                        <c.Icon className="h-2.5 w-2.5" />
                        {c.text}
                      </span>
                    ))}
                  </div>
                )}

                {idx < steps.length - 1 && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -right-3 top-1/2 z-20 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#FDE047] text-[#4B004B] shadow-md lg:flex"
                  >
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Bottom High-Conversion CTA Buttons */}
          <div className="relative z-10 mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={`/${locale}/bloom-points-guide`}
              className="group inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FBBF24] to-[#F59E0B] px-8 py-3 text-sm font-black text-[#3B003B] shadow-[0_14px_34px_-8px_rgba(253,224,71,0.60)] transition-all hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.98] sm:w-auto sm:text-base"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isBn ? 'কিভাবে কাজ করে দেখুন' : 'See How It Works'}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            {isAuthenticated ? (
              <Link
                href={`/${locale}/account/points`}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border-2 border-white/40 bg-white/10 px-7 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20 sm:w-auto"
              >
                <Coins className="h-4 w-4 text-[#FDE047]" />
                <span>{isBn ? 'আমার ব্লুম পয়েন্ট দেখুন' : 'View My Bloom Points'}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setLoginDialogOpen(true)}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full border-2 border-white/40 bg-white/10 px-7 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20 sm:w-auto"
              >
                <UserPlus className="h-4 w-4 text-[#FDE047]" />
                <span>{isBn ? 'ফ্রি অ্যাকাউন্ট খুলুন' : 'Join Free & Start Saving'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
