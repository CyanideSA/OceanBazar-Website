'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { CheckCircle2, ShieldCheck, Star, Truck, Sparkles, Clock } from 'lucide-react';

interface LandingPageProps {
  locale: 'en' | 'bn';
  data: {
    landingPage: {
      id: string;
      slug: string;
      titleEn: string;
      titleBn?: string | null;
      subtitleEn?: string | null;
      subtitleBn?: string | null;
      modulesConfig?: Record<string, any>;
      metaPixelId?: string | null;
    };
    product: {
      id: string;
      titleEn: string;
      titleBn?: string | null;
      descriptionEn?: string | null;
      descriptionBn?: string | null;
      brand?: string | null;
      stock: number;
      ratingAvg: number;
      reviewCount: number;
      price: number;
      compareAt: number | null;
      assets: Array<{ id: number; url: string; assetType: string; isPrimary: boolean }>;
      variants: Array<{ id: string; nameEn: string; nameBn?: string | null; priceOverride: number | null; stock: number }>;
      trustBadges: Array<{ id: string; nameEn: string; nameBn?: string | null; color?: string | null }>;
      reviews: Array<{ id: string; rating: number; title?: string | null; body?: string | null; authorName: string; adminReply?: string | null }>;
    };
  };
}

const DHAKA_DISTRICTS = ['Dhaka', 'Gazipur', 'Narayanganj', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Barishal', 'Rangpur', 'Mymensingh', 'Cumilla', 'Bogura'];

export default function LandingPageClient({ locale, data }: LandingPageProps) {
  const isBn = locale === 'bn';
  const { landingPage: lp, product } = data;
  const mods = lp.modulesConfig || {};
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

  const images = useMemo(
    () => (product.assets || []).filter((a) => a.assetType !== 'video').map((a) => a.url),
    [product.assets],
  );
  const [activeImg, setActiveImg] = useState(images[0] || '');
  const [selectedVariantId, setSelectedVariantId] = useState<string>(product.variants[0]?.id || '');
  const [qty, setQty] = useState(1);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [thana, setThana] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderDone, setOrderDone] = useState<{ orderNumber: string; total: number } | null>(null);
  const firedCheckoutRef = useRef(false);

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId);
  const unitPrice = activeVariant?.priceOverride ?? product.price;
  const shippingFee = district === 'Dhaka' ? 70 : district === 'Gazipur' || district === 'Narayanganj' ? 100 : 130;
  const subtotal = unitPrice * qty;
  const total = subtotal + shippingFee;
  const savings = product.compareAt && product.compareAt > unitPrice ? (product.compareAt - unitPrice) * qty : 0;

  const title = (isBn && lp.titleBn) || lp.titleEn || (isBn && product.titleBn) || product.titleEn;
  const subtitle = (isBn && lp.subtitleBn) || lp.subtitleEn || '';
  const benefits: string[] = Array.isArray(mods.benefits) && mods.benefits.length > 0
    ? mods.benefits
    : isBn
      ? ['১০০% অরিজিনাল ও যাচাইকৃত পণ্য', 'সারা বাংলাদেশে দ্রুত ক্যাশ অন ডেলিভারি', 'পণ্য হাতে পেয়ে যাচাই করে পেমেন্ট করুন']
      : ['100% Authentic & Verified Quality', 'Fast Cash on Delivery across Bangladesh', 'Inspect on delivery · Easy return support'];

  // Fire Meta Pixel ViewContent on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.fbq) {
      window.fbq('track', 'ViewContent', {
        content_ids: [product.id],
        content_name: product.titleEn,
        content_type: 'product',
        value: unitPrice,
        currency: 'BDT',
      });
    }
  }, [product.id, product.titleEn, unitPrice]);

  // Automatic Incomplete Order Capture as soon as visitor types a valid 11-digit BD phone
  useEffect(() => {
    const cleanDigits = phone.replace(/\D/g, '');
    const normalized = cleanDigits.startsWith('8801') ? cleanDigits.slice(2) : cleanDigits;
    if (!/^01\d{9}$/.test(normalized) || orderDone) return;

    if (!firedCheckoutRef.current && typeof window !== 'undefined' && window.fbq) {
      firedCheckoutRef.current = true;
      window.fbq('track', 'InitiateCheckout', {
        content_ids: [product.id],
        value: total,
        currency: 'BDT',
        num_items: qty,
      });
    }

    const timer = setTimeout(() => {
      fetch(`${apiBase}/api/checkout/incomplete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalized,
          customerName: name.trim(),
          address: address.trim(),
          district,
          thana: thana.trim(),
          source: 'landing_page',
          landingPageSlug: lp.slug,
          subtotal,
          items: [{ productId: product.id, variantId: selectedVariantId || undefined, title: product.titleEn, quantity: qty, unitPrice }],
        }),
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [phone, name, address, district, thana, qty, subtotal, total, orderDone, apiBase, lp.slug, product.id, product.titleEn, selectedVariantId, unitPrice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(`${apiBase}/api/landing-pages/${encodeURIComponent(lp.slug)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          district,
          thana: thana.trim() || district,
          quantity: qty,
          variantId: selectedVariantId || undefined,
          note: note.trim() || undefined,
          shippingFee,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || (isBn ? 'অর্ডার সম্পন্ন করা যায়নি।' : 'Could not place order.'));
        return;
      }
      setOrderDone({ orderNumber: json.order.orderNumber, total: json.order.total });
      if (typeof window !== 'undefined' && window.fbq) {
        window.fbq('track', 'Purchase', {
          content_ids: [product.id],
          content_type: 'product',
          value: json.order.total,
          currency: 'BDT',
          num_items: qty,
        });
      }
    } catch {
      setError(isBn ? 'নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1E1326]">
      {lp.metaPixelId && (
        <Script
          id={`lp-pixel-${lp.slug}`}
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `if(window.fbq){fbq('init', ${JSON.stringify(lp.metaPixelId)});fbq('trackSingle', ${JSON.stringify(lp.metaPixelId)}, 'PageView');}`,
          }}
        />
      )}

      {/* Minimal High-Conversion Header */}
      <header className="sticky top-0 z-30 border-b border-[#E9DEC7] bg-[#FAF8F4]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href={`/${locale}`} className="font-serif text-xl font-bold tracking-tight text-[#4B004B]">
            Blooming Buy
          </Link>
          <a
            href="#order-form"
            className="rounded-full bg-[#4B004B] px-5 py-2 text-sm font-semibold text-[#FAF8F4] shadow-sm transition hover:bg-[#660066]"
          >
            {isBn ? 'এখনই অর্ডার করুন' : 'Order Now · COD'}
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        {/* Hero Headline */}
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D4B2] bg-[#F5EEDF] px-3.5 py-1 text-xs font-semibold text-[#4B004B]">
            <Sparkles className="h-3.5 w-3.5 text-[#9A742A]" />
            {isBn ? 'ক্যাশ অন ডেলিভারি · সারা বাংলাদেশ' : 'Cash on Delivery · Nationwide Bangladesh'}
          </span>
          <h1 className="mt-4 font-serif text-3xl font-bold leading-snug text-[#4B004B] sm:text-5xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-3 text-base leading-relaxed text-[#5B4B66] sm:text-lg">{subtitle}</p>
          )}
          {mods.showCountdown && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#4B004B]/10 px-4 py-1.5 text-xs font-semibold text-[#4B004B]">
              <Clock className="h-3.5 w-3.5" />
              {isBn ? 'সীমিত সময়ের বিশেষ অফার চলছে!' : 'Limited-time special offer active!'}
            </div>
          )}
        </div>

        {/* Product Showcase + Benefits */}
        <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:items-start">
          {mods.showGallery !== false && (
            <div className="rounded-3xl border border-[#E9DEC7] bg-white p-4 shadow-sm">
              {activeImg ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeImg}
                  alt={product.titleEn}
                  className="aspect-square w-full rounded-2xl object-cover"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center rounded-2xl bg-[#F5EEDF] text-[#4B004B]">
                  Blooming Buy
                </div>
              )}
              {images.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {images.map((img) => (
                    <button
                      key={img}
                      type="button"
                      onClick={() => setActiveImg(img)}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${
                        activeImg === img ? 'border-[#4B004B]' : 'border-transparent'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-6">
            <div className="rounded-3xl border border-[#E9DEC7] bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-extrabold text-[#4B004B]">
                  ৳{unitPrice.toLocaleString('en-BD')}
                </span>
                {product.compareAt && product.compareAt > unitPrice && (
                  <span className="text-lg text-[#8D7F97] line-through">
                    ৳{product.compareAt.toLocaleString('en-BD')}
                  </span>
                )}
                {savings > 0 && (
                  <span className="rounded-full bg-[#F5EEDF] px-3 py-1 text-xs font-bold text-[#9A742A]">
                    {isBn ? `সাশ্রয় ৳${savings.toLocaleString('en-BD')}` : `Save ৳${savings.toLocaleString('en-BD')}`}
                  </span>
                )}
              </div>

              {mods.showBenefits !== false && (
                <ul className="mt-5 space-y-3">
                  {benefits.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#35263F]">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#4B004B]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {mods.showTrustBadges !== false && product.trustBadges.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-[#F0E6D2] pt-4">
                  {product.trustBadges.map((tb) => (
                    <span
                      key={tb.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D4B2] bg-[#FAF8F4] px-3 py-1 text-xs font-semibold text-[#4B004B]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#9A742A]" />
                      {(isBn && tb.nameBn) || tb.nameEn}
                    </span>
                  ))}
                </div>
              )}

              <a
                href="#order-form"
                className="mt-6 flex w-full items-center justify-center rounded-2xl bg-[#4B004B] px-6 py-4 text-base font-bold text-[#FAF8F4] shadow-md transition hover:bg-[#660066]"
              >
                {isBn ? 'নিচে অর্ডার ফর্ম পূরণ করুন' : 'Complete Your COD Order Below'}
              </a>
            </div>

            {mods.showVideo && mods.videoUrl && (
              <div className="overflow-hidden rounded-3xl border border-[#E9DEC7] bg-white p-3 shadow-sm">
                <video src={mods.videoUrl} controls className="w-full rounded-2xl" />
              </div>
            )}
          </div>
        </div>

        {/* Verified Reviews */}
        {mods.showReviews !== false && product.reviews.length > 0 && (
          <section className="mt-12">
            <h2 className="font-serif text-2xl font-bold text-[#4B004B]">
              {isBn ? 'গ্রাহকদের মতামত' : 'Verified Customer Reviews'}
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {product.reviews.slice(0, 6).map((rev) => (
                <div key={rev.id} className="rounded-2xl border border-[#E9DEC7] bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-1 text-[#C9A86A]">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  {rev.body && <p className="mt-2 text-sm leading-relaxed text-[#35263F]">{rev.body}</p>}
                  <p className="mt-3 text-xs font-bold text-[#4B004B]">{rev.authorName}</p>
                  {rev.adminReply && (
                    <div className="mt-2 rounded-xl bg-[#FAF8F4] p-2.5 text-xs text-[#5B4B66]">
                      <strong className="text-[#4B004B]">Blooming Buy:</strong> {rev.adminReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Embedded 1-Page High-Conversion COD Order Form */}
        <section id="order-form" className="mt-12 rounded-3xl border-2 border-[#4B004B]/20 bg-white p-6 shadow-lg sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0E6D2] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#4B004B]">
                {isBn ? 'অর্ডার কনফার্ম করুন (ক্যাশ অন ডেলিভারি)' : 'Confirm Your Order (Cash on Delivery)'}
              </h2>
              <p className="mt-1 text-sm text-[#5B4B66]">
                {isBn ? 'কোনো অগ্রিম পেমেন্ট ছাড়াই পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।' : 'No advance payment required — pay cash when your parcel arrives.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5EEDF] px-3.5 py-1.5 text-xs font-bold text-[#4B004B]">
              <Truck className="h-4 w-4 text-[#9A742A]" />
              Steadfast Express
            </span>
          </div>

          {orderDone ? (
            <div className="my-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
              <h3 className="mt-3 font-serif text-2xl font-bold text-emerald-900">
                {isBn ? 'আপনার অর্ডার সফলভাবে গৃহীত হয়েছে!' : 'Your Order Has Been Received!'}
              </h3>
              <p className="mt-2 text-sm text-emerald-800">
                {isBn ? 'অর্ডার নম্বর:' : 'Order Number:'} <strong>#{orderDone.orderNumber}</strong> ·{' '}
                {isBn ? 'মোট:' : 'Total:'} <strong>৳{orderDone.total.toLocaleString('en-BD')}</strong> (COD)
              </p>
              <Link
                href={`/${locale}/track?order=${encodeURIComponent(orderDone.orderNumber)}`}
                className="mt-5 inline-flex rounded-full bg-[#4B004B] px-6 py-2.5 text-sm font-bold text-white"
              >
                {isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Your Order'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 grid gap-6 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-3">
                {product.variants.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#5B4B66]">
                      {isBn ? 'ভ্যারিয়েন্ট নির্বাচন করুন' : 'Select Option / Variant'}
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {product.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`rounded-xl border px-3.5 py-2 text-sm font-semibold ${
                            selectedVariantId === v.id
                              ? 'border-[#4B004B] bg-[#4B004B] text-white'
                              : 'border-[#E5D4B2] bg-[#FAF8F4] text-[#4B004B]'
                          }`}
                        >
                          {(isBn && v.nameBn) || v.nameEn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-semibold text-[#35263F]">
                      {isBn ? 'আপনার নাম *' : 'Full Name *'}
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isBn ? 'পূর্ণ নাম লিখুন' : 'Enter your name'}
                      className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#35263F]">
                      {isBn ? 'মোবাইল নম্বর (১১ ডিজিট) *' : 'Mobile Number (11 digits) *'}
                    </label>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-semibold text-[#35263F]">
                      {isBn ? 'জেলা *' : 'District *'}
                    </label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                    >
                      {DHAKA_DISTRICTS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#35263F]">
                      {isBn ? 'থানা / এলাকা' : 'Thana / Area'}
                    </label>
                    <input
                      value={thana}
                      onChange={(e) => setThana(e.target.value)}
                      placeholder={isBn ? 'যেমন: ধানমন্ডি, উত্তরা' : 'e.g. Dhanmondi, Uttara'}
                      className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#35263F]">
                    {isBn ? 'সম্পূর্ণ ডেলিভারি ঠিকানা *' : 'Full Delivery Address *'}
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={isBn ? 'বাসা, রোড, এলাকা লিখুন' : 'House, road, area details'}
                    className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#35263F]">
                    {isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Delivery Note (Optional)'}
                  </label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={isBn ? 'কোনো নির্দেশনা থাকলে লিখুন' : 'Any special instructions'}
                    className="mt-1.5 w-full rounded-xl border border-[#DFD2B8] bg-[#FAF8F4] px-3.5 py-2.5 text-sm outline-none focus:border-[#4B004B]"
                  />
                </div>
              </div>

              {/* Order Summary Box */}
              <div className="rounded-2xl border border-[#E9DEC7] bg-[#FAF8F4] p-5 lg:col-span-2">
                <h3 className="font-bold text-[#4B004B]">{isBn ? 'অর্ডার সারাংশ' : 'Order Summary'}</h3>
                <div className="mt-4 flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-[#35263F]">{isBn ? 'পরিমাণ' : 'Quantity'}</span>
                  <div className="inline-flex items-center rounded-xl border border-[#DFD2B8] bg-white">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-1 font-bold text-[#4B004B]">−</button>
                    <span className="px-3 py-1 font-bold">{qty}</span>
                    <button type="button" onClick={() => setQty((q) => Math.min(20, q + 1))} className="px-3 py-1 font-bold text-[#4B004B]">+</button>
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-[#E9DEC7] pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#5B4B66]">{isBn ? 'সাবটোটাল' : 'Subtotal'}</span>
                    <span className="font-semibold">৳{subtotal.toLocaleString('en-BD')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5B4B66]">{isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                    <span className="font-semibold">৳{shippingFee.toLocaleString('en-BD')}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#E9DEC7] pt-2 text-base font-extrabold text-[#4B004B]">
                    <span>{isBn ? 'সর্বমোট (COD)' : 'Total Payable (COD)'}</span>
                    <span>৳{total.toLocaleString('en-BD')}</span>
                  </div>
                </div>

                {error && (
                  <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-5 w-full rounded-2xl bg-[#4B004B] px-5 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-[#660066] disabled:opacity-60"
                >
                  {submitting
                    ? isBn ? 'অর্ডার প্রসেস হচ্ছে…' : 'Placing Order…'
                    : isBn ? `অর্ডার কনফার্ম করুন · ৳${total.toLocaleString('en-BD')}` : `Confirm COD Order · ৳${total.toLocaleString('en-BD')}`}
                </button>
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
