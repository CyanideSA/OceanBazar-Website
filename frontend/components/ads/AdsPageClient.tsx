'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Flame,
  Gift,
  Globe,
  Loader2,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  UserCheck,
  Zap,
} from 'lucide-react';
import { cartApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import LoginDialog from '@/components/auth/LoginDialog';
import CartDrawer from '@/components/cart/CartDrawer';

export interface AdsCampaignProduct {
  id: string;
  titleEn: string;
  titleBn?: string | null;
  brand?: string | null;
  stock: number;
  ratingAvg: number;
  reviewCount: number;
  price: number;
  compareAt: number | null;
  image: string | null;
  hoverImage?: string | null;
  landingPageSlug?: string | null;
  defaultVariantId?: string | null;
  flashSale?: {
    saleId: string;
    name: string;
    flashPrice: number;
    originalPrice: number | null;
    endsAt: string;
    sold: number;
    maxUnits: number;
    discountPct: number;
  } | null;
}

export interface AdsPageClientProps {
  locale: 'en' | 'bn';
  adsPage: {
    id: string;
    slug: string;
    titleEn: string;
    titleBn?: string | null;
    subtitleEn?: string | null;
    subtitleBn?: string | null;
    bannerUrl?: string | null;
    metaPixelId?: string | null;
    flashSaleId?: string | null;
    views?: number;
  };
  flashSale?: {
    id: string;
    name: string;
    description?: string | null;
    bannerText?: string | null;
    bannerColor?: string | null;
    startsAt: string;
    endsAt: string;
    isLive: boolean;
  } | null;
  products: AdsCampaignProduct[];
}

function useCountdown(endsAt?: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return null;
  const diff = Math.max(0, new Date(endsAt).getTime() - now);
  if (diff <= 0) return { expired: true, d: '00', h: '00', m: '00', s: '00' };
  const totalSec = Math.floor(diff / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: false,
    d: pad(Math.floor(totalSec / 86400)),
    h: pad(Math.floor((totalSec % 86400) / 3600)),
    m: pad(Math.floor((totalSec % 3600) / 60)),
    s: pad(totalSec % 60),
  };
}

export default function AdsPageClient({ locale, adsPage, flashSale, products }: AdsPageClientProps) {
  const isBn = locale === 'bn';
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { cart, setCart, setOpen: setCartOpen, addLocalItem } = useCartStore();
  const setLoginDialogOpen = useUIStore((s) => s.setLoginDialogOpen);

  const [query, setQuery] = useState('');
  const [flashOnly, setFlashOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'savings' | 'rating'>('featured');
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const countdown = useCountdown(flashSale?.isLive ? flashSale.endsAt : null);
  const hasAnyFlash = useMemo(() => products.some((p) => Boolean(p.flashSale)), [products]);

  const title = (isBn && adsPage.titleBn) || adsPage.titleEn;
  const subtitle = (isBn && adsPage.subtitleBn) || adsPage.subtitleEn || (flashSale?.description || '');

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (flashOnly) list = list.filter((p) => Boolean(p.flashSale));
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.titleEn.toLowerCase().includes(q) ||
          (p.titleBn || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q),
      );
    }
    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    if (sortBy === 'rating') list.sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));
    if (sortBy === 'savings') {
      const sav = (p: AdsCampaignProduct) => (p.compareAt && p.compareAt > p.price ? p.compareAt - p.price : 0);
      list.sort((a, b) => sav(b) - sav(a));
    }
    return list;
  }, [products, flashOnly, query, sortBy]);

  const switchLocaleHref = () => {
    const next = isBn ? 'en' : 'bn';
    if (typeof window !== 'undefined' && window.location.search) {
      return `/${next}/ads/${adsPage.slug}${window.location.search}`;
    }
    return `/${next}/ads/${adsPage.slug}`;
  };

  const handleAddProduct = async (p: AdsCampaignProduct, goToCheckout = false) => {
    setBusyProductId(p.id);
    try {
      if (isAuthenticated) {
        const nextCart = await cartApi.add(p.id, 1, p.defaultVariantId || undefined);
        setCart(nextCart);
      } else {
        addLocalItem({
          productId: p.id,
          variantId: p.defaultVariantId || null,
          variantLabel: null,
          title: (isBn && p.titleBn) || p.titleEn,
          unitPrice: p.price,
          quantity: 1,
          image: p.image,
          stock: p.stock,
        });
      }
      if (typeof window !== 'undefined' && (window as any).fbq) {
        (window as any).fbq('track', 'AddToCart', {
          content_ids: [p.id],
          content_name: p.titleEn,
          content_type: 'product',
          value: p.price,
          currency: 'BDT',
        });
      }
      if (goToCheckout) {
        router.push(`/${locale}/checkout`);
      } else {
        setCartOpen(true);
      }
    } finally {
      setBusyProductId(null);
    }
  };

  const bagCount = cart?.itemCount ?? 0;
  const bagSubtotal = Number(cart?.subtotal ?? 0);

  return (
    <div
      className="relative min-h-screen overflow-x-hidden pb-24 text-[#1E1326]"
      style={{
        background: 'linear-gradient(155deg, #FFFDF8 0%, #FFF0F7 36%, #FEF5E4 70%, #F7ECFF 100%)',
      }}
    >
      <style>{`
        @keyframes adsFloat1 {
          0%, 100% { transform: translate3d(0,0,0) scale(1); }
          50% { transform: translate3d(24px,-18px,0) scale(1.07); }
        }
        @keyframes adsFloat2 {
          0%, 100% { transform: translate3d(0,0,0) scale(1); }
          50% { transform: translate3d(-22px,20px,0) scale(1.06); }
        }
        .ads-orb-1 { animation: adsFloat1 12s ease-in-out infinite; }
        .ads-orb-2 { animation: adsFloat2 14s ease-in-out infinite; }
      `}</style>

      {/* Cheerful Pastel-Luxury Ambient Background Orbs */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="ads-orb-1 absolute -top-24 -left-20 h-[26rem] w-[26rem] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(236,72,153,0.18) 0%, rgba(236,72,153,0) 70%)' }}
        />
        <div
          className="ads-orb-2 absolute top-1/4 -right-24 h-[28rem] w-[28rem] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, rgba(245,158,11,0) 70%)' }}
        />
        <div
          className="ads-orb-1 absolute bottom-0 left-1/3 h-96 w-96 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(131,2,131,0.13) 0%, rgba(131,2,131,0) 70%)' }}
        />
      </div>

      {adsPage.metaPixelId && (
        <Script
          id={`ads-pixel-${adsPage.slug}`}
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `if(window.fbq){fbq('init', ${JSON.stringify(adsPage.metaPixelId)});fbq('trackSingle', ${JSON.stringify(adsPage.metaPixelId)}, 'PageView');}`,
          }}
        />
      )}

      {/* Live Flash Sale Campaign Ribbon */}
      {flashSale && flashSale.isLive && countdown && !countdown.expired && (
        <div
          className="relative z-40 px-4 py-2.5 text-white shadow-md"
          style={{ background: 'linear-gradient(90deg, #4B004B 0%, #B81D7A 45%, #E11D48 80%, #F59E0B 100%)' }}
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-bold sm:text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 animate-pulse">
              <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              {isBn ? 'ফ্ল্যাশ সেল ক্যাম্পেইন' : 'FLASH SALE CAMPAIGN'}
            </span>
            <span>{flashSale.bannerText || flashSale.name}</span>
            <div className="flex items-center gap-1.5 font-mono">
              {[
                { val: countdown.d, lbl: 'd' },
                { val: countdown.h, lbl: 'h' },
                { val: countdown.m, lbl: 'm' },
                { val: countdown.s, lbl: 's' },
              ].map((seg) => (
                <span key={seg.lbl} className="rounded-md bg-black/30 px-1.5 py-0.5 text-xs font-extrabold">
                  {seg.val}{seg.lbl}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Campaign Header */}
      <header className="sticky top-0 z-30 border-b border-[#EADBC8]/80 bg-white/85 backdrop-blur-xl shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link href={`/${locale}`} className="flex items-center gap-2 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/blooming-buy-logo-480.png" alt="Blooming Buy" className="h-9 w-auto object-contain sm:h-11" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Switcher */}
            <Link
              href={switchLocaleHref()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#4B004B] transition hover:border-[#4B004B] hover:bg-white"
            >
              <Globe className="h-3.5 w-3.5 text-[#9A742A]" />
              <span>{isBn ? 'English' : 'বাংলা'}</span>
            </Link>

            {/* Member / Sign-In Chip */}
            {isAuthenticated && user ? (
              <Link
                href={`/${locale}/account/ob-points`}
                className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">{user.name}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setLoginDialogOpen(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#4B004B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#4B004B] hover:bg-[#FAF8F4]"
              >
                <Gift className="h-3.5 w-3.5 text-[#D9266E]" />
                <span>{isBn ? 'সাইন ইন' : 'Sign In'}</span>
              </button>
            )}

            {/* Bag Button */}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#4B004B] via-[#8E0B7B] to-[#D9266E] px-4 py-1.5 text-xs font-extrabold text-white shadow-md transition hover:brightness-110"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">{isBn ? 'ব্যাগ' : 'Bag'}</span>
              {bagCount > 0 && (
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-black text-[#4B004B]">
                  {bagCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
        {/* Hero Banner Card */}
        <section
          className="relative overflow-hidden rounded-[32px] border border-white/90 p-6 shadow-[0_24px_60px_-20px_rgba(75,0,75,0.20)] sm:p-10"
          style={{
            background: 'linear-gradient(135deg, #4B004B 0%, #830283 45%, #C8237D 78%, #F59E0B 100%)',
          }}
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="text-white lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  {flashSale ? (isBn ? '⚡ ফ্ল্যাশ ক্যাম্পেইন কালেকশন' : '⚡ Flash Campaign Collection') : (isBn ? 'বিশেষ ক্যাম্পেইন অফার' : 'Curated Campaign Offers')}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-100">
                  <Truck className="h-3.5 w-3.5" />
                  {isBn ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery'}
                </span>
              </div>
              <h1 className="mt-4 font-serif text-3xl font-extrabold leading-tight sm:text-5xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
                  {subtitle}
                </p>
              )}
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold text-amber-100">
                <span className="inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4" /> {isBn ? '১০০% অরিজিনাল' : '100% Authentic'}</span>
                <span>•</span>
                <span>{isBn ? `${products.length}টি নির্বাচিত পণ্য` : `${products.length} Handpicked Products`}</span>
                <span>•</span>
                <span>{isBn ? 'গেস্ট ও মেম্বার চেকআউট চালু' : 'Guest & Member Checkout Ready'}</span>
              </div>
            </div>

            {adsPage.bannerUrl && (
              <div className="overflow-hidden rounded-2xl border-2 border-white/30 bg-white/10 shadow-xl backdrop-blur-sm lg:col-span-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={adsPage.bannerUrl} alt={title} className="max-h-64 w-full object-contain" />
              </div>
            )}
          </div>
        </section>

        {/* Interactive Filter & Sort Bar */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/90 bg-white/85 p-3.5 shadow-sm backdrop-blur-md">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A742A]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isBn ? 'ক্যাম্পেইনের পণ্য খুঁজুন…' : 'Search campaign deals…'}
              className="w-full rounded-xl border border-[#EADBC8] bg-[#FAF8F4] py-2.5 pl-10 pr-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasAnyFlash && (
              <button
                type="button"
                onClick={() => setFlashOnly((f) => !f)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  flashOnly
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#F97316] text-white shadow-sm'
                    : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                {isBn ? 'শুধু ফ্ল্যাশ ডিল' : 'Flash Deals Only'}
              </button>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="min-h-[38px] rounded-full border border-[#EADBC8] bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-bold text-[#4B004B] focus:border-[#830283] focus:outline-none"
            >
              <option value="featured">{isBn ? 'জনপ্রিয় আগে' : 'Featured'}</option>
              <option value="savings">{isBn ? 'সর্বোচ্চ ছাড়' : 'Biggest Savings'}</option>
              <option value="price_asc">{isBn ? 'কম দাম আগে' : 'Price: Low to High'}</option>
              <option value="rating">{isBn ? 'সেরা রেটিং' : 'Top Rated'}</option>
            </select>
          </div>
        </div>

        {/* High-Conversion Product Grid */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredProducts.map((p) => {
            const pTitle = (isBn && p.titleBn) || p.titleEn;
            const discPct = p.compareAt && p.compareAt > p.price
              ? Math.round(((p.compareAt - p.price) / p.compareAt) * 100)
              : p.flashSale?.discountPct || 0;
            const claimedPct = p.flashSale
              ? Math.min(100, Math.max(15, Math.round((p.flashSale.sold / Math.max(1, p.flashSale.maxUnits)) * 100)))
              : 0;
            const isBusy = busyProductId === p.id;

            return (
              <div
                key={p.id}
                className="group flex flex-col overflow-hidden rounded-[26px] border border-white/95 bg-white/92 shadow-[0_14px_34px_-16px_rgba(75,0,75,0.18)] backdrop-blur-sm transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_50px_-18px_rgba(131,2,131,0.28)]"
              >
                {/* Product Image */}
                <Link
                  href={p.landingPageSlug ? `/${locale}/lp/${p.landingPageSlug}` : `/${locale}/product/${encodeURIComponent(p.id)}`}
                  className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#FAF8F4] to-[#FFF2F8]"
                >
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image}
                      alt={pTitle}
                      className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-105"
                    />
                  ) : null}

                  <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                    {p.flashSale && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E11D48] to-[#F97316] px-2.5 py-1 text-[10px] font-black text-white shadow-md">
                        <Flame className="h-3 w-3" />
                        {isBn ? 'ফ্ল্যাশ ডিল' : 'FLASH DEAL'}
                      </span>
                    )}
                    {discPct > 0 && (
                      <span className="inline-flex w-fit rounded-full bg-[#4B004B] px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 shadow-sm">
                        -{discPct}%
                      </span>
                    )}
                  </div>
                </Link>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    {p.brand ? (
                      <span className="font-extrabold uppercase tracking-wider text-[#9A742A] truncate">{p.brand}</span>
                    ) : <span />}
                    <span className="inline-flex items-center gap-0.5 font-bold text-[#4B004B]">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {(p.ratingAvg || 4.8).toFixed(1)}
                    </span>
                  </div>

                  <Link
                    href={p.landingPageSlug ? `/${locale}/lp/${p.landingPageSlug}` : `/${locale}/product/${encodeURIComponent(p.id)}`}
                    className="mt-1.5 line-clamp-2 text-sm font-extrabold leading-snug text-[#1E1326] hover:text-[#830283]"
                  >
                    {pTitle}
                  </Link>

                  <div className="mt-3 flex flex-wrap items-baseline gap-2">
                    <span className="bg-gradient-to-r from-[#4B004B] to-[#C8237D] bg-clip-text text-xl font-black text-transparent">
                      ৳{Number(p.price || 0).toLocaleString('en-BD')}
                    </span>
                    {p.compareAt && p.compareAt > p.price && (
                      <span className="text-xs font-medium text-[#9A8CA6] line-through">
                        ৳{Number(p.compareAt).toLocaleString('en-BD')}
                      </span>
                    )}
                  </div>

                  {p.flashSale && (
                    <div className="mt-2.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-[#F59E0B]"
                          style={{ width: `${claimedPct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[10px] font-bold text-rose-600">
                        {isBn
                          ? `⚡ ফ্ল্যাশ স্টক: ${Math.max(0, p.flashSale.maxUnits - p.flashSale.sold)}টি বাকি`
                          : `⚡ ${Math.max(0, p.flashSale.maxUnits - p.flashSale.sold)} left at flash price`}
                      </p>
                    </div>
                  )}

                  {/* Dual High-Conversion CTAs */}
                  <div className="mt-auto space-y-2 pt-4">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy || p.stock <= 0}
                        onClick={() => handleAddProduct(p, true)}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4B004B] via-[#8E0B7B] to-[#D9266E] px-3 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        {isBn ? 'এখনই কিনুন' : 'Buy Now'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || p.stock <= 0}
                        onClick={() => handleAddProduct(p, false)}
                        className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border-2 border-[#4B004B]/20 bg-[#FAF8F4] text-[#4B004B] transition hover:border-[#4B004B] hover:bg-white disabled:opacity-50"
                        title={isBn ? 'ব্যাগে যোগ করুন' : 'Add to Bag'}
                        aria-label={isBn ? 'ব্যাগে যোগ করুন' : 'Add to Bag'}
                      >
                        <ShoppingBag className="h-4 w-4" />
                      </button>
                    </div>
                    {p.landingPageSlug && (
                      <Link
                        href={`/${locale}/lp/${p.landingPageSlug}`}
                        className="flex items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50/80 py-1.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100"
                      >
                        <Sparkles className="h-3 w-3" />
                        {isBn ? '১-পেজ এক্সপ্রেস অফার দেখুন' : 'Open 1-Page Express Offer'}
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Floating Sticky Checkout Bar When Bag Has Items */}
      {bagCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#EADBC4] bg-white/95 px-4 py-3 shadow-[0_-10px_30px_rgba(75,0,75,0.16)] backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#830283]">
                {isBn ? `আপনার ব্যাগে ${bagCount}টি পণ্য` : `${bagCount} ${bagCount === 1 ? 'item' : 'items'} in your bag`}
              </p>
              <p className="text-lg font-black text-[#4B004B]">৳{bagSubtotal.toLocaleString('en-BD')}</p>
            </div>
            <Link
              href={`/${locale}/checkout`}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4B004B] via-[#8E0B7B] to-[#D9266E] px-6 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
            >
              <span>{isBn ? 'চেকআউট করুন (মেম্বার / গেস্ট)' : 'Proceed to Checkout'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      <LoginDialog />
      <CartDrawer />
    </div>
  );
}
