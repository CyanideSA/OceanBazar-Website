import type { Metadata } from 'next';
import Link from 'next/link';
import { Bell, Coins, RefreshCw, ShieldCheck, ShoppingBag, Sparkles, Truck, Zap } from 'lucide-react';
import AppStoreBadges from '@/components/shared/AppStoreBadges';

export const metadata: Metadata = {
  title: 'Download Blooming Buy App — Android & iOS',
  description:
    'Download the official Blooming Buy mobile app for faster checkout, live Steadfast order tracking, instant flash sale push alerts, Bloom Points rewards, and automatic in-app updates.',
};

export default async function DownloadAppPage(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const isBn = locale === 'bn';

  const perks = [
    {
      Icon: Zap,
      title: isBn ? '১-ট্যাপ ফাস্ট চেকআউট' : '1-Tap Fast Checkout',
      desc: isBn
        ? 'সংরক্ষিত ঠিকানা ও ক্যাশ অন ডেলিভারি দিয়ে কয়েক সেকেন্ডেই অর্ডার সম্পন্ন করুন।'
        : 'Order your favorite skincare, ornaments & essentials in seconds with saved addresses & COD.',
      accent: 'from-[#4B004B] to-[#830283]',
    },
    {
      Icon: Truck,
      title: isBn ? 'লাইভ অর্ডার ট্র্যাকিং' : 'Live Parcel Tracking',
      desc: isBn
        ? 'অর্ডার প্লেস থেকে Steadfast কুরিয়ার ডেলিভারি পর্যন্ত প্রতিটি ধাপ লাইভ দেখুন।'
        : 'Follow every parcel step live with real-time Steadfast courier updates right to your doorstep.',
      accent: 'from-[#D9266E] to-[#F43F5E]',
    },
    {
      Icon: Bell,
      title: isBn ? 'ফ্ল্যাশ সেল পুশ অ্যালার্ট' : 'Instant Flash Deal Alerts',
      desc: isBn
        ? 'সীমিত সময়ের ফ্ল্যাশ সেল, নতুন স্টক ও মেম্বার কুপন সবার আগে ফোনেই জানুন।'
        : 'Be first to catch limited-time flash deals, restocks, and member-only promo coupons.',
      accent: 'from-[#9A742A] to-[#D4AF37]',
    },
    {
      Icon: Coins,
      title: isBn ? 'ব্লুম পয়েন্টস ও অটো আপডেট' : 'Bloom Points & Auto Updates',
      desc: isBn
        ? 'প্রতি অর্ডারে ব্লুম পয়েন্টস জিতুন এবং অ্যাপের ভেতর থেকেই নতুন ফিচার অটো আপডেট পান।'
        : 'Earn Bloom Points on every order and receive new features automatically via in-app updates.',
      accent: 'from-[#059669] to-[#10B981]',
    },
  ];

  return (
    <div
      className="relative overflow-hidden py-10 sm:py-16"
      style={{
        background:
          'radial-gradient(ellipse 75% 45% at 10% 0%, rgba(217,38,110,0.14) 0%, transparent 56%), ' +
          'radial-gradient(ellipse 70% 45% at 90% 8%, rgba(201,168,106,0.24) 0%, transparent 58%), ' +
          'linear-gradient(180deg, #FFF7FB 0%, #FAF8F4 52%, #FFFFFF 100%)',
      }}
    >
      <div className="container-tight">
        {/* Luxury Hero Card */}
        <div
          className="relative overflow-hidden rounded-[30px] border border-[#E5D3B3] px-6 py-10 text-center text-white shadow-[0_28px_70px_-24px_rgba(75,0,75,0.55)] sm:px-12 sm:py-14"
          style={{
            background: 'linear-gradient(112deg, #3A003A 0%, #6D036D 50%, #C2186B 100%)',
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full opacity-25 blur-3xl"
            style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
          />
          <div className="relative mx-auto flex flex-col items-center">
            <div className="h-24 w-24 overflow-hidden rounded-[26px] border-[3px] border-[#F6D68A] bg-[#FAF8F4] shadow-[0_18px_44px_-12px_rgba(0,0,0,0.45)] ring-4 ring-white/15">
              <img
                src="/brand/storefront-app-icon.png"
                alt="Blooming Buy Mobile App Icon"
                className="h-full w-full object-cover"
              />
            </div>

            <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#F6D68A]/50 bg-white/10 px-4 py-1 text-xs font-extrabold uppercase tracking-[0.18em] text-[#FDE047] backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {isBn ? 'অফিশিয়াল ব্লুমিং বাই মোবাইল অ্যাপ' : 'Official Blooming Buy Mobile App'}
            </span>

            <h1 className="mt-3 max-w-2xl font-serif text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              {isBn ? 'আপনার হাতের মুঠোয় প্রিমিয়াম শপিং' : 'Premium Beauty & Lifestyle in Your Pocket'}
            </h1>
            <p className="mt-3 max-w-xl text-sm font-medium leading-relaxed text-[#FCE7F3] sm:text-base">
              {isBn
                ? 'বাংলাদেশের যেকোনো প্রান্তে খাঁটি স্কিনকেয়ার, নেইলস, হেয়ার কেয়ার ও অর্নামেন্টস অর্ডার করুন আরও দ্রুত—সরাসরি অফিশিয়াল অ্যাপ থেকে।'
                : 'Shop genuine skincare, press-on nails, hair care & ornaments across all 64 districts of Bangladesh—faster, smoother, and packed with app alerts.'}
            </p>

            {/* Official Download Badges (Live-Synced with Admin CRM Settings) */}
            <div className="mt-7">
              <AppStoreBadges variant="buttons" />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-[#FDE68A]/95">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                {isBn ? '১০০% নিরাপদ অফিশিয়াল অ্যাপ' : '100% Verified Official Release'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-4 w-4" />
                {isBn ? 'স্বয়ংক্রিয় ইন-অ্যাপ আপডেট' : 'Automatic In-App Updates'}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Commercial Feature Cards */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {perks.map(({ Icon, title, desc, accent }) => (
            <div
              key={title}
              className="rounded-2xl border border-[#E5D3B3] bg-white p-5 shadow-[0_12px_28px_-16px_rgba(75,0,75,0.16)]"
            >
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${accent} text-white shadow-md`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-extrabold text-[#4B004B]">{title}</h2>
              <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#5E4863]">{desc}</p>
            </div>
          ))}
        </div>

        {/* Quick Android Install Tip + Continue Shopping CTA */}
        <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#E5D3B3] bg-white p-5 text-center sm:flex-row sm:text-left">
          <div>
            <p className="text-sm font-extrabold text-[#4B004B]">
              {isBn ? 'অ্যান্ড্রয়েডে ইনস্টল করার সহজ নির্দেশনা' : 'Quick Android Install Tip'}
            </p>
            <p className="mt-1 text-xs font-medium text-[#5E4863]">
              {isBn
                ? 'Google Play বাটনে ট্যাপ করে blooming_buy.apk ডাউনলোড করুন, ফাইলটি খুলুন এবং “Install” চাপুন — পরের সব আপডেট অ্যাপের ভেতর থেকেই অটোমেটিক হবে!'
                : 'Tap Google Play to download the official APK, open the file, and tap Install. All future updates install automatically inside the app!'}
            </p>
          </div>
          <Link
            href={`/${locale}/products`}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#4B004B] px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:bg-[#830283]"
          >
            <ShoppingBag className="h-4 w-4 text-[#FDE047]" />
            {isBn ? 'শপিং চালিয়ে যান' : 'Continue Shopping'}
          </Link>
        </div>
      </div>
    </div>
  );
}
