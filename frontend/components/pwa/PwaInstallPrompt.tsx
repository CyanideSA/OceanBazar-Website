'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { X, Download, Share2 } from 'lucide-react';
import { useLocale } from 'next-intl';
import { trackPwaEvent } from '@/lib/pwaAnalytics';
import { useResolvedStorefrontAppLinks } from '@/components/shared/AppStoreBadges';

/**
 * Blooming Buy Smart App Download Prompt
 * - Uses the authentic Blooming Buy App Icon (/brand/storefront-app-icon.png).
 * - Always reflects the live Storefront Android/iOS download links configured in Admin CRM Settings.
 * - Positioned safely above the mobile bottom navigation bar so nothing is ever overlapped.
 * - Hidden automatically inside standalone/installed apps or for 7 days after dismissal.
 */
export default function PwaInstallPrompt() {
  const locale = useLocale();
  const pathname = usePathname() || '';
  const isBn = locale === 'bn';
  const { cleanAndroid, cleanIos, androidIsApk, apkFilename } = useResolvedStorefrontAppLinks();

  // Never interrupt conversion-critical checkout, auth, or pages already dedicated to app download
  const suppressedRoute =
    /\/(checkout|auth\/login|auth\/register|download)(\/|$)/i.test(pathname);

  const [show, setShow] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (process.env.NEXT_PUBLIC_E2E_DISABLE_POPUPS === '1') return;
    if (window.localStorage.getItem('ob_e2e_disable_popups') === '1') return;

    // Don't show if already running inside installed PWA / native app wrapper
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    if ((window.navigator as { standalone?: boolean }).standalone) return;

    // Respect 7-day dismissal cooldown
    const lastDismissed = localStorage.getItem('bb_app_prompt_dismissed_at');
    if (lastDismissed && Date.now() - Number(lastDismissed) < 7 * 86400_000) return;

    const ua = navigator.userAgent || '';
    const iosDevice = /iphone|ipad|ipod/i.test(ua) && !(window as { MSStream?: unknown }).MSStream;
    setIsIos(iosDevice);

    const timer = window.setTimeout(() => {
      setShow(true);
      trackPwaEvent('pwa_install_banner_shown', { platform: iosDevice ? 'ios' : 'android_web' });
    }, 5000);

    return () => window.clearTimeout(timer);
  }, []);

  const handleDismiss = useCallback(() => {
    setShow(false);
    setDismissed(true);
    try {
      localStorage.setItem('bb_app_prompt_dismissed_at', String(Date.now()));
    } catch {
      /* ignore */
    }
    trackPwaEvent('pwa_install_banner_dismissed', { platform: isIos ? 'ios' : 'android_web' });
  }, [isIos]);

  const handleDownloadClick = useCallback(() => {
    trackPwaEvent('pwa_native_install_prompt', {
      outcome: 'accepted',
      platform: isIos ? 'ios' : 'android',
      url: isIos ? cleanIos : cleanAndroid,
    });
    try {
      localStorage.setItem('bb_app_prompt_dismissed_at', String(Date.now()));
    } catch {
      /* ignore */
    }
    setShow(false);
  }, [isIos, cleanIos, cleanAndroid]);

  if (!show || dismissed || suppressedRoute) return null;

  const hasIosLink = Boolean(cleanIos);
  const primaryHref = isIos ? cleanIos : cleanAndroid;
  const primaryIsApk = !isIos && androidIsApk;

  return (
    <div
      className="fixed bottom-[76px] left-3 right-3 z-[48] overflow-hidden rounded-2xl border border-[#E5D3B3] bg-white/98 shadow-[0_14px_34px_-12px_rgba(75,0,75,0.28)] backdrop-blur-md animate-in slide-in-from-bottom-4 duration-300 md:bottom-5 md:left-5 md:right-auto md:w-[360px] print:hidden"
      role="dialog"
      aria-label={isBn ? 'ব্লুমিং বাই অ্যাপ ডাউনলোড করুন' : 'Download Blooming Buy App'}
      data-bb-app-install-prompt="1"
    >
      <div className="flex items-center gap-2.5 p-2.5 sm:p-3.5">
        {/* Authentic Blooming Buy App Icon */}
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[#E5D3B3] bg-[#FAF8F4] sm:h-11 sm:w-11">
          <img
            src="/brand/storefront-app-icon.png"
            alt="Blooming Buy App Icon"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Copy */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-[#4B004B] sm:text-sm">
            {isBn ? 'ব্লুমিং বাই মোবাইল অ্যাপ' : 'Blooming Buy Mobile App'}
          </p>
          {isIos && !hasIosLink ? (
            <p className="mt-0.5 text-[11px] leading-snug text-[#5E4863]">
              {isBn ? (
                <>
                  <Share2 className="mx-0.5 inline h-3 w-3 text-[#830283]" /> থেকে <strong>Add to Home Screen</strong> দিন
                </>
              ) : (
                <>
                  Tap <Share2 className="mx-0.5 inline h-3 w-3 text-[#830283]" /> → <strong>Add to Home Screen</strong>
                </>
              )}
            </p>
          ) : (
            <p className="mt-0.5 truncate text-[11px] text-[#5E4863]">
              {isBn ? 'দ্রুত চেকআউট ও লাইভ অর্ডার ট্র্যাকিং' : 'Faster checkout & live order alerts'}
            </p>
          )}
        </div>

        {/* Compact Primary Download CTA */}
        {(!isIos || hasIosLink) && (
          <a
            href={primaryHref}
            download={primaryIsApk ? apkFilename : undefined}
            target={primaryIsApk ? undefined : '_blank'}
            rel={primaryIsApk ? undefined : 'noopener noreferrer'}
            onClick={handleDownloadClick}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#4B004B] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#830283] active:scale-[0.98]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isBn ? 'ডাউনলোড' : 'Get App'}</span>
          </a>
        )}

        {/* Close */}
        <button
          type="button"
          onClick={handleDismiss}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7D6883] transition-colors hover:bg-[#FAF5EE] hover:text-[#4B004B]"
          aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
