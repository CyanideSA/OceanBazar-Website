'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { referralApi } from '@/lib/api';
import { Copy, Check, Users, Gift, TrendingUp, Link2, Share2, Sparkles } from 'lucide-react';
import { format } from 'date-fns';

interface ReferralStats {
  code: string | null;
  shareUrl: string;
  clickCount: number;
  signupCount: number;
  earnedPoints: number;
  events: { event: string; pointsAwarded: number; createdAt: string }[];
}

export default function ReferralPage() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const [copied, setCopied] = useState<'code' | 'url' | null>(null);

  const { data, isLoading } = useQuery<ReferralStats>({
    queryKey: ['referral-stats'],
    queryFn: () => referralApi.stats().then((r) => r.data),
    staleTime: 60_000,
  });

  const copy = async (text: string, type: 'code' | 'url') => {
    await navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2000);
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-3xl bg-[#F3E9F4]" />
        <div className="h-48 animate-pulse rounded-3xl bg-[#F3E9F4]" />
      </div>
    );
  }

  const stats = data ?? { code: null, shareUrl: '', clickCount: 0, signupCount: 0, earnedPoints: 0, events: [] };
  const waShareText = encodeURIComponent(
    `Shop authentic beauty & ornaments at Blooming Buy! Sign up with my referral code ${stats.code || ''} and get started: ${stats.shareUrl || 'https://bloomingbuy.shop'}`
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-[26px] border border-[#E6D3B3] bg-gradient-to-br from-[#3A003D] via-[#67056C] to-[#D9266E] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
              <Sparkles className="h-3.5 w-3.5" />
              {isBn ? 'বন্ধুদের সাথে শেয়ার করুন' : 'Blooming Buy Rewards'}
            </span>
            <h1 className="font-serif text-2xl font-black sm:text-3xl">
              {isBn ? 'রেফার করুন ও ২০০ ব্লুম পয়েন্ট জিতুন' : 'Refer & Earn 200 Bloom Points'}
            </h1>
            <p className="text-xs font-medium text-white/85 sm:text-sm">
              {isBn
                ? 'আপনার বন্ধু রেফারেল কোড দিয়ে অ্যাকাউন্ট খুললেই আপনি পাবেন ২০০ ব্লুম পয়েন্ট!'
                : 'Share your personal link — every friend who signs up rewards you with 200 Bloom Points automatically!'}
            </p>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDE047] text-[#4B004B] shadow-md">
            <Gift className="h-7 w-7" />
          </div>
        </div>
      </div>

      {/* 3-Step Visual Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { step: '1', title: isBn ? 'লিঙ্ক শেয়ার করুন' : 'Share Your Link', desc: isBn ? 'হোয়াটসঅ্যাপ বা ফেসবুকে পাঠান' : 'Send via WhatsApp or Facebook' },
          { step: '2', title: isBn ? 'বন্ধু সাইন আপ করবে' : 'Friend Signs Up', desc: isBn ? 'আপনার কোড ব্যবহার করে রেজিস্টার' : 'They register using your code' },
          { step: '3', title: isBn ? '২০০ পয়েন্ট আয়!' : 'Earn 200 Points', desc: isBn ? 'পরবর্তী অর্ডারে ডিসকাউন্ট নিন' : 'Redeem for instant checkout savings' },
        ].map((item) => (
          <div key={item.step} className="rounded-2xl border border-[#E6D3B3] bg-white p-4 text-center shadow-xs">
            <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-sm font-black text-[#FDE047] shadow-sm">
              {item.step}
            </div>
            <p className="text-sm font-extrabold text-[#2E0030]">{item.title}</p>
            <p className="mt-0.5 text-xs text-[#6E5C6E]">{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Referral Code & Share Actions */}
      <div className="space-y-4 rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#830283]">
          {isBn ? 'আপনার রেফারেল কোড' : 'Your Personal Referral Code'}
        </p>

        <div className="flex items-center gap-3">
          <div className="flex-1 rounded-2xl border-2 border-dashed border-[#D9266E]/45 bg-[#FAF5FF] px-5 py-3.5 text-center sm:text-left">
            <span className="font-mono text-2xl font-black tracking-[0.22em] text-[#4B004B] sm:text-3xl">
              {stats.code ?? '—'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => stats.code && copy(stats.code, 'code')}
            disabled={!stats.code}
            className="inline-flex h-14 items-center gap-2 rounded-2xl px-5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-40"
            style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
          >
            {copied === 'code' ? <Check className="h-4 w-4 text-[#FDE047]" /> : <Copy className="h-4 w-4" />}
            {copied === 'code' ? (isBn ? 'কপি হয়েছে' : 'Copied') : (isBn ? 'কপি' : 'Copy')}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 truncate rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 font-mono text-xs text-[#4B004B]">
            {stats.shareUrl || '—'}
          </div>
          <button
            type="button"
            onClick={() => stats.shareUrl && copy(stats.shareUrl, 'url')}
            disabled={!stats.shareUrl}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E6D3B3] bg-white px-3.5 text-xs font-extrabold text-[#4B004B] hover:border-[#830283] hover:bg-[#FAF5FF] disabled:opacity-40"
          >
            {copied === 'url' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
            {copied === 'url' ? 'Copied' : 'Copy Link'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <a
            href={`https://wa.me/?text=${waShareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
          >
            <Share2 className="h-3.5 w-3.5" /> Share on WhatsApp
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(stats.shareUrl || '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#1877F2] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105"
          >
            <Share2 className="h-3.5 w-3.5" /> Share on Facebook
          </a>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: isBn ? 'লিঙ্ক ক্লিক' : 'Link Clicks', value: stats.clickCount, icon: TrendingUp, color: 'bg-sky-100 text-sky-700' },
          { label: isBn ? 'সাইন আপ' : 'Friend Signups', value: stats.signupCount, icon: Users, color: 'bg-emerald-100 text-emerald-700' },
          { label: isBn ? 'অর্জিত পয়েন্ট' : 'Points Earned', value: stats.earnedPoints.toLocaleString(), icon: Gift, color: 'bg-amber-100 text-amber-800' },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-[#E6D3B3] bg-white p-4 text-center shadow-xs">
            <div className={`mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl ${s.color}`}>
              <s.icon className="h-5 w-5" />
            </div>
            <p className="text-2xl font-black text-[#2E0030] tabular-nums">{s.value}</p>
            <p className="text-[11px] font-bold text-[#6E5C6E]">{s.label}</p>
          </div>
        ))}
      </div>

      {/* History */}
      {stats.events.length > 0 ? (
        <div className="rounded-[24px] border border-[#E6D3B3] bg-white overflow-hidden shadow-xs">
          <div className="border-b border-[#F2E6D0] px-5 py-3.5">
            <h2 className="text-sm font-extrabold text-[#2E0030]">Referral History</h2>
          </div>
          <ul className="divide-y divide-[#F2E6D0]">
            {stats.events.map((ev, i) => (
              <li key={i} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="text-sm font-bold text-[#2E0030] capitalize">
                    {ev.event === 'signup' ? 'New friend signup' : 'First purchase reward'}
                  </p>
                  <p className="text-xs text-[#6E5C6E]">{format(new Date(ev.createdAt), 'MMM dd, yyyy · HH:mm')}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                  +{ev.pointsAwarded} pts
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white p-8 text-center">
          <Gift className="mx-auto mb-2 h-10 w-10 text-[#D8C5E0]" />
          <p className="text-sm font-extrabold text-[#2E0030]">
            {isBn ? 'এখনো কোনো রেফারেল নেই' : 'No referrals yet'}
          </p>
          <p className="mt-1 text-xs text-[#6E5C6E]">
            {isBn ? 'উপরের লিঙ্কটি শেয়ার করে এখনই ব্লুম পয়েন্ট আয় শুরু করুন!' : 'Share your link above on WhatsApp or Facebook to start earning Bloom Points!'}
          </p>
        </div>
      )}
    </div>
  );
}
