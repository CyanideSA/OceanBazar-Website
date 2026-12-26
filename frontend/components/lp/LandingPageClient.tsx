'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ShieldCheck,
  Star,
  Truck,
  Sparkles,
  Clock,
  Flame,
  Globe,
  Gift,
  ShoppingBag,
  Tag,
  UserCheck,
  MapPin,
  HelpCircle,
  ChevronDown,
  Zap,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { api, cartApi, deliveryApi, profileApi, storefrontApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import { rememberGuestOrderAccess } from '@/lib/guestOrder';
import LoginDialog from '@/components/auth/LoginDialog';
import CartDrawer from '@/components/cart/CartDrawer';
import ButterflyBackdrop from '@/components/shared/ButterflyBackdrop';
import ProductBannerCarousel from '@/components/product/ProductBannerCarousel';
import { getMediaUrl } from '@/lib/mediaUrl';
import type { SavedAddress } from '@/types';

interface FlashSaleInfo {
  id: string;
  name: string;
  bannerText?: string | null;
  bannerColor?: string | null;
  startsAt: string;
  endsAt: string;
  isLive: boolean;
  flashPrice: number | null;
  originalPrice: number | null;
  maxUnits: number;
  sold: number;
  available: number;
  discountPct: number;
}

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
      themeConfig?: Record<string, any>;
      modulesConfig?: Record<string, any>;
      metaPixelId?: string | null;
      flashSaleId?: string | null;
      views?: number;
      ordersCount?: number;
    };
    showProductReviews?: boolean;
    flashSale?: FlashSaleInfo | null;
    product: {
      id: string;
      orderCount?: number;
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
      banners?: Array<{ id: string; imageUrl: string; title?: string | null; linkUrl?: string | null }>;
      assets: Array<{ id: number; url: string; assetType: string; isPrimary: boolean }>;
      variants: Array<{ id: string; nameEn: string; nameBn?: string | null; priceOverride: number | null; stock: number }>;
      trustBadges: Array<{ id: string; nameEn: string; nameBn?: string | null; color?: string | null }>;
      reviews: Array<{ id: string; rating: number; title?: string | null; body?: string | null; authorName: string; adminReply?: string | null }>;
      qa?: Array<{ id: string; question: string; answer: string | null; askerName: string }>;
    };
  };
}

const BD_DISTRICTS = [
  'Dhaka', 'Gazipur', 'Narayanganj', 'Chattogram', 'Sylhet', 'Rajshahi',
  'Khulna', 'Barishal', 'Rangpur', 'Mymensingh', 'Cumilla', 'Bogura',
  'Cox\'s Bazar', 'Jessore', 'Tangail', 'Narsingdi', 'Brahmanbaria', 'Feni',
];

const PALETTES: Record<string, {
  pageBg: string;
  orb1: string;
  orb2: string;
  orb3: string;
  ctaGradient: string;
  badgeBg: string;
  accentText: string;
}> = {
  royal_berry: {
    pageBg: 'linear-gradient(160deg, #FFFDF9 0%, #FFF1F7 38%, #FDF5E6 72%, #FAF0FF 100%)',
    orb1: 'radial-gradient(circle, rgba(236,72,153,0.18) 0%, rgba(236,72,153,0) 70%)',
    orb2: 'radial-gradient(circle, rgba(245,158,11,0.18) 0%, rgba(245,158,11,0) 70%)',
    orb3: 'radial-gradient(circle, rgba(131,2,131,0.14) 0%, rgba(131,2,131,0) 70%)',
    ctaGradient: 'linear-gradient(135deg, #4B004B 0%, #8E0B7B 55%, #D9266E 100%)',
    badgeBg: 'linear-gradient(135deg, #FFF0F6 0%, #FEF3C7 100%)',
    accentText: '#830283',
  },
  champagne_rose: {
    pageBg: 'linear-gradient(160deg, #FFFCF7 0%, #FFEFF3 42%, #FFF5DC 82%, #FDF2F8 100%)',
    orb1: 'radial-gradient(circle, rgba(244,114,182,0.20) 0%, rgba(244,114,182,0) 70%)',
    orb2: 'radial-gradient(circle, rgba(217,119,6,0.16) 0%, rgba(217,119,6,0) 70%)',
    orb3: 'radial-gradient(circle, rgba(168,85,247,0.14) 0%, rgba(168,85,247,0) 70%)',
    ctaGradient: 'linear-gradient(135deg, #6B0F4A 0%, #B81D7A 55%, #E11D48 100%)',
    badgeBg: 'linear-gradient(135deg, #FCE7F3 0%, #FEF3C7 100%)',
    accentText: '#9D174D',
  },
  sunset_coral: {
    pageBg: 'linear-gradient(160deg, #FFFDF7 0%, #FFF0E5 40%, #FFEBF2 75%, #FEF9C3 100%)',
    orb1: 'radial-gradient(circle, rgba(249,115,22,0.20) 0%, rgba(249,115,22,0) 70%)',
    orb2: 'radial-gradient(circle, rgba(236,72,153,0.18) 0%, rgba(236,72,153,0) 70%)',
    orb3: 'radial-gradient(circle, rgba(234,179,8,0.18) 0%, rgba(234,179,8,0) 70%)',
    ctaGradient: 'linear-gradient(135deg, #9A1B4F 0%, #E11D48 52%, #F97316 100%)',
    badgeBg: 'linear-gradient(135deg, #FFEDD5 0%, #FCE7F3 100%)',
    accentText: '#C2410C',
  },
  emerald_luxe: {
    pageBg: 'linear-gradient(160deg, #FAFDF9 0%, #ECFDF5 38%, #FEF9E7 74%, #F5F0FF 100%)',
    orb1: 'radial-gradient(circle, rgba(16,185,129,0.18) 0%, rgba(16,185,129,0) 70%)',
    orb2: 'radial-gradient(circle, rgba(245,158,11,0.17) 0%, rgba(245,158,11,0) 70%)',
    orb3: 'radial-gradient(circle, rgba(131,2,131,0.12) 0%, rgba(131,2,131,0) 70%)',
    ctaGradient: 'linear-gradient(135deg, #065F46 0%, #059669 55%, #4B004B 100%)',
    badgeBg: 'linear-gradient(135deg, #D1FAE5 0%, #FEF3C7 100%)',
    accentText: '#047857',
  },
};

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
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return { expired: false, d: pad(d), h: pad(h), m: pad(m), s: pad(s) };
}

export default function LandingPageClient({ locale, data }: LandingPageProps) {
  const isBn = locale === 'bn';
  const router = useRouter();
  const { landingPage: lp, product, flashSale } = data;
  const showReviews = Boolean(data.showProductReviews);
  const mods = lp.modulesConfig || {};
  const paletteKey = String(lp.themeConfig?.palette || 'royal_berry');
  const pal = PALETTES[paletteKey] || PALETTES.royal_berry;
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

  const { user, isAuthenticated } = useAuthStore();
  const { cart, setCart, setOpen: setCartOpen, addLocalItem } = useCartStore();
  const setLoginDialogOpen = useUIStore((s) => s.setLoginDialogOpen);

  const galleryMedia = useMemo(
    () =>
      (product.assets || [])
        .filter((a) => String(a.assetType || '').toLowerCase() !== 'banner' && Boolean(a.url))
        .map((a) => ({
          id: a.id,
          url: getMediaUrl(a.url),
          isVideo: String(a.assetType || '').toLowerCase() === 'video',
        })),
    [product.assets],
  );
  const productBanners = useMemo(() => {
    const explicit = Array.isArray(product.banners) ? product.banners : [];
    if (explicit.length > 0) return explicit;
    return (product.assets || [])
      .filter((a) => String(a.assetType || '').toLowerCase() === 'banner' && Boolean(a.url))
      .map((a) => ({ id: `asset-${a.id}`, imageUrl: a.url, title: null, linkUrl: null }));
  }, [product.banners, product.assets]);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const activeMedia = galleryMedia[activeMediaIdx] || galleryMedia[0] || null;
  const activeImg = galleryMedia.find((m) => !m.isVideo)?.url || activeMedia?.url || '';
  const [selectedVariantId, setSelectedVariantId] = useState<string>(product.variants[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);

  // Dual checkout state (Logged-In Member OR Express Guest)
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [thana, setThana] = useState('');
  const [note, setNote] = useState('');

  // Coupon & live courier fee
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; freeShipping: boolean } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [liveShippingFee, setLiveShippingFee] = useState<number | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [addingToBag, setAddingToBag] = useState(false);
  const [error, setError] = useState('');
  const [orderDone, setOrderDone] = useState<{
    orderId: string;
    orderNumber: string;
    total: number;
    isAuthenticatedOrder?: boolean;
    guestAccessToken?: string;
  } | null>(null);
  const firedCheckoutRef = useRef(false);

  const countdown = useCountdown(flashSale?.isLive ? flashSale.endsAt : null);

  // Auto-fill profile & saved addresses when logged in
  useEffect(() => {
    if (!isAuthenticated || !user) {
      setSavedAddresses([]);
      setSelectedAddressId(null);
      return;
    }
    if (!name && user.name) setName(user.name);
    if (!email && user.email) setEmail(user.email);
    if (!phone && user.phone) setPhone(user.phone);
    profileApi
      .addresses()
      .then((r) => {
        const list = (r.data?.addresses || []) as SavedAddress[];
        setSavedAddresses(list);
        if (list.length > 0 && !selectedAddressId) {
          const def = list.find((a) => a.isDefault) || list[0];
          setSelectedAddressId(def.id);
          setAddress([def.line1, def.line2].filter(Boolean).join(', '));
          if (def.district) setDistrict(def.district);
          if (def.city) setThana(def.city);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?.id]);

  // Live courier shipping fee quote by district
  useEffect(() => {
    let cancelled = false;
    deliveryApi
      .pathaoQuoteGeo({ city: thana || district, district, itemCount: qty })
      .then((r) => {
        if (cancelled) return;
        const p = Number(r.data?.quote?.price);
        if (Number.isFinite(p) && p > 0) setLiveShippingFee(Math.round(p));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [district, thana, qty]);

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId);
  const unitPrice = activeVariant?.priceOverride ?? product.price;
  const fallbackShipping = district === 'Dhaka' ? 70 : district === 'Gazipur' || district === 'Narayanganj' ? 100 : 130;
  const rawShippingFee = liveShippingFee ?? fallbackShipping;
  const shippingFee = appliedCoupon?.freeShipping ? 0 : rawShippingFee;
  const subtotal = unitPrice * qty;
  const couponDisc = appliedCoupon ? Math.min(subtotal, appliedCoupon.discount) : 0;
  const total = Math.max(0, subtotal - couponDisc + shippingFee);
  const savings = product.compareAt && product.compareAt > unitPrice ? (product.compareAt - unitPrice) * qty : 0;
  const discountPct = product.compareAt && product.compareAt > unitPrice
    ? Math.round(((product.compareAt - unitPrice) / product.compareAt) * 100)
    : flashSale?.discountPct || 0;
  const estimatedPoints = Math.floor(total);

  const GENERIC_CTA_RE = /^(buy\s*now|order\s*now|shop\s*now|kinun\s*ekhoni|অর্ডার\s*করুন|কিনুন)$/i;
  // Always lead with the authentic English Product Title as the luxury display headline
  const heroProductTitle = product.titleEn || lp.titleEn;
  const rawLpHeadline = ((isBn && lp.titleBn) || lp.titleEn || '').trim();
  const customCampaignKicker =
    rawLpHeadline &&
    !GENERIC_CTA_RE.test(rawLpHeadline) &&
    rawLpHeadline.toLowerCase() !== (product.titleEn || '').trim().toLowerCase() &&
    rawLpHeadline.toLowerCase() !== (product.titleBn || '').trim().toLowerCase()
      ? rawLpHeadline
      : '';
  const bnProductSubtitle =
    isBn && product.titleBn && product.titleBn.trim().toLowerCase() !== heroProductTitle.trim().toLowerCase()
      ? product.titleBn.trim()
      : '';
  const subtitle = (isBn && lp.subtitleBn) || lp.subtitleEn || '';
  const descriptionHtml = useMemo(() => {
    const raw = ((isBn && product.descriptionBn) || product.descriptionEn || '').trim();
    if (!raw) return '';
    // Strip only dangerous scripts/iframes/inline event handlers while preserving rich HTML (img, video, formatting, tables, lists)
    const sanitized = raw
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '')
      .replace(
        /(<(?:img|video|source)\b[^>]*?\bsrc\s*=\s*)(["'])(\/(?:uploads|api\/uploads)\/[^"']+)\2/gi,
        (_m, prefix, quote, relPath) => `${prefix}${quote}${getMediaUrl(relPath)}${quote}`,
      );
    // If the description is plain text (no block/media HTML tags), preserve line breaks
    if (!/<(p|div|br|img|video|ul|ol|li|h[1-6]|table|blockquote)\b/i.test(sanitized)) {
      return sanitized.replace(/\n/g, '<br />');
    }
    return sanitized;
  }, [isBn, product.descriptionBn, product.descriptionEn]);
  const benefits: string[] = Array.isArray(mods.benefits) && mods.benefits.length > 0
    ? mods.benefits
    : isBn
      ? ['১০০% অরিজিনাল ও যাচাইকৃত প্রিমিয়াম পণ্য', 'সারা বাংলাদেশে দ্রুত ক্যাশ অন ডেলিভারি (COD)', 'পণ্য হাতে পেয়ে যাচাই করে পেমেন্ট করার সুবিধা']
      : ['100% Authentic & Quality-Verified Product', 'Fast Cash on Delivery (COD) nationwide across Bangladesh', 'Inspect on delivery · Hassle-free return support'];

  // Language switcher preserving query params (UTMs!)
  const switchLocaleHref = () => {
    const nextLocale = isBn ? 'en' : 'bn';
    if (typeof window !== 'undefined' && window.location.search) {
      return `/${nextLocale}/lp/${lp.slug}${window.location.search}`;
    }
    return `/${nextLocale}/lp/${lp.slug}`;
  };

  // Fire Meta Pixel ViewContent on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).fbq) {
      (window as any).fbq('track', 'ViewContent', {
        content_ids: [product.id],
        content_name: product.titleEn,
        content_type: 'product',
        value: unitPrice,
        currency: 'BDT',
      });
    }
  }, [product.id, product.titleEn, unitPrice]);

  // Automatic Incomplete Order Capture on valid 11-digit BD phone
  useEffect(() => {
    const cleanDigits = phone.replace(/\D/g, '');
    const normalized = cleanDigits.startsWith('8801') ? cleanDigits.slice(2) : cleanDigits;
    if (!/^01\d{9}$/.test(normalized) || orderDone) return;

    if (!firedCheckoutRef.current && typeof window !== 'undefined' && (window as any).fbq) {
      firedCheckoutRef.current = true;
      (window as any).fbq('track', 'InitiateCheckout', {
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
          email: email.trim(),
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
  }, [phone, name, email, address, district, thana, qty, subtotal, total, orderDone, apiBase, lp.slug, product.id, product.titleEn, selectedVariantId, unitPrice]);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code || applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError('');
    try {
      const r = await storefrontApi.validateCoupon(code, subtotal, {
        email: email.trim() || user?.email || undefined,
        phone: phone.trim() || user?.phone || undefined,
      });
      const d = r.data;
      setAppliedCoupon({
        code: d.coupon?.code || code,
        discount: Number(d.discountAmount || 0),
        freeShipping: Boolean(d.freeShipping),
      });
      setCouponInput('');
    } catch (err: any) {
      setCouponError(err?.response?.data?.error || (isBn ? 'কুপনটি প্রযোজ্য নয়।' : 'Coupon not applicable.'));
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleAddToBag = async () => {
    setAddingToBag(true);
    try {
      if (isAuthenticated) {
        const nextCart = await cartApi.add(product.id, qty, selectedVariantId || undefined);
        setCart(nextCart);
      } else {
        addLocalItem({
          productId: product.id,
          variantId: selectedVariantId || null,
          variantLabel: activeVariant ? (isBn && activeVariant.nameBn ? activeVariant.nameBn : activeVariant.nameEn) : null,
          title: (isBn && product.titleBn) || product.titleEn,
          unitPrice,
          quantity: qty,
          image: activeImg || null,
          stock: activeVariant?.stock ?? product.stock,
        });
      }
      setCartOpen(true);
    } catch {
      /* ignore */
    } finally {
      setAddingToBag(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      // Use axios `api` so logged-in shoppers automatically send Authorization: Bearer JWT!
      const res = await api.post(`/landing-pages/${encodeURIComponent(lp.slug)}/order`, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address: address.trim(),
        district,
        thana: thana.trim() || district,
        quantity: qty,
        variantId: selectedVariantId || undefined,
        note: note.trim() || undefined,
        shippingFee: rawShippingFee,
        couponCode: appliedCoupon?.code || undefined,
        shippingAddressId: isAuthenticated && selectedAddressId ? selectedAddressId : undefined,
      });
      const json = res.data;
      if (json?.order?.id && json?.guestAccessToken) {
        rememberGuestOrderAccess(json.order.id, json.guestAccessToken);
      }
      setOrderDone({
        orderId: json.order.id,
        orderNumber: json.order.orderNumber,
        total: json.order.total,
        isAuthenticatedOrder: Boolean(json.isAuthenticatedOrder),
        guestAccessToken: json.guestAccessToken,
      });
      if (typeof window !== 'undefined' && (window as any).fbq) {
        (window as any).fbq(
          'track',
          'Purchase',
          {
            content_ids: [product.id],
            content_type: 'product',
            value: json.order.total,
            currency: 'BDT',
            num_items: qty,
          },
          { eventID: json.order.id },
        );
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          (isBn ? 'অর্ডার সম্পন্ন করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।' : 'Could not place order. Please check your details.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const flashClaimedPct = flashSale
    ? Math.min(100, Math.max(12, Math.round((flashSale.sold / Math.max(1, flashSale.maxUnits)) * 100)))
    : 0;

  return (
    <div
      className="relative min-h-screen overflow-x-hidden text-[#1E1326] pb-24 sm:pb-12"
      style={{ background: pal.pageBg }}
    >
      {/* Inline CTA Shimmer & Luxury Display Styling */}
      <style>{`
        @keyframes bbShimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        .bb-shimmer-cta {
          background-size: 220% auto;
          transition: transform 0.2s ease, box-shadow 0.25s ease, filter 0.2s ease;
        }
        .bb-shimmer-cta:hover { transform: translateY(-2px); filter: brightness(1.06); }
        .bb-lp-desc img { max-width: 100%; height: auto; border-radius: 16px; margin: 14px auto; display: block; box-shadow: 0 10px 28px -14px rgba(75, 0, 75, 0.25); }
        .bb-lp-desc video { max-width: 100%; height: auto; border-radius: 16px; margin: 14px auto; display: block; }
        .bb-lp-desc ul { list-style: disc; padding-left: 1.5rem; margin: 0.6rem 0; }
        .bb-lp-desc ol { list-style: decimal; padding-left: 1.5rem; margin: 0.6rem 0; }
        .bb-lp-desc p { margin: 0.5rem 0; }
        .bb-lp-desc table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
        .bb-lp-desc th, .bb-lp-desc td { border: 1px solid #eadbc4; padding: 8px 12px; }
      `}</style>

      {/* Iconic Blooming Buy Scattered Butterfly Luxury Image Background + Ambient Glow Orbs */}
      <ButterflyBackdrop orb1={pal.orb1} orb2={pal.orb2} orb3={pal.orb3} />

      {lp.metaPixelId && (
        <Script
          id={`lp-pixel-${lp.slug}`}
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){var pid=${JSON.stringify(lp.metaPixelId)};window.__bbMetaPixelIds=window.__bbMetaPixelIds||{};if(window.fbq&&!window.__bbMetaPixelIds[pid]){window.__bbMetaPixelIds[pid]=true;fbq('init',pid);fbq('trackSingle',pid,'PageView');}})();`,
          }}
        />
      )}

      {/* Live Flash Sale Top Ribbon */}
      {flashSale && flashSale.isLive && countdown && !countdown.expired && (
        <div
          className="relative z-40 px-4 py-2.5 text-white shadow-md"
          style={{ background: 'linear-gradient(90deg, #4B004B 0%, #B81D7A 45%, #E11D48 80%, #F59E0B 100%)' }}
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-bold sm:text-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 backdrop-blur-sm animate-pulse">
              <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              {isBn ? 'ফ্ল্যাশ সেল লাইভ!' : 'FLASH SALE LIVE!'}
            </span>
            <span>{flashSale.bannerText || flashSale.name}</span>
            <div className="flex items-center gap-1.5 font-mono">
              <span className="text-[11px] font-sans font-semibold opacity-90">{isBn ? 'শেষ হতে বাকি:' : 'Ends in:'}</span>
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

      {/* Glassmorphic High-Conversion Header with Language Switcher + Account + Bag */}
      <header className="sticky top-0 z-30 border-b border-[#EADBC8]/80 bg-white/85 backdrop-blur-xl shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link href={`/${locale}`} className="flex items-center gap-2 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/blooming-buy-logo-480.png"
              alt="Blooming Buy"
              className="h-9 w-auto object-contain sm:h-11"
            />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Instant Language Switcher */}
            <Link
              href={switchLocaleHref()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#4B004B] transition hover:border-[#4B004B] hover:bg-white"
              title={isBn ? 'Switch to English' : 'বাংলায় দেখুন'}
            >
              <Globe className="h-3.5 w-3.5 text-[#9A742A]" />
              <span>{isBn ? 'English' : 'বাংলা'}</span>
            </Link>

            {/* Login / Member Pill */}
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
                className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#4B004B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#4B004B] transition hover:bg-[#FAF8F4]"
              >
                <Gift className="h-3.5 w-3.5 text-[#C9A86A]" />
                {isBn ? 'সাইন ইন' : 'Sign In'}
              </button>
            )}

            {/* Bag Button */}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5D3B3] bg-white text-[#4B004B] transition hover:border-[#4B004B]"
              aria-label="Open bag"
            >
              <ShoppingBag className="h-4 w-4" />
              {(cart?.itemCount ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D9266E] px-1 text-[10px] font-extrabold text-white">
                  {cart?.itemCount}
                </span>
              )}
            </button>

            <a
              href="#order-form"
              className="bb-shimmer-cta inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-white shadow-md sm:px-5 sm:text-sm"
              style={{ backgroundImage: pal.ctaGradient }}
            >
              <span>{isBn ? 'এখনই অর্ডার করুন' : 'Order Now'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-12">
        {/* High-Conversion High-Premium Editorial Hero Title Showcase */}
        <div className="mx-auto max-w-4xl text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className="inline-flex items-center gap-2 rounded-full border border-[#E2C285] px-4 py-1.5 text-xs font-extrabold tracking-wide text-[#4B004B] shadow-sm backdrop-blur-sm"
              style={{ background: pal.badgeBg }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/blooming-butterfly.png" alt="" className="h-4 w-4 object-contain" />
              <span>{product.brand ? `${product.brand} · Blooming Buy Exclusive` : 'Blooming Buy Signature Edition'}</span>
            </span>
            {customCampaignKicker && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B4E2] bg-white/85 px-3.5 py-1.5 text-xs font-extrabold text-[#830283] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#C9A86A]" />
                {customCampaignKicker}
              </span>
            )}
            {discountPct > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#E11D48] via-[#D9266E] to-[#F59E0B] px-3.5 py-1.5 text-xs font-black tracking-wide text-white shadow-md">
                <Flame className="h-3.5 w-3.5" />
                {isBn ? `${discountPct}% বিশেষ ছাড়!` : `SAVE ${discountPct}% TODAY`}
              </span>
            )}
          </div>

          {/* Luxury Glassmorphic Title Frame */}
          <div className="relative mx-auto mt-5 rounded-[30px] border border-white/90 bg-white/70 px-5 py-6 shadow-[0_20px_55px_-22px_rgba(75,0,75,0.22)] backdrop-blur-md sm:px-10 sm:py-8">
            <div className="mx-auto mb-3 flex items-center justify-center gap-3">
              <span className="h-px w-10 bg-gradient-to-r from-transparent via-[#C9A86A] to-[#C9A86A] sm:w-16" />
              <span
                className={
                  isBn
                    ? 'text-xs font-bold tracking-normal text-[#9A742A]'
                    : 'text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#9A742A]'
                }
              >
                {isBn ? 'ক্যাশ অন ডেলিভারি · সারা বাংলাদেশ' : 'Authentic Luxury · Cash on Delivery'}
              </span>
              <span className="h-px w-10 bg-gradient-to-l from-transparent via-[#C9A86A] to-[#C9A86A] sm:w-16" />
            </div>

            <h1 className="bg-gradient-to-r from-[#3A003A] via-[#7A096C] via-60% to-[#C8237D] bg-clip-text font-serif text-3xl font-black tracking-tight text-transparent drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)] sm:text-5xl sm:leading-[1.12]">
              {heroProductTitle}
            </h1>

            {bnProductSubtitle && (
              <p className="mt-2 font-sans text-base font-bold leading-relaxed text-[#6E216E] sm:text-xl">
                {bnProductSubtitle}
              </p>
            )}

            {subtitle && (
              <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-[#4C3A57] sm:text-base">{subtitle}</p>
            )}

            {/* Golden Ornamental Butterfly Flourish + Live Trust Strip */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#EFE1C6] pt-4 text-xs font-semibold text-[#5A4766]">
              {showReviews && (product.reviewCount > 0 || product.reviews.length > 0) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50/90 px-3 py-1 border border-amber-200/80">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <strong className="text-[#1E1326]">{product.ratingAvg.toFixed(1)}</strong>
                  <span>({Math.max(product.reviewCount, product.reviews.length)} {isBn ? 'রিভিউ' : 'reviews'})</span>
                </span>
              )}
              {Number(product.orderCount ?? lp.ordersCount ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50/95 px-3 py-1 font-bold text-[#7C4A03] border border-amber-200/90">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#B45309]" />
                  {Number(product.orderCount ?? lp.ordersCount ?? 0).toLocaleString()}+ {isBn ? 'অর্ডার সম্পন্ন' : 'Orders'}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/90 px-3 py-1 text-emerald-800 border border-emerald-200/80">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isBn ? '১০০% আসল পণ্যের গ্যারান্টি' : '100% Authentic Guarantee'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50/90 px-3 py-1 text-[#4B004B] border border-purple-200/80">
                <Truck className="h-3.5 w-3.5" />
                {isBn ? 'হাতে পেয়ে টাকা দিন' : 'Inspect & Pay on Delivery'}
              </span>
              {product.stock > 0 && product.stock <= 25 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 font-bold text-rose-700 border border-rose-200/80">
                  <Clock className="h-3.5 w-3.5" />
                  {isBn ? `মাত্র ${product.stock}টি স্টকে আছে!` : `Only ${product.stock} left in stock!`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Product Showcase + High-Conversion Offer Card */}
        <div className="mt-8 grid gap-7 lg:grid-cols-12 lg:items-start">
          {/* Left: Gallery */}
          {mods.showGallery !== false && (
            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-[28px] border border-white/90 bg-white/90 p-3.5 shadow-[0_24px_60px_-20px_rgba(75,0,75,0.18)] backdrop-blur-md sm:p-5">
                {discountPct > 0 && (
                  <div className="absolute left-6 top-6 z-10 rounded-2xl bg-gradient-to-br from-[#E11D48] to-[#F97316] px-3.5 py-1.5 text-xs font-black text-white shadow-lg">
                    -{discountPct}%
                  </div>
                )}
                <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#FAF8F4] to-[#FFF2F8]">
                  {activeMedia ? (
                    activeMedia.isVideo ? (
                      <video
                        key={activeMedia.url}
                        src={activeMedia.url}
                        controls
                        playsInline
                        className="h-full w-full object-contain bg-black/90"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeMedia.url}
                        alt={product.titleEn}
                        className="h-full w-full object-contain transition duration-500 hover:scale-105"
                      />
                    )
                  ) : (
                    <span className="font-serif text-xl font-bold text-[#4B004B]">Blooming Buy</span>
                  )}
                </div>

                {galleryMedia.length > 1 && (
                  <div className="mt-3.5 flex gap-2.5 overflow-x-auto pb-1">
                    {galleryMedia.map((item, idx) => (
                      <button
                        key={`${item.id}-${idx}`}
                        type="button"
                        onClick={() => setActiveMediaIdx(idx)}
                        className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-[#FAF8F4] transition sm:h-20 sm:w-20 ${
                          activeMediaIdx === idx
                            ? 'border-[#830283] ring-2 ring-[#830283]/25 scale-[1.03]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                      >
                        {item.isVideo ? (
                          <div className="flex h-full w-full items-center justify-center bg-[#4B004B] text-[10px] font-extrabold text-white">
                            ▶ VIDEO
                          </div>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.url} alt="" className="h-full w-full object-cover" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {mods.showVideo && mods.videoUrl && (
                <div className="mt-5 overflow-hidden rounded-3xl border border-white/90 bg-white/90 p-3 shadow-md">
                  <video src={mods.videoUrl} controls className="w-full rounded-2xl" />
                </div>
              )}
            </div>
          )}

          {/* Right: Pricing, Flash Urgency, Variants, Benefits & CTA */}
          <div className="space-y-5 lg:col-span-6">
            <div className="rounded-[28px] border border-white/90 bg-white/92 p-6 shadow-[0_24px_60px_-20px_rgba(75,0,75,0.16)] backdrop-blur-md sm:p-7">
              {product.brand && (
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#9A742A]">
                  {product.brand}
                </span>
              )}

              {/* Price Row */}
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="bg-gradient-to-r from-[#4B004B] to-[#C8237D] bg-clip-text text-4xl font-black text-transparent">
                  ৳{unitPrice.toLocaleString('en-BD')}
                </span>
                {product.compareAt && product.compareAt > unitPrice && (
                  <span className="text-xl font-medium text-[#9A8CA6] line-through">
                    ৳{product.compareAt.toLocaleString('en-BD')}
                  </span>
                )}
                {savings > 0 && (
                  <span className="rounded-full bg-gradient-to-r from-amber-100 to-rose-100 px-3.5 py-1 text-xs font-extrabold text-[#9D174D] border border-rose-200">
                    {isBn ? `সাশ্রয় ৳${savings.toLocaleString('en-BD')}` : `You Save ৳${savings.toLocaleString('en-BD')}`}
                  </span>
                )}
              </div>

              {/* Flash Sale Stock Urgency Meter */}
              {flashSale && flashSale.isLive && (
                <div className="mt-4 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-amber-50 to-pink-50 p-3.5">
                  <div className="flex items-center justify-between text-xs font-extrabold text-rose-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="h-4 w-4 fill-amber-500 text-amber-500" />
                      {flashSale.name}
                    </span>
                    <span>
                      {isBn
                        ? `বাকি মাত্র ${flashSale.available}টি`
                        : `${flashSale.available} of ${flashSale.maxUnits} left`}
                    </span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-rose-200/70">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E11D48] via-[#F97316] to-[#F59E0B] transition-all duration-700"
                      style={{ width: `${flashClaimedPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Variants */}
              {product.variants.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#6A5778]">
                    {isBn ? 'ভ্যারিয়েন্ট নির্বাচন করুন' : 'Choose Option'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.variants.map((v) => {
                      const active = selectedVariantId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`min-h-[42px] rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition ${
                            active
                              ? 'border-[#830283] bg-[#FAF0FF] text-[#4B004B] shadow-sm'
                              : 'border-[#EAE0D0] bg-white text-[#4A3B54] hover:border-[#C9A86A]'
                          }`}
                        >
                          {(isBn && v.nameBn) || v.nameEn}
                          {v.priceOverride ? ` · ৳${v.priceOverride.toLocaleString('en-BD')}` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Benefits */}
              {mods.showBenefits !== false && (
                <ul className="mt-5 space-y-2.5">
                  {benefits.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#2D1F36]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Trust Badges */}
              {mods.showTrustBadges !== false && product.trustBadges.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-[#F0E6D2] pt-4">
                  {product.trustBadges.map((tb) => (
                    <span
                      key={tb.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D4B2] bg-[#FAF8F4] px-3 py-1 text-xs font-bold text-[#4B004B]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#9A742A]" />
                      {(isBn && tb.nameBn) || tb.nameEn}
                    </span>
                  ))}
                </div>
              )}

              {/* Bloom Points Incentive Banner */}
              <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-[#E8D5B0] bg-gradient-to-r from-[#FFFBEB] via-[#FFF1F7] to-[#FAF5FF] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#D9266E] text-white shadow-sm">
                    <Gift className="h-4 w-4" />
                  </span>
                  <div className="text-xs">
                    <p className="font-extrabold text-[#4B004B]">
                      {isBn
                        ? `ডেলিভারি সম্পন্ন হলে +${estimatedPoints} ব্লুম পয়েন্ট!`
                        : `Earn +${estimatedPoints} Bloom Points on delivery!`}
                    </p>
                    <p className="text-[11px] text-[#6A5778]">
                      {isAuthenticated
                        ? isBn ? 'আপনার অ্যাকাউন্টে অটো যোগ হবে' : 'Auto-credited to your member account'
                        : isBn ? 'সাইন ইন করে অর্ডার করলে পয়েন্ট পাবেন' : 'Sign in below to collect member rewards'}
                    </p>
                  </div>
                </div>
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => setLoginDialogOpen(true)}
                    className="shrink-0 rounded-full bg-[#4B004B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#6B006B]"
                  >
                    {isBn ? 'সাইন ইন' : 'Sign In'}
                  </button>
                )}
              </div>

              {/* Dual Action Buttons */}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#order-form"
                  className="bb-shimmer-cta flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold text-white shadow-lg"
                  style={{ backgroundImage: pal.ctaGradient }}
                >
                  <Truck className="h-5 w-5" />
                  {isBn ? 'এখনই ক্যাশ অন ডেলিভারি অর্ডার করুন' : 'Order Now · Cash on Delivery'}
                </a>
                <button
                  type="button"
                  disabled={addingToBag}
                  onClick={handleAddToBag}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-[#4B004B]/25 bg-white px-5 py-3 text-sm font-bold text-[#4B004B] transition hover:border-[#4B004B] hover:bg-[#FAF8F4] disabled:opacity-60"
                >
                  {addingToBag ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
                  {isBn ? 'ব্যাগে যোগ করুন' : 'Add to Bag'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Product Banners Showcase (from Product Banners & Banner Assets) */}
        {productBanners.length > 0 && (
          <section className="mt-10 overflow-hidden rounded-[28px] border border-white/90 bg-white/85 p-3 shadow-[0_18px_45px_-20px_rgba(75,0,75,0.16)] backdrop-blur-md sm:p-4">
            <ProductBannerCarousel
              banners={productBanners.map((b, i) => ({
                id: Number(b.id) || i + 1,
                imageUrl: b.imageUrl,
                title: b.title || product.titleEn,
                linkUrl: b.linkUrl || null,
                sortOrder: i,
              })) as any}
            />
          </section>
        )}

        {/* Product Story & Rich Media Description (Preserves Attached Images, GIFs & Videos) */}
        {descriptionHtml && (
          <section className="mt-10 rounded-[28px] border border-white/90 bg-white/90 p-6 shadow-[0_18px_45px_-20px_rgba(75,0,75,0.16)] backdrop-blur-md sm:p-8">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/blooming-butterfly.png" alt="" className="h-6 w-6 object-contain" />
              <h2 className="font-serif text-xl font-extrabold text-[#4B004B] sm:text-2xl">
                {isBn ? 'কেন এটি আপনার পছন্দ হবে' : `About ${heroProductTitle}`}
              </h2>
            </div>
            <div
              className="bb-lp-desc mt-4 text-sm leading-[1.8] text-[#3A2945] sm:text-base"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
          </section>
        )}

        {/* Verified Reviews (controlled by Admin CRM Settings -> Show Product Reviews) */}
        {showReviews && mods.showReviews !== false && product.reviews.length > 0 && (
          <section className="mt-12">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-extrabold text-[#4B004B] sm:text-3xl">
                {isBn ? 'ক্রেতাদের যাচাইকৃত রিভিউ' : 'Loved by Blooming Buy Shoppers'}
              </h2>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
                ★ {product.ratingAvg.toFixed(1)} / 5.0
              </span>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {product.reviews.slice(0, 6).map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-white/90 bg-white/90 p-5 shadow-sm backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: Math.min(5, Math.max(1, rev.rating)) }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-amber-400" />
                    ))}
                  </div>
                  {rev.title && <p className="mt-2 font-bold text-[#1E1326]">{rev.title}</p>}
                  {rev.body && <p className="mt-1.5 text-sm leading-relaxed text-[#4C3A57]">{rev.body}</p>}
                  <p className="mt-3 text-xs font-bold text-[#830283]">
                    ✓ {rev.authorName} · {isBn ? 'ভেরিফায়েড ক্রেতা' : 'Verified Buyer'}
                  </p>
                  {rev.adminReply && (
                    <p className="mt-2 rounded-xl bg-[#FAF8F4] p-2.5 text-xs text-[#5B4B66] border border-[#EFE3CE]">
                      <strong className="text-[#4B004B]">Blooming Buy:</strong> {rev.adminReply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Q&A Accordion */}
        {product.qa && product.qa.length > 0 && (
          <section className="mt-12">
            <h2 className="flex items-center gap-2 font-serif text-2xl font-extrabold text-[#4B004B]">
              <HelpCircle className="h-6 w-6 text-[#9A742A]" />
              {isBn ? 'সচরাচর জিজ্ঞাসিত প্রশ্ন (Q&A)' : 'Questions & Answers'}
            </h2>
            <div className="mt-4 space-y-2.5">
              {product.qa.map((item, idx) => (
                <div key={item.id} className="overflow-hidden rounded-2xl border border-white/90 bg-white/90 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setOpenQaIdx(openQaIdx === idx ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-bold text-[#1E1326]"
                  >
                    <span>{item.question}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#4B004B] transition-transform ${openQaIdx === idx ? 'rotate-180' : ''}`} />
                  </button>
                  {openQaIdx === idx && item.answer && (
                    <div className="border-t border-[#F2E6D5] bg-[#FAF8F4]/70 px-5 py-3.5 text-sm leading-relaxed text-[#4C3A57]">
                      {item.answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Embedded High-Conversion Dual Checkout Form (Logged-In Member OR Express Guest COD) */}
        <section
          id="order-form"
          className="mt-12 overflow-hidden rounded-[32px] border-2 border-[#D9B982] bg-white/95 shadow-[0_30px_70px_-20px_rgba(75,0,75,0.22)] backdrop-blur-md"
        >
          <div
            className="px-6 py-5 text-white sm:px-8"
            style={{ backgroundImage: pal.ctaGradient }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-200">
                  {isBn ? '১-মিনিটে নিরাপদ ক্যাশ অন ডেলিভারি' : '1-Minute Express Cash on Delivery'}
                </p>
                <h2 className="mt-1 font-serif text-2xl font-extrabold sm:text-3xl">
                  {isBn ? 'নিচে আপনার অর্ডার কনফার্ম করুন' : 'Complete Your Order Below'}
                </h2>
              </div>
              {isAuthenticated && user ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-4 py-1.5 text-xs font-bold backdrop-blur-sm">
                  <UserCheck className="h-4 w-4 text-emerald-300" />
                  {isBn ? `মেম্বার: ${user.name}` : `Member: ${user.name}`}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setLoginDialogOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#4B004B] shadow-sm transition hover:bg-amber-50"
                >
                  <Gift className="h-3.5 w-3.5 text-[#D9266E]" />
                  {isBn ? 'সাইন ইন করে ব্লুম পয়েন্ট নিন' : 'Sign In for Bloom Points'}
                </button>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {orderDone ? (
              <div className="rounded-3xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 p-6 text-center sm:p-8">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="mt-4 font-serif text-2xl font-extrabold text-emerald-900">
                  {isBn ? 'অর্ডার সফলভাবে গৃহীত হয়েছে!' : 'Order Received Successfully!'}
                </h3>
                <p className="mt-2 text-sm text-emerald-800">
                  {isBn ? 'অর্ডার নম্বর:' : 'Order Number:'}{' '}
                  <strong className="font-mono text-base">#{orderDone.orderNumber}</strong> ·{' '}
                  {isBn ? 'মোট প্রদেয় (COD):' : 'Total Payable (COD):'}{' '}
                  <strong>৳{Number(orderDone.total).toLocaleString('en-BD')}</strong>
                </p>
                {orderDone.isAuthenticatedOrder && (
                  <p className="mt-2 text-xs font-bold text-[#4B004B]">
                    ✨ {isBn
                      ? 'ডেলিভারি সম্পন্ন হলে আপনার ব্লুম পয়েন্ট অ্যাকাউন্টে অটো যোগ হয়ে যাবে!'
                      : 'Bloom Points will be automatically credited to your account as soon as delivery completes!'}
                  </p>
                )}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (orderDone.isAuthenticatedOrder) {
                        router.push(`/${locale}/account/orders/${orderDone.orderId}`);
                      } else if (orderDone.guestAccessToken) {
                        router.push(`/${locale}/payment/complete?status=success&orderId=${orderDone.orderId}&guest=1&token=${encodeURIComponent(orderDone.guestAccessToken)}`);
                      } else {
                        router.push(`/${locale}/track`);
                      }
                    }}
                    className="rounded-xl bg-[#4B004B] px-6 py-3 text-sm font-extrabold text-white shadow-md hover:bg-[#660066]"
                  >
                    {isBn ? 'অর্ডার ও ইনভয়েস দেখুন' : 'Track Order & View Invoice'}
                  </button>
                  <Link
                    href={`/${locale}/products`}
                    className="rounded-xl border border-[#4B004B]/25 bg-white px-6 py-3 text-sm font-bold text-[#4B004B] hover:bg-[#FAF8F4]"
                  >
                    {isBn ? 'আরও শপিং করুন' : 'Continue Shopping'}
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12">
                {/* Left: Customer & Address Form */}
                <div className="space-y-4 lg:col-span-7">
                  {/* Logged-In Saved Address Selector */}
                  {isAuthenticated && savedAddresses.length > 0 && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                        <MapPin className="h-3.5 w-3.5" />
                        {isBn ? 'সেভড ঠিকানা থেকে ১ ক্লিকে বাছুন' : '1-Tap Saved Addresses'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {savedAddresses.map((sa) => {
                          const active = selectedAddressId === sa.id;
                          return (
                            <button
                              key={sa.id}
                              type="button"
                              onClick={() => {
                                setSelectedAddressId(sa.id);
                                setAddress([sa.line1, sa.line2].filter(Boolean).join(', '));
                                if (sa.district) setDistrict(sa.district);
                                if (sa.city) setThana(sa.city);
                              }}
                              className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                                active
                                  ? 'border-[#4B004B] bg-white font-bold text-[#4B004B] shadow-sm'
                                  : 'border-emerald-200 bg-white/70 text-[#4A3B54] hover:border-[#4B004B]'
                              }`}
                            >
                              <div>{sa.label || 'Saved'} {sa.isDefault ? '★' : ''}</div>
                              <div className="max-w-[190px] truncate text-[11px] font-normal text-[#6B5B73]">
                                {sa.line1}, {sa.district}
                              </div>
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAddressId(null);
                            setAddress('');
                          }}
                          className="rounded-xl border border-dashed border-[#4B004B]/40 px-3 py-2 text-xs font-bold text-[#4B004B] hover:bg-white"
                        >
                          + {isBn ? 'নতুন ঠিকানা' : 'New Address'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                        {isBn ? 'আপনার পূর্ণ নাম *' : 'Full Name *'}
                      </label>
                      <input
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={isBn ? 'যেমন: ফারজানা আক্তার' : 'e.g. Farzana Akter'}
                        className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-4 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#830283]/20"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                        {isBn ? 'মোবাইল নম্বর (১১ ডিজিট) *' : 'Mobile Number (11 Digits) *'}
                      </label>
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-4 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#830283]/20"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                        {isBn ? 'জেলা *' : 'District *'}
                      </label>
                      <select
                        value={district}
                        onChange={(e) => { setDistrict(e.target.value); setSelectedAddressId(null); }}
                        className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-3.5 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none"
                      >
                        {BD_DISTRICTS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                        {isBn ? 'থানা / এলাকা' : 'Thana / Area'}
                      </label>
                      <input
                        value={thana}
                        onChange={(e) => { setThana(e.target.value); setSelectedAddressId(null); }}
                        placeholder={isBn ? 'যেমন: মিরপুর / ধানমন্ডি' : 'e.g. Mirpur / Dhanmondi'}
                        className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-3.5 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                        {isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)'}
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-3.5 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                      {isBn ? 'সম্পূর্ণ ডেলিভারি ঠিকানা *' : 'Full Delivery Address *'}
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={address}
                      onChange={(e) => { setAddress(e.target.value); setSelectedAddressId(null); }}
                      placeholder={isBn ? 'বাসা নং, রোড নং, ব্লক/এলাকা' : 'House #, Road #, Flat / Landmark'}
                      className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-4 py-3 text-sm focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#830283]/20"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#4B004B]">
                      {isBn ? 'ডেলিভারি নোট (ঐচ্ছিক)' : 'Delivery Note (Optional)'}
                    </label>
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={isBn ? 'যেমন: বিকেল ৫টার পর কল করবেন' : 'e.g. Please call before arriving'}
                      className="w-full rounded-xl border border-[#DFD1B8] bg-[#FAF8F4]/70 px-4 py-2.5 text-sm focus:border-[#830283] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Right: Summary, Quantity, Coupon & Confirm CTA */}
                <div className="flex flex-col justify-between rounded-3xl border border-[#EADBC4] bg-gradient-to-b from-[#FAF8F4] to-[#FFF5FA] p-5 lg:col-span-5">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      {activeImg && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={activeImg} alt="" className="h-16 w-16 rounded-xl border border-white object-cover shadow-sm" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-extrabold text-[#1E1326]">
                          {(isBn && product.titleBn) || product.titleEn}
                        </p>
                        {activeVariant && (
                          <p className="text-xs font-semibold text-[#830283]">
                            {(isBn && activeVariant.nameBn) || activeVariant.nameEn}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center justify-between rounded-2xl border border-[#EADBC4] bg-white px-4 py-2.5">
                      <span className="text-xs font-bold text-[#4B004B]">{isBn ? 'পরিমাণ' : 'Quantity'}</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setQty((q) => Math.max(1, q - 1))}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF8F4] text-lg font-extrabold text-[#4B004B] hover:bg-[#F2E4C6]"
                        >
                          −
                        </button>
                        <span className="min-w-[24px] text-center text-sm font-black">{qty}</span>
                        <button
                          type="button"
                          onClick={() => setQty((q) => Math.min(20, q + 1))}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF8F4] text-lg font-extrabold text-[#4B004B] hover:bg-[#F2E4C6]"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Coupon Input */}
                    <div>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A742A]" />
                          <input
                            value={couponInput}
                            onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                            placeholder={isBn ? 'কুপন কোড (যেমন: WELCOME10)' : 'Promo code (e.g. WELCOME10)'}
                            className="w-full rounded-xl border border-[#DFD1B8] bg-white py-2.5 pl-9 pr-3 text-xs font-semibold uppercase focus:border-[#830283] focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!couponInput.trim() || applyingCoupon}
                          onClick={handleApplyCoupon}
                          className="rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {applyingCoupon ? '…' : isBn ? 'প্রয়োগ' : 'Apply'}
                        </button>
                      </div>
                      {couponError && <p className="mt-1 text-xs font-semibold text-rose-600">{couponError}</p>}
                      {appliedCoupon && (
                        <div className="mt-1.5 flex items-center justify-between rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
                          <span>
                            ✓ {appliedCoupon.code} {appliedCoupon.freeShipping ? '(Free Delivery)' : `(−৳${couponDisc})`}
                          </span>
                          <button type="button" onClick={() => setAppliedCoupon(null)} className="text-rose-600 hover:underline">
                            {isBn ? 'সরান' : 'Remove'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Price Summary */}
                    <div className="space-y-2 border-t border-[#EADBC4] pt-3 text-sm">
                      <div className="flex justify-between text-[#5B4B66]">
                        <span>{isBn ? 'পণ্যের মূল্য' : 'Product Subtotal'}</span>
                        <span className="font-bold text-[#1E1326]">৳{subtotal.toLocaleString('en-BD')}</span>
                      </div>
                      {couponDisc > 0 && (
                        <div className="flex justify-between font-semibold text-emerald-700">
                          <span>{isBn ? 'কুপন ছাড়' : 'Coupon Discount'}</span>
                          <span>−৳{couponDisc.toLocaleString('en-BD')}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[#5B4B66]">
                        <span>{isBn ? `ডেলিভারি চার্জ (${district})` : `Delivery (${district})`}</span>
                        <span className="font-bold text-[#1E1326]">
                          {shippingFee === 0 ? (isBn ? 'ফ্রি!' : 'FREE!') : `৳${shippingFee.toLocaleString('en-BD')}`}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-[#EADBC4] pt-2.5 text-lg font-black text-[#4B004B]">
                        <span>{isBn ? 'সর্বমোট (COD)' : 'Total Payable (COD)'}</span>
                        <span>৳{total.toLocaleString('en-BD')}</span>
                      </div>
                    </div>
                  </div>

                  {error && (
                    <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {error}
                    </p>
                  )}

                  <div className="mt-5 space-y-2.5">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="bb-shimmer-cta flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-white shadow-lg disabled:opacity-60"
                      style={{ backgroundImage: pal.ctaGradient }}
                    >
                      {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />}
                      {submitting
                        ? isBn ? 'অর্ডার কনফার্ম হচ্ছে…' : 'Confirming Order…'
                        : isBn
                          ? `অর্ডার কনফার্ম করুন · ৳${total.toLocaleString('en-BD')}`
                          : `Confirm COD Order · ৳${total.toLocaleString('en-BD')}`}
                    </button>
                    <p className="text-center text-[11px] font-semibold text-[#6A5778]">
                      {isBn
                        ? 'কোনো অগ্রিম পেমেন্ট লাগবে না · পণ্য হাতে পেয়ে টাকা দিন'
                        : 'No advance payment needed · Pay in cash on delivery'}
                    </p>
                  </div>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Sticky Mobile Bottom Conversion Bar */}
      {!orderDone && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#EADBC4] bg-white/95 px-4 py-2.5 shadow-[0_-8px_24px_rgba(75,0,75,0.12)] backdrop-blur-md sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold text-[#830283]">
                {flashSale?.isLive ? (isBn ? '⚡ ফ্ল্যাশ মূল্য' : '⚡ Flash Price') : (isBn ? 'অফার মূল্য' : 'Offer Price')}
              </p>
              <p className="text-lg font-black text-[#4B004B]">৳{unitPrice.toLocaleString('en-BD')}</p>
            </div>
            <a
              href="#order-form"
              className="bb-shimmer-cta inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-extrabold text-white shadow-md"
              style={{ backgroundImage: pal.ctaGradient }}
            >
              <span>{isBn ? 'এখনই অর্ডার করুন' : 'Order Now · COD'}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {/* Mount LoginDialog & CartDrawer so Member Sign-In & Bag work seamlessly on Landing Pages */}
      <LoginDialog />
      <CartDrawer />
    </div>
  );
}
