'use client';

import { useLocale } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';

export const STOREFRONT_ANDROID_APK_URL = 'https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk';

export function useResolvedStorefrontAppLinks(androidHref?: string, iosHref?: string) {
  const { settings } = useStorefrontSettings();
  const cleanAndroid = (
    androidHref?.trim() ||
    settings?.appDownload?.storefrontAndroidUrl?.trim() ||
    STOREFRONT_ANDROID_APK_URL
  ).trim();
  const cleanIos = (
    iosHref !== undefined ? iosHref : settings?.appDownload?.storefrontIosUrl || ''
  ).trim();
  const androidIsApk = /\.apk(\?|$)/i.test(cleanAndroid);
  const apkFilename = cleanAndroid.split('/').pop()?.split('?')[0] || 'blooming_buy.v1.0.0.apk';
  return { cleanAndroid, cleanIos, androidIsApk, apkFilename };
}

/**
 * Official-style App Store & Google Play download badges with the authentic Blooming Buy App Icon.
 * - Automatically stays live-synced with Admin CRM Settings (`site_settings.app_download`).
 * - Google Play / Android downloads the live versioned Storefront APK (or opens Play Store URL from Settings).
 * - App Store / iOS stays open and visible with blank link until configured in Admin CRM Settings.
 */
export default function AppStoreBadges({
  androidHref,
  iosHref,
  variant = 'full',
  titleEn,
  titleBn,
  subtitleEn,
  subtitleBn,
  className = '',
}: {
  androidHref?: string;
  iosHref?: string;
  variant?: 'full' | 'compact' | 'buttons';
  titleEn?: string;
  titleBn?: string;
  subtitleEn?: string;
  subtitleBn?: string;
  className?: string;
}) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { cleanAndroid, cleanIos, androidIsApk, apkFilename } = useResolvedStorefrontAppLinks(
    androidHref,
    iosHref,
  );

  const badgeHeight = variant === 'compact' ? 'h-[42px] min-w-[132px] px-2.5 gap-2' : 'h-[48px] min-w-[152px] px-3.5 gap-2.5';
  const playWidth = variant === 'compact' ? 'h-[42px] min-w-[136px] px-2.5 gap-2' : 'h-[48px] min-w-[158px] px-3.5 gap-2.5';
  const smallText = variant === 'compact' ? 'text-[8.5px]' : 'text-[9.5px]';
  const bigText = variant === 'compact' ? 'text-[14px]' : 'text-[16px]';

  const badges = (
    <div
      className={`flex flex-wrap items-center justify-center gap-2 ${
        variant === 'full' ? 'sm:shrink-0 sm:justify-end' : ''
      }`}
    >
      {/* Apple App Store Badge — open button, blank link until set in Admin CRM Settings */}
      <a
        href={cleanIos || undefined}
        target={cleanIos ? '_blank' : undefined}
        rel={cleanIos ? 'noopener noreferrer' : undefined}
        onClick={(e) => {
          if (!cleanIos) e.preventDefault();
        }}
        role="button"
        tabIndex={0}
        aria-label="Download on the App Store"
        title={cleanIos ? 'Download Blooming Buy on the App Store' : 'iOS App Store — Coming Soon'}
        className={`group relative inline-flex ${badgeHeight} cursor-pointer items-center overflow-hidden rounded-[11px] border border-[#A6A6A6]/85 bg-[#050507] text-white shadow-[0_8px_20px_-8px_rgba(15,10,24,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E5D3B3] hover:shadow-[0_12px_26px_-8px_rgba(131,2,131,0.45)] active:scale-[0.98]`}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.11] to-transparent"
        />
        <svg
          className={`relative z-10 shrink-0 fill-white ${variant === 'compact' ? 'h-[20px] w-[18px]' : 'h-[25px] w-[22px]'}`}
          viewBox="0 0 24 28"
          aria-hidden="true"
        >
          <path d="M19.66 14.84c-.03-2.96 2.42-4.39 2.53-4.46-1.38-2.02-3.53-2.29-4.29-2.32-1.82-.19-3.56 1.07-4.49 1.07-.93 0-2.36-1.05-3.88-1.02-1.99.03-3.83 1.16-4.86 2.95-2.08 3.61-.53 8.95 1.49 11.88.99 1.43 2.17 3.04 3.72 2.98 1.5-.06 2.06-.97 3.87-.97 1.81 0 2.32.97 3.9.94 1.61-.03 2.63-1.46 3.61-2.89 1.14-1.66 1.61-3.27 1.64-3.35-.04-.02-3.21-1.23-3.24-4.81zM16.71 6.13c.82-1 1.38-2.39 1.23-3.78-1.19.05-2.63.79-3.48 1.79-.76.88-1.43 2.29-1.25 3.65 1.33.1 2.68-.67 3.5-1.66z" />
        </svg>
        <span className="relative z-10 flex flex-col items-start leading-none">
          <span className={`${smallText} font-medium tracking-[0.02em] text-white/90`}>
            Download on the
          </span>
          <span className={`mt-0.5 ${bigText} font-semibold tracking-[-0.02em] text-white`}>
            App Store
          </span>
        </span>
      </a>

      {/* Google Play Badge — direct APK download or Play Store URL from Admin CRM Settings */}
      <a
        href={cleanAndroid}
        download={androidIsApk ? apkFilename : undefined}
        target={androidIsApk ? undefined : '_blank'}
        rel={androidIsApk ? undefined : 'noopener noreferrer'}
        aria-label="Get it on Google Play (Download Android App)"
        className={`group relative inline-flex ${playWidth} items-center overflow-hidden rounded-[11px] border border-[#A6A6A6]/85 bg-[#050507] text-white shadow-[0_8px_20px_-8px_rgba(15,10,24,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#FDE047] hover:shadow-[0_12px_26px_-8px_rgba(131,2,131,0.5)] active:scale-[0.98]`}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.11] to-transparent"
        />
        <svg
          className={`relative z-10 shrink-0 ${variant === 'compact' ? 'h-[20px] w-[18px]' : 'h-[24px] w-[22px]'}`}
          viewBox="0 0 24 26"
          fill="none"
          aria-hidden="true"
        >
          <path d="M1.2 1.1C.85 1.48.65 2.06.65 2.82v20.36c0 .76.2 1.34.55 1.72l.1.09L13.1 13.2v-.4L1.3 1.01l-.1.09z" fill="#00D2FF" />
          <path d="M17.04 17.14L13.1 13.2v-.4l3.94-3.94.09.05 4.66 2.65c1.33.76 1.33 2 0 2.76l-4.66 2.65-.09.07z" fill="#FFC900" />
          <path d="M17.13 17.07L13.1 13.04 1.2 24.94c.44.46 1.16.52 1.98.06l13.95-7.93z" fill="#FF3A44" />
          <path d="M17.13 8.93L3.18 1C2.36.54 1.64.6 1.2 1.06l11.9 11.9 4.03-4.03z" fill="#00F076" />
        </svg>
        <span className="relative z-10 flex flex-col items-start leading-none">
          <span className={`${smallText} font-semibold uppercase tracking-[0.06em] text-white/90`}>
            GET IT ON
          </span>
          <span className={`mt-0.5 ${bigText} font-semibold tracking-[-0.02em] text-white`}>
            Google Play
          </span>
        </span>
      </a>
    </div>
  );

  if (variant === 'buttons') {
    return (
      <div className={className} data-ob-app-downloads="1">
        {badges}
      </div>
    );
  }

  const heading = isBn
    ? titleBn || 'ব্লুমিং বাই মোবাইল অ্যাপ ডাউনলোড করুন'
    : titleEn || 'Get the Blooming Buy App';
  const subtitle = isBn
    ? subtitleBn || 'আরও দ্রুত শপিং, লাইভ অর্ডার ট্র্যাকিং ও এক্সক্লুসিভ অ্যাপ অফার পান।'
    : subtitleEn || 'Faster checkout, live order tracking, instant flash sale alerts & in-app updates.';

  if (variant === 'compact') {
    return (
      <div
        className={`rounded-2xl border border-[#E5D3B3] bg-gradient-to-br from-[#FFFDF9] via-white to-[#FDF4FF] p-3.5 shadow-[0_10px_24px_-12px_rgba(75,0,75,0.2)] ${className}`}
        data-ob-app-downloads="1"
      >
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-[13px] border-2 border-[#E5D3B3] bg-[#FAF8F4] shadow-sm ring-2 ring-white">
            <img
              src="/brand/storefront-app-icon.png"
              alt="Blooming Buy Mobile App Icon"
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div className="min-w-0 flex-1 text-left">
            <p className="inline-flex items-center gap-1 text-xs font-extrabold text-[#4B004B]">
              <span className="truncate">{heading}</span>
              <Sparkles className="h-3 w-3 shrink-0 text-[#D9A74A]" />
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-snug text-[#5E4863] line-clamp-2">
              {subtitle}
            </p>
          </div>
        </div>
        <div className="mt-3">{badges}</div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-[#E5D3B3] bg-gradient-to-r from-[#FFFDF9] via-white to-[#FDF4FF] p-4 shadow-[0_12px_30px_-14px_rgba(75,0,75,0.18)] sm:p-5 ${className}`}
      data-ob-app-downloads="1"
    >
      <div className="flex flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
        <div className="flex flex-col items-center gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
          {/* Authentic Blooming Buy Mobile App Icon */}
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[15px] border-2 border-[#E5D3B3] bg-[#FAF8F4] shadow-[0_10px_24px_-8px_rgba(75,0,75,0.38)] ring-2 ring-white">
            <img
              src="/brand/storefront-app-icon.png"
              alt="Blooming Buy Mobile App Icon"
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#4B004B]">
              <span>{heading}</span>
              <Sparkles className="h-3.5 w-3.5 text-[#D9A74A]" />
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#5E4863]">{subtitle}</p>
          </div>
        </div>

        {badges}
      </div>
    </div>
  );
}
