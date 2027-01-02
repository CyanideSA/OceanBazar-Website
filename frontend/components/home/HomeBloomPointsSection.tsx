'use client';

import Link from 'next/link';
import { useLocale } from 'next-intl';
import {
  UserPlus,
  ShoppingBag,
  Coins,
  Gift,
  ArrowRight,
  Check,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

/**
 * Editorial Blooming Buy Rewards Section — Warm Ivory + Deep Plum + Champagne Gold.
 * Clean, high-trust 4-step structure without SaaS fintech card mockups, nested glass boxes,
 * or rainbow neon arrows.
 */
export default function HomeBloomPointsSection() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { isAuthenticated } = useAuthStore();
  const { setLoginDialogOpen } = useUIStore();

  const steps = [
    {
      num: '1',
      Icon: UserPlus,
      title: isBn ? 'ফ্রি সাইন আপ করুন' : 'Create a Free Account',
      desc: isBn ? 'মাত্র ১০ সেকেন্ডে আপনার মেম্বারশিপ চালু করুন।' : 'Join Blooming Buy Rewards in 10 seconds.',
    },
    {
      num: '2',
      Icon: ShoppingBag,
      title: isBn ? 'পছন্দের পণ্য অর্ডার করুন' : 'Shop & Deliver',
      desc: isBn ? 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন।' : 'Every delivered order earns points automatically.',
    },
    {
      num: '3',
      Icon: Coins,
      title: isBn ? 'ব্লুম পয়েন্ট জমা করুন' : 'Earn Bloom Points',
      desc: isBn
        ? 'প্রতি ৳১ শপিং-এ ১pt, বন্ধু রেফারে +২০০pt এবং রিভিউতে +৫০pt।'
        : '1 pt per ৳1 spent, +200 pts per referral & +50 pts per review.',
    },
    {
      num: '4',
      Icon: Gift,
      title: isBn ? 'ডিসকাউন্ট হিসেবে ব্যবহার করুন' : 'Redeem for Cash Off',
      desc: isBn ? 'পরের অর্ডারে চেকআউটে সরাসরি টাকা ছাড় নিন।' : 'Apply points directly at checkout for instant Taka savings.',
    },
  ];

  return (
    <section
      className="border-t border-[#EAE0D0] bg-[#FAF8F4] py-12 sm:py-16"
      data-ob-bloom-points-home="1"
    >
      <div className="container-tight">
        <div className="rounded-3xl border border-[#E5D7C0] bg-white p-6 sm:p-10 lg:p-12">
          {/* Top Editorial Split */}
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2
                className={`font-serif text-2xl font-bold text-[#4B004B] sm:text-4xl ${
                  isBn ? 'leading-[1.35]' : 'leading-[1.15] tracking-tight'
                }`}
              >
                {isBn
                  ? 'প্রতিটি অর্ডারে ব্লুম পয়েন্ট জিতুন ও সরাসরি টাকা বাঁচান'
                  : 'Earn Bloom Points on Every Order'}
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5E4863] sm:text-base">
                {isBn
                  ? 'Blooming Buy মেম্বার হিসেবে প্রতিটি ডেলিভার্ড অর্ডার, বন্ধু রেফার ও প্রোডাক্ট রিভিউতে ব্লুম পয়েন্ট জমা হয়—যা পরের অর্ডারে নগদ ছাড় হিসেবে ব্যবহার করা যায়।'
                  : 'Every delivered order, friend referral, and verified review builds your Bloom Points balance—redeemable directly for Taka discounts at checkout.'}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={`/${locale}/bloom-points-guide`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#4B004B] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#830283]"
                >
                  <span>{isBn ? 'কিভাবে কাজ করে দেখুন' : 'See How It Works'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                {isAuthenticated ? (
                  <Link
                    href={`/${locale}/account/points`}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#4B004B]/25 bg-[#FAF8F4] px-6 py-3 text-sm font-bold text-[#4B004B] transition-colors hover:border-[#830283] hover:text-[#830283]"
                  >
                    <Coins className="h-4 w-4 text-[#82601C]" />
                    <span>{isBn ? 'আমার ব্লুম পয়েন্ট দেখুন' : 'View My Bloom Points'}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => setLoginDialogOpen(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#4B004B]/25 bg-[#FAF8F4] px-6 py-3 text-sm font-bold text-[#4B004B] transition-colors hover:border-[#830283] hover:text-[#830283]"
                  >
                    <UserPlus className="h-4 w-4 text-[#82601C]" />
                    <span>{isBn ? 'ফ্রি মেম্বার হোন' : 'Join Free Now'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Clean Reward Rate Ledger (Replaces generic fintech credit card mockup) */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E5D7C0] bg-[#FAF8F4] p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#82601C]">
                  {isBn ? 'পয়েন্ট আয়ের হার' : 'Bloom Points Earn Rates'}
                </p>
                <dl className="mt-4 divide-y divide-[#E8DEC8]">
                  <div className="flex items-center justify-between py-3 first:pt-0">
                    <dt className="text-sm font-semibold text-[#4B004B]">
                      {isBn ? 'প্রতিটি শপিং অর্ডার' : 'Every Delivered Order'}
                    </dt>
                    <dd className="text-base font-extrabold tabular-nums text-[#830283]">
                      {isBn ? '৳১ = ১ পয়েন্ট' : '৳1 = 1 pt'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm font-semibold text-[#4B004B]">
                      {isBn ? 'বন্ধু রেফার বোনাস' : 'Friend Referral Bonus'}
                    </dt>
                    <dd className="text-base font-extrabold tabular-nums text-[#830283]">+200 pts</dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-sm font-semibold text-[#4B004B]">
                      {isBn ? 'প্রোডাক্ট রিভিউ বোনাস' : 'Verified Review Bonus'}
                    </dt>
                    <dd className="text-base font-extrabold tabular-nums text-[#830283]">+50 pts</dd>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <dt className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <Check className="h-4 w-4 text-emerald-600" />
                      {isBn ? 'চেকআউটে সরাসরি রিডিম করুন' : 'Instant Taka discount at checkout'}
                    </dt>
                    <dd className="text-xs font-bold text-[#82601C]">
                      {isBn ? 'কোনো ঝামেলা নেই' : 'No expiry'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          {/* Clean 4-Step Editorial Row */}
          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[#EFE6D8] pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div key={s.num} className="flex flex-col">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FAF8F4] border border-[#E5D7C0] text-[#4B004B]">
                    <s.Icon className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#82601C]">
                    {isBn ? `ধাপ ${s.num}` : `Step ${s.num}`}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#4B004B]">{s.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5E4863]">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
