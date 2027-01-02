'use client';

import { useEffect, useState, useCallback } from 'react';
import { X, Download, Share2, Sparkles } from 'lucide-react';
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
  const isBn = locale === 'bn';
  const { cleanAndroid, cleanIos, androidIsApk, apkFilename } = useResolvedStorefrontAppLinks();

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

  if (!show || dismissed) return null;

  const hasIosLink = Boolean(cleanIos);
  const primaryHref = isIos ? cleanIos : cleanAndroid;
  const primaryIsApk = !isIos && androidIsApk;

  return (
    <div
      className="fixed bottom-[86px] left-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-[390px] -translate-x-1/2 overflow-hidden rounded-[22px] border border-[#E5D3B3] bg-gradient-to-br from-[#FFFDF9] via-white to-[#FDF4FF] shadow-[0_24px_54px_-16px_rgba(75,0,75,0.42)] backdrop-blur-md animate-in slide-in-from-bottom-4 duration-300 md:bottom-5 md:left-auto md:right-5 md:translate-x-0 print:hidden"
      role="dialog"
      aria-label={isBn ? 'ব্লুমিং বাই অ্যাপ ডাউনলোড করুন' : 'Download Blooming Buy App'}
      data-bb-app-install-prompt="1"
    >
      {/* Top Plum-Gold Accent Bar */}
      <div
        className="h-1 w-full"
        style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 48%, #D9266E 78%, #C9A86A 100%)' }}
      />

      <div className="flex items-start gap-3 p-3.5 sm:p-4">
        {/* Authentic Blooming Buy App Icon */}
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[14px] border-2 border-[#E5D3B3] bg-[#FAF8F4] shadow-[0_8px_18px_-6px_rgba(75,0,75,0.38)] ring-2 ring-white">
          <img
            src="/brand/storefront-app-icon.png"
            alt="Blooming Buy App Icon"
            className="h-full w-full object-cover"
          />
        </div>

        {/* Copy */}
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1 text-sm font-extrabold text-[#4B004B]">
            <span>{isBn ? 'ব্লুমিং বাই অ্যাপ ডাউনলোড করুন' : 'Download Blooming Buy App'}</span>
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D9A74A]" />
          </p>
          {isIos && !hasIosLink ? (
            <p className="mt-0.5 text-xs leading-relaxed text-[#5E4863]">
              {isBn ? (
                <>
                  আইফোনে দ্রুত ব্যবহারের জন্য <Share2 className="mx-0.5 inline h-3 w-3 text-[#830283]" /> চাপুন ও{' '}
                  <strong>&ldquo;Add to Home Screen&rdquo;</strong> দিন। iOS অ্যাপ শীঘ্রই আসছে!
                </>
              ) : (
                <>
                  Tap <Share2 className="mx-0.5 inline h-3 w-3 text-[#830283]" /> then{' '}
                  <strong>&ldquo;Add to Home Screen&rdquo;</strong> for instant access. App Store release coming soon!
                </>
              )}
            </p>
          ) : (
            <p className="mt-0.5 text-xs font-medium leading-snug text-[#5E4863]">
              {isBn
                ? 'আরও দ্রুত চেকআউট, লাইভ অর্ডার ট্র্যাকিং ও এক্সক্লুসিভ অ্যাপ অফার পান।'
                : 'Faster checkout, live order tracking, flash sale alerts & auto in-app updates.'}
            </p>
          )}
        </div>

        {/* Close */}
        <button
          type="button"
          onClick={handleDismiss}
          className="shrink-0 rounded-full p-1 text-[#7D6883] transition-colors hover:bg-[#F5EBF8] hover:text-[#4B004B]"
          aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Action Buttons */}
      {(!isIos || hasIosLink) && (
        <div className="flex items-center gap-2 border-t border-[#EFE1C6]/80 bg-[#FAF8F4]/70 px-3.5 py-2.5 sm:px-4">
          <button
            type="button"
            onClick={handleDismiss}
            className="flex-1 rounded-xl border border-[#DFC79E] bg-white py-2.5 text-xs font-bold text-[#5E4863] transition-colors hover:border-[#830283]/40 hover:text-[#4B004B]"
          >
            {isBn ? 'পরে দেখব' : 'Not now'}
          </button>
          <a
            href={primaryHref}
            download={primaryIsApk ? apkFilename : undefined}
            target={primaryIsApk ? undefined : '_blank'}
            rel={primaryIsApk ? undefined : 'noopener noreferrer'}
            onClick={handleDownloadClick}
            className="flex flex-[1.35] items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold text-white shadow-[0_10px_22px_-8px_rgba(131,2,131,0.55)] transition-all hover:brightness-110 active:scale-[0.98]"
            style={{
              background: 'linear-gradient(100deg, #4B004B 0%, #830283 54%, #D9266E 100%)',
            }}
          >
            <Download className="h-3.5 w-3.5 text-[#FDE047]" />
            <span>{isBn ? 'অ্যাপ ডাউনলোড করুন' : 'Download App'}</span>
          </a>
        </div>
      )}
    </div>
  );
}
