'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import {
  Sparkles,
  UserPlus,
  ShoppingBag,
  Coins,
  Gift,
  Users,
  Star,
  Crown,
  Shield,
  Award,
  MessageCircle,
  Mail,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
  Calculator,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import LiveChatLink from '@/components/chat/LiveChatLink';

export default function BloomPointsGuidePage() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { isAuthenticated } = useAuthStore();
  const { setLoginDialogOpen } = useUIStore();

  // Interactive visual savings calculator
  const [monthlySpend, setMonthlySpend] = useState(3000);
  const [friendsReferred, setFriendsReferred] = useState(2);
  const [reviewsWritten, setReviewsWritten] = useState(3);

  const totalPoints = monthlySpend + friendsReferred * 200 + reviewsWritten * 50;
  // ~10% reward value (e.g., 1,000 pts = ৳100 discount)
  const estimatedCashDiscount = Math.round(totalPoints / 10);

  return (
    <div className="bg-[#FAF8F4] pb-16">
      {/* ── HERO BANNER ── */}
      <section
        className="relative overflow-hidden py-12 text-white sm:py-16"
        style={{
          background: 'linear-gradient(125deg, #2D0036 0%, #5B0268 42%, #A21072 78%, #E11D74 100%)',
        }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute -left-16 -top-16 h-72 w-72 rounded-full opacity-35 blur-3xl"
            style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
          />
          <div
            className="absolute -bottom-20 -right-16 h-80 w-80 rounded-full opacity-35 blur-3xl"
            style={{ background: 'radial-gradient(circle, #F97316 0%, transparent 70%)' }}
          />
        </div>

        <div className="container-tight relative z-10 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/60 bg-black/25 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-[#FDE047]">
            <Sparkles className="h-3.5 w-3.5 fill-[#FDE047]" />
            {isBn ? 'Blooming Buy সঞ্চয় গাইড' : 'Blooming Buy Savings Guide'}
          </span>

          <h1 className="mx-auto mt-4 max-w-3xl font-serif text-3xl font-black leading-tight sm:text-5xl">
            {isBn ? (
              <>
                প্রথম অর্ডার থেকেই <span className="text-[#FDE047]">ব্লুম পয়েন্ট</span> দিয়ে টাকা বাঁচানোর সহজ গাইড
              </>
            ) : (
              <>
                How To Save Money On Every Order With <span className="text-[#FDE047]">Bloom Points</span>
              </>
            )}
          </h1>

          <p className="mx-auto mt-3 max-w-2xl text-sm font-medium text-[#FCE7F3] sm:text-lg">
            {isBn
              ? 'কোনো জটিল নিয়ম নেই — ৪টি সহজ ধাপে পয়েন্ট জিতুন এবং পরবর্তী অর্ডারে সরাসরি টাকা ছাড় উপভোগ করুন।'
              : 'No complicated rules — follow 4 effortless visual steps to earn points and unlock instant cash discounts.'}
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {isAuthenticated ? (
              <Link
                href={`/${locale}/account/points`}
                className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-gradient-to-r from-[#FDE047] to-[#F59E0B] px-7 py-3 text-sm font-black text-[#3B003B] shadow-lg transition hover:brightness-105"
              >
                <Coins className="h-4 w-4" />
                {isBn ? 'আমার ব্যালেন্স দেখুন' : 'Check My Points Balance'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setLoginDialogOpen(true)}
                className="inline-flex min-h-[50px] items-center gap-2 rounded-full bg-gradient-to-r from-[#FDE047] to-[#F59E0B] px-7 py-3 text-sm font-black text-[#3B003B] shadow-lg transition hover:brightness-105"
              >
                <UserPlus className="h-4 w-4" />
                {isBn ? 'ফ্রি সাইন আপ করুন' : 'Sign Up Free Now'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
            <Link
              href={`/${locale}/products`}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-full border-2 border-white/40 bg-white/10 px-7 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <ShoppingBag className="h-4 w-4 text-[#FDE047]" />
              {isBn ? 'শপিং শুরু করুন' : 'Start Shopping'}
            </Link>
          </div>
        </div>
      </section>

      {/* ── VISUAL 4-STEP PLAYBOOK ── */}
      <section className="container-tight mt-10 sm:mt-14">
        <div className="mb-7 text-center">
          <h2 className="font-serif text-2xl font-black text-[#4B004B] sm:text-3xl">
            {isBn ? '৪টি সহজ ধাপ — ছবি দেখেই বুঝে নিন' : '4 Simple Steps — Visual Walkthrough'}
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '1',
              Icon: UserPlus,
              bg: 'from-[#F59E0B] to-[#F97316]',
              title: isBn ? 'অ্যাকাউন্ট খুলুন' : 'Create Free Account',
              body: isBn
                ? 'Google বা Email দিয়ে ১০ সেকেন্ডে সাইন আপ করুন। সাথে সাথেই আপনার ব্লুম ওয়ালেট চালু হয়ে যাবে।'
                : 'Sign up with Google or Email in 10 seconds. Your Bloom Wallet activates automatically.',
              pill: isBn ? '১০০% ফ্রি' : '100% Free',
            },
            {
              step: '2',
              Icon: ShoppingBag,
              bg: 'from-[#EC4899] to-[#D9266E]',
              title: isBn ? 'অর্ডার করুন (COD)' : 'Order Anything (COD)',
              body: isBn
                ? 'পছন্দের পণ্য অর্ডার করুন। হাতে পণ্য পেয়ে দেখে ক্যাশ অন ডেলিভারি পেমেন্ট করুন।'
                : 'Order your favorite skincare, nails, tops & more. Pay safely via Cash on Delivery.',
              pill: isBn ? 'ক্যাশ অন ডেলিভারি' : 'Zero Risk COD',
            },
            {
              step: '3',
              Icon: Coins,
              bg: 'from-[#8B5CF6] to-[#6D28D9]',
              title: isBn ? '৩ উপায়ে পয়েন্ট জমান' : 'Earn 3 Easy Ways',
              body: isBn
                ? 'প্রতি ৳১ কেনাকাটায় ১ পয়েন্ট, বন্ধু রেফারে +২০০ পয়েন্ট, আর রিভিউ লিখলে +৫০ পয়েন্ট!'
                : '1 Point per ৳1 spent, +200 Points per referred friend, and +50 Points per product review!',
              pill: isBn ? '৳১=১ · +২০০ · +৫০' : 'Shop · Refer · Review',
            },
            {
              step: '4',
              Icon: Gift,
              bg: 'from-[#10B981] to-[#059669]',
              title: isBn ? 'চেকআউটে ছাড় নিন!' : 'Redeem Instant Cash Off',
              body: isBn
                ? 'পয়েন্ট প্যাকেজ (১,০০০ / ৫,০০০ / ১০,০০০) রিডিম করে পরের অর্ডারে সরাসরি টাকা ডিসকাউন্ট পান!'
                : 'Redeem 1,000 / 5,000 / 10,000 point packs and watch your checkout total drop immediately!',
              pill: isBn ? 'সরাসরি টাকা ছাড়' : 'Instant Taka Discount',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col rounded-[26px] border-2 border-[#EFE1C6] bg-white p-5 shadow-[0_14px_34px_-16px_rgba(75,0,75,0.18)]"
            >
              <div className="flex items-center justify-between">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${item.bg} text-white shadow-md`}>
                  <item.Icon className="h-6 w-6" />
                </span>
                <span className="rounded-full bg-[#FAF5FF] px-3 py-1 text-xs font-black text-[#830283] border border-[#E9D5FF]">
                  {isBn ? `ধাপ ${item.step}` : `STEP ${item.step}`}
                </span>
              </div>
              <h3 className="mt-4 text-lg font-black text-[#261430]">{item.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#5F4B6B]">{item.body}</p>
              <div className="mt-4 inline-flex w-fit items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {item.pill}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── INTERACTIVE SAVINGS CALCULATOR ── */}
      <section className="container-tight mt-12">
        <div className="overflow-hidden rounded-[28px] border-2 border-[#E5C998] bg-white p-6 shadow-[0_20px_50px_-18px_rgba(75,0,75,0.22)] sm:p-8">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#FAF5FF] px-3.5 py-1 text-xs font-extrabold text-[#830283] border border-[#E9D5FF]">
                <Calculator className="h-3.5 w-3.5" />
                {isBn ? 'লাইভ সঞ্চয় ক্যালকুলেটর' : 'Interactive Savings Estimator'}
              </div>
              <h2 className="font-serif text-2xl font-black text-[#4B004B] sm:text-3xl">
                {isBn ? 'দেখুন আপনি কত টাকা সাশ্রয় করতে পারবেন!' : 'See How Much You Can Save!'}
              </h2>

              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex justify-between text-sm font-bold text-[#261430]">
                    <span>{isBn ? 'আপনার শপিং পরিমাণ' : 'Your Shopping Spend'}</span>
                    <span className="text-[#D9266E]">৳{monthlySpend.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={25000}
                    step={500}
                    value={monthlySpend}
                    onChange={(e) => setMonthlySpend(Number(e.target.value))}
                    className="h-2.5 w-full cursor-pointer accent-[#830283]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-sm font-bold text-[#261430]">
                    <span>{isBn ? 'বন্ধুদের রেফার সংখ্যা (+২০০ পয়েন্ট/জন)' : 'Friends Referred (+200 pts each)'}</span>
                    <span className="text-[#830283]">{friendsReferred}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={1}
                    value={friendsReferred}
                    onChange={(e) => setFriendsReferred(Number(e.target.value))}
                    className="h-2.5 w-full cursor-pointer accent-[#D9266E]"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-sm font-bold text-[#261430]">
                    <span>{isBn ? 'প্রোডাক্ট রিভিউ (+৫০ পয়েন্ট/রিভিউ)' : 'Product Reviews (+50 pts each)'}</span>
                    <span className="text-[#D97706]">{reviewsWritten}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={reviewsWritten}
                    onChange={(e) => setReviewsWritten(Number(e.target.value))}
                    className="h-2.5 w-full cursor-pointer accent-[#F59E0B]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div
                className="rounded-[24px] p-6 text-center text-white shadow-xl"
                style={{ background: 'linear-gradient(135deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
              >
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#F2E4C6]">
                  {isBn ? 'আপনার মোট অর্জিত ব্লুম পয়েন্ট' : 'Your Total Bloom Points'}
                </p>
                <p className="mt-2 font-mono text-4xl font-black tabular-nums text-[#FDE047] sm:text-5xl">
                  {totalPoints.toLocaleString()}
                </p>
                <div className="mt-4 rounded-2xl bg-white/15 p-4 backdrop-blur-sm">
                  <p className="text-xs font-bold text-[#FCE7F3]">
                    {isBn ? 'আনুমানিক ইনস্ট্যান্ট ডিসকাউন্ট ভ্যালু' : 'Estimated Cash Discount Value'}
                  </p>
                  <p className="mt-1 text-3xl font-black text-white">৳{estimatedCashDiscount.toLocaleString()}</p>
                </div>
                <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] font-bold text-[#F2E4C6]">
                  <span className="rounded-full bg-black/25 px-3 py-1">
                    <Users className="mr-1 inline h-3 w-3" /> +{friendsReferred * 200} pts
                  </span>
                  <span className="rounded-full bg-black/25 px-3 py-1">
                    <Star className="mr-1 inline h-3 w-3" /> +{reviewsWritten * 50} pts
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── TIER BENEFITS ── */}
      <section className="container-tight mt-12">
        <h2 className="mb-6 text-center font-serif text-2xl font-black text-[#4B004B] sm:text-3xl">
          {isBn ? 'মেম্বারশিপ স্তর ও অতিরিক্ত সুবিধা' : 'Membership Tiers & Perks'}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              Icon: Shield,
              name: isBn ? 'ব্রোঞ্জ' : 'Bronze',
              spend: isBn ? '৳০ – ৳৯,৯৯৯' : '৳0 – ৳9,999',
              badge: 'bg-amber-100 text-amber-800',
              perks: isBn
                ? ['প্রতি ৳১ এ ১ ব্লুম পয়েন্ট', 'চেকআউট ডিসকাউন্ট রিডিম', 'মেম্বার-অনলি কুপন']
                : ['1 Bloom Point per ৳1 spent', 'Redeem points at checkout', 'Member-only coupons'],
            },
            {
              Icon: Award,
              name: isBn ? 'সিলভার' : 'Silver',
              spend: isBn ? '৳১০,০০০+' : '৳10,000+',
              badge: 'bg-slate-100 text-slate-800',
              perks: isBn
                ? ['ব্রোঞ্জের সব সুবিধা', 'ফ্ল্যাশ সেলে আগাম প্রবেশ', 'বোনাস ক্যাম্পেইন পয়েন্ট']
                : ['All Bronze perks', 'Early access to Flash Sales', 'Bonus campaign points'],
            },
            {
              Icon: Crown,
              name: isBn ? 'গোল্ড VIP' : 'Gold VIP',
              spend: isBn ? '৳৫০,০০০+' : '৳50,000+',
              badge: 'bg-yellow-100 text-yellow-800',
              perks: isBn
                ? ['সিলভারের সব সুবিধা', 'অগ্রাধিকার VIP সাপোর্ট', '৳১,৫০০+ অর্ডারে ফ্রি ডেলিভারি']
                : ['All Silver perks', 'Priority VIP support', 'Free shipping on ৳1,500+ orders'],
            },
          ].map((tier) => (
            <div key={tier.name} className="rounded-[24px] border border-[#EFE1C6] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${tier.badge}`}>
                  <tier.Icon className="h-3.5 w-3.5" />
                  {tier.name}
                </span>
                <span className="text-xs font-bold text-[#6E5A7A]">{tier.spend}</span>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-[#3d2a48]">
                {tier.perks.map((p) => (
                  <li key={p} className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── CUSTOMER HELP & ZERO-RISK GUARANTEE CARDS ── */}
      <section className="container-tight mt-12">
        <h2 className="mb-6 text-center font-serif text-2xl font-black text-[#4B004B] sm:text-3xl">
          {isBn ? 'যেকোনো প্রয়োজনে আমরা পাশে আছি' : 'Need Help? 1-Tap Support & Easy Returns'}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col justify-between rounded-[24px] border border-[#EFE1C6] bg-white p-5 shadow-sm">
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FCE7F3] text-[#D9266E]">
                <MessageCircle className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-base font-black text-[#261430]">
                {isBn ? 'তাৎক্ষণিক লাইভ চ্যাট' : 'Instant Live Chat'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5F4B6B]">
                {isBn ? 'অর্ডার, পণ্য বা ব্লুম পয়েন্ট নিয়ে সরাসরি আমাদের টিমের সাথে কথা বলুন।' : 'Chat directly with our Blooming Buy team anytime for instant help.'}
              </p>
            </div>
            <LiveChatLink
              href={`/${locale}/chat`}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-extrabold text-white transition hover:brightness-110"
            >
              <MessageCircle className="h-4 w-4 text-[#FDE047]" />
              {isBn ? 'লাইভ চ্যাট শুরু করুন' : 'Open Live Chat'}
            </LiveChatLink>
          </div>

          <div className="flex flex-col justify-between rounded-[24px] border border-[#EFE1C6] bg-white p-5 shadow-sm">
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#4B004B]">
                <Mail className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-base font-black text-[#261430]">
                {isBn ? 'যোগাযোগ করুন' : 'Contact Us Anytime'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5F4B6B]">
                {isBn ? 'ইমেইল বা সাপোর্ট টিকিটের মাধ্যমে যেকোনো সাহায্য নিন ২৪–৪৮ ঘণ্টার মধ্যে।' : 'Reach us by email or support ticket — real humans respond fast.'}
              </p>
            </div>
            <Link
              href={`/${locale}/contact`}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#DFC79E] bg-[#FAF8F4] px-4 py-2 text-xs font-extrabold text-[#4B004B] transition hover:border-[#830283]"
            >
              {isBn ? 'যোগাযোগ পেজ দেখুন' : 'Go to Contact Us'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col justify-between rounded-[24px] border border-[#EFE1C6] bg-white p-5 shadow-sm">
            <div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#15803D]">
                <RotateCcw className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-base font-black text-[#261430]">
                {isBn ? '৭ দিনের সহজ রিটার্ন ও রিফান্ড' : '7-Day Easy Return & Refund'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5F4B6B]">
                {isBn ? 'পণ্য পছন্দ না হলে বা সমস্যা থাকলে ২ ক্লিকে রিটার্ন ও রিফান্ড আবেদন করুন।' : 'Something not right? Request a return or refund in 2 clicks with full tracking.'}
              </p>
            </div>
            <Link
              href={`/${locale}/returns`}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
            >
              {isBn ? 'রিটার্ন ও রিফান্ড আবেদন' : 'Apply for Return / Refund'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
