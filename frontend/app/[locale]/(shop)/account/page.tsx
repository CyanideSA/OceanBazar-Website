'use client';

import { useEffect, useState, useRef } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Camera,
  Gift,
  Heart,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { obPointsApi, ordersApi, profileApi, uploadApi } from '@/lib/api';
import { performSharedLogout } from '@/lib/sharedSession';
import { useShopRouter } from '@/lib/shopNavigation';
import TierBadge from '@/components/account/TierBadge';
import OBPointsWidget from '@/components/account/OBPointsWidget';
import LiveChatLink from '@/components/chat/LiveChatLink';
import AppStoreBadges from '@/components/shared/AppStoreBadges';
import type { User as UserType } from '@/types';

function mapProfileUser(raw: Record<string, unknown>): Partial<UserType> {
  return {
    name: String(raw.name ?? ''),
    preferredLang: raw.preferredLang === 'bn' ? 'bn' : 'en',
    profileImage: raw.profileImage != null ? String(raw.profileImage) : null,
  };
}

export default function AccountDashboardPage() {
  const t = useTranslations('account');
  const tDash = useTranslations('dashboard');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const router = useShopRouter();
  const { user, updateUser } = useAuthStore();
  const queryClient = useQueryClient();
  const [photoUrl, setPhotoUrl] = useState(user?.profileImage ?? '');
  const [loggingOut, setLoggingOut] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotoUrl(user?.profileImage ?? '');
  }, [user?.profileImage]);

  const { data: ob } = useQuery({
    queryKey: ['ob-points-balance'],
    queryFn: () => obPointsApi.balance().then((r) => r.data),
    retry: false,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['dashboard-orders'],
    queryFn: () => ordersApi.list(1).then((r) => r.data),
    retry: false,
  });

  const saveProfile = useMutation({
    mutationFn: (payload: { profileImage?: string | null }) => profileApi.update(payload),
    onSuccess: (res) => {
      const raw = (res.data as { user: Record<string, unknown> }).user;
      if (raw) {
        const u = mapProfileUser(raw);
        updateUser(u);
        setPhotoUrl(u.profileImage ?? '');
      }
      queryClient.invalidateQueries({ queryKey: ['ob-points-balance'] });
    },
  });

  const uploadPhoto = useMutation({
    mutationFn: (file: File) =>
      uploadApi.profilePhoto(file).then((r) => String((r.data as { url?: string }).url ?? '')),
    onSuccess: (url) => {
      if (!url) return;
      setPhotoUrl(url);
      updateUser({ profileImage: url });
    },
  });

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await performSharedLogout();
      router.push(`/${locale}`);
    } finally {
      setLoggingOut(false);
    }
  };

  const orderTotalCount = Number(ordersData?.total ?? ordersData?.orders?.length ?? 0);

  const quick = [
    {
      href: `/${locale}/account/orders`,
      label: isBn ? 'আমার অর্ডারসমূহ' : 'My Orders',
      desc: isBn ? `${orderTotalCount}টি অর্ডার ও লাইভ ট্র্যাকিং` : `${orderTotalCount} order${orderTotalCount === 1 ? '' : 's'} & live tracking`,
      Icon: Package,
      accent: 'from-[#4B004B] to-[#830283]',
    },
    {
      href: `/${locale}/account/wishlist`,
      label: isBn ? 'উইশলিস্ট' : 'Wishlist',
      desc: isBn ? 'পছন্দের সংরক্ষিত পণ্য' : 'Saved favorite products',
      Icon: Heart,
      accent: 'from-[#D9266E] to-[#F43F5E]',
    },
    {
      href: `/${locale}/account/addresses`,
      label: isBn ? 'ঠিকানার বই' : 'Address Book',
      desc: isBn ? 'দ্রুত চেকআউটের জন্য ঠিকানা' : 'Saved delivery addresses',
      Icon: MapPin,
      accent: 'from-[#9A742A] to-[#D4AF37]',
    },
    {
      href: `/${locale}/account/notifications`,
      label: isBn ? 'নোটিফিকেশন' : 'Notifications',
      desc: isBn ? 'অর্ডার ও অফার পুশ অ্যালার্ট' : 'Live order & offer push alerts',
      Icon: Bell,
      accent: 'from-[#0284C7] to-[#2563EB]',
    },
    {
      href: `/${locale}/account/referral`,
      label: isBn ? 'রেফার ও আয় করুন' : 'Refer & Earn',
      desc: isBn ? 'বন্ধুদের আমন্ত্রণে ২০০ পয়েন্ট' : 'Earn 200 Bloom Points per friend',
      Icon: Gift,
      accent: 'from-[#059669] to-[#10B981]',
    },
    {
      href: `/${locale}/chat`,
      label: isBn ? 'লাইভ চ্যাট সাপোর্ট' : 'Live Chat Support',
      desc: isBn ? '২৪/৭ ব্লুমিং বাই সহায়তা' : '24/7 Blooming Buy support',
      Icon: MessageSquare,
      accent: 'from-[#7C3AED] to-[#C026D3]',
      liveChat: true,
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Premium Blooming Buy Welcome Hero */}
      <div className="relative overflow-hidden rounded-[26px] border border-[#E6D3B3] bg-gradient-to-br from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-[0_22px_50px_-24px_rgba(75,0,75,0.6)] sm:p-7">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full opacity-30 blur-2xl"
          style={{ background: 'radial-gradient(circle, #F6D68A 0%, transparent 70%)' }}
        />

        <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-left">
          {/* Profile Avatar */}
          <div className="relative shrink-0">
            <div className="h-24 w-24 overflow-hidden rounded-full border-[3px] border-[#F6D68A] bg-white/15 shadow-lg">
              {photoUrl ? (
                <img src={photoUrl} alt={user?.name || 'Profile'} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#FDE68A]">
                  <User className="h-10 w-10" />
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={uploadPhoto.isPending}
              onClick={() => fileRef.current?.click()}
              title={photoUrl ? t('profilePhotoChange') : t('profilePhotoUpload')}
              className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#4B004B] bg-[#FDE047] text-[#4B004B] shadow-md transition hover:scale-105"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadPhoto.mutate(f);
                e.target.value = '';
              }}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
              <Sparkles className="h-3 w-3" />
              {tDash('welcomeBack')}
            </span>
            <h1 className="font-serif text-2xl font-black tracking-tight text-white sm:text-3xl">
              {user?.name || (isBn ? 'ব্লুমিং বাই মেম্বার' : 'Blooming Buy Member')}
            </h1>
            <p className="text-xs font-medium text-white/85 sm:text-sm">
              {user?.email || user?.phone}
              {user?.email && user?.phone ? ` · ${user.phone}` : ''}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 sm:justify-start">
              {ob ? <TierBadge tier={ob.tier} small /> : null}
              <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-xs font-bold text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#FDE68A]" />
                {user?.userType === 'wholesale' ? t('customerTypeWholesale') : t('customerTypeRetail')}
              </span>
              {ob ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FDE047] px-3 py-0.5 text-xs font-black text-[#4B004B]">
                  {ob.balance.toLocaleString()} {isBn ? 'ব্লুম পয়েন্ট' : 'Bloom Points'}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-col sm:items-end">
            <Link
              href={`/${locale}/account/settings`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-4 py-2 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <Settings className="h-3.5 w-3.5" />
              {isBn ? 'প্রোফাইল এডিট' : 'Edit Profile'}
            </Link>
            {photoUrl && (
              <button
                type="button"
                disabled={saveProfile.isPending}
                onClick={() => {
                  saveProfile.mutate({ profileImage: null });
                  setPhotoUrl('');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-black/20 px-3 py-1 text-[11px] font-semibold text-white/85 hover:bg-rose-600/80"
              >
                <Trash2 className="h-3 w-3" />
                {t('removePhoto')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bloom Points Loyalty Card */}
      <OBPointsWidget />

      {/* Quick Commercial Actions Grid */}
      <div>
        <h2 className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-[#830283]">
          {tDash('quickActions')}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {quick.map(({ href, label, desc, Icon, accent, ...item }) => {
            const inner = (
              <>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${accent} text-white shadow-sm transition-transform group-hover:scale-105`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#2E0030] group-hover:text-[#830283]">{label}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#6E5C6E] line-clamp-1">{desc}</p>
                </div>
              </>
            );
            const cls =
              'group flex items-center gap-3.5 rounded-2xl border border-[#E6D3B3] bg-white p-4 text-left shadow-xs transition-all hover:border-[#830283]/50 hover:shadow-md';
            return 'liveChat' in item ? (
              <LiveChatLink key={href} href={href} className={cls}>
                {inner}
              </LiveChatLink>
            ) : (
              <Link key={href} href={href} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Blooming Buy Mobile App Download Banner */}
      <AppStoreBadges
        titleEn="Shop Faster with the Blooming Buy Mobile App"
        titleBn="ব্লুমিং বাই মোবাইল অ্যাপে আরও দ্রুত শপিং করুন"
        subtitleEn="Instant push alerts for your orders, Bloom Points rewards & flash sales."
        subtitleBn="অর্ডার আপডেট, ব্লুম পয়েন্ট ও ফ্ল্যাশ সেলের তাৎক্ষণিক অ্যালার্ট ফোনেই পান।"
      />

      {/* Wide Prominent Log Out Button (Connected End-to-End) */}
      <div className="pt-2">
        <button
          type="button"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
          className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-rose-300 bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 px-6 py-3.5 text-base font-extrabold text-white shadow-[0_14px_30px_-12px_rgba(225,29,72,0.55)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          <LogOut className="h-5 w-5" />
          <span>{loggingOut ? (isBn ? 'লগ আউট হচ্ছে…' : 'Signing out…') : (isBn ? 'অ্যাকাউন্ট থেকে লগ আউট করুন' : 'Log Out of My Account')}</span>
        </button>
      </div>
    </div>
  );
}
