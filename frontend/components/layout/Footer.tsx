'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { newsletterApi, storefrontApi } from '@/lib/api';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSelect from '@/components/shared/LanguageSelect';
import PaymentLogos from '@/components/layout/PaymentLogos';
import Logo from '@/components/shared/Logo';
import LiveChatLink from '@/components/chat/LiveChatLink';
import MessageUsLink from '@/components/shared/MessageUsLink';
import { ThreadsIcon } from '@/components/shared/ThreadsIcon';
import type { StorefrontPublicSettings } from '@/lib/fetchStorefrontCatalog';
import {
  STOREFRONT_SETTINGS_QUERY_KEY,
  coalesceStorefrontSettings,
} from '@/lib/storefrontSettings';
import {
  Facebook,
  Twitter,
  Instagram,
  Youtube,
  Mail,
  Phone,
} from 'lucide-react';

/**
 * Footer is intentionally free of framer-motion opacity:0 / whileInView gates.
 * Older Safari often fails to run Next 15 client bundles; motion-hidden content
 * would stay invisible forever. Links must remain visible in plain SSR HTML.
 */
export default function Footer({ initialSettings }: { initialSettings?: StorefrontPublicSettings }) {
  const locale = useLocale();
  const t = useTranslations('footer');
  const tPolicy = useTranslations('policies');
  const tNav = useTranslations('nav');
  const year = new Date().getFullYear();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterState, setNewsletterState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

  const { data: remoteSettings } = useQuery({
    queryKey: STOREFRONT_SETTINGS_QUERY_KEY,
    queryFn: () => storefrontApi.settings().then((r) => r.data),
    staleTime: 5 * 60 * 1000,
    initialData: initialSettings,
  });

  const siteSettings = useMemo(
    () => coalesceStorefrontSettings(remoteSettings, initialSettings),
    [remoteSettings, initialSettings]
  );

  const supportEmail = String(siteSettings?.supportEmail || '').trim();
  const supportPhone = String(siteSettings?.supportPhone || '').trim();

  const socialLinks = useMemo(() => {
    const items: Array<{ icon: typeof Facebook | typeof ThreadsIcon; href: string; label: string }> = [
      { icon: Facebook, href: siteSettings?.facebookUrl || '', label: 'Facebook' },
      { icon: Instagram, href: siteSettings?.instagramUrl || '', label: 'Instagram' },
      { icon: Youtube, href: siteSettings?.youtubeUrl || '', label: 'YouTube' },
      { icon: ThreadsIcon, href: siteSettings?.threadsUrl || '', label: 'Threads' },
      { icon: Twitter, href: siteSettings?.twitterUrl || '', label: 'Twitter' },
    ];
    if (supportEmail) items.push({ icon: Mail, href: `mailto:${supportEmail}`, label: 'Email' });
    const visible = items.filter((s) => s.href && s.href !== '#');
    return visible;
  }, [siteSettings, supportEmail, supportPhone, initialSettings, remoteSettings]);

  return (
    <footer
      className="relative overflow-hidden border-t border-[#d9c4ea] bg-[#fbf9f7] text-[#201428] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]"
      data-ob-footer="visible"
    >

      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#7320ab]/40 to-transparent" />

      <div className="relative z-10">
        <div className="w-full px-4 sm:px-6 lg:px-[0.5in]">
          <div className="grid grid-cols-1 gap-x-8 gap-y-10 pt-14 pb-10 sm:grid-cols-2 lg:grid-cols-4 lg:pt-16 lg:pb-12">
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <div className="mb-4 w-full max-w-[16rem] rounded-2xl bg-[#fbf7fb] px-3 py-2 shadow-soft sm:max-w-[18rem]">
                <Logo
                  width={300}
                  height={110}
                  interaction="footer"
                  showTagline
                />
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#3d2a48] text-pretty lg:max-w-xs">
                {t('tagline')}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2.5" data-ob-footer-socials={String(socialLinks.length)}>
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target={social.href.startsWith('mailto:') ? undefined : '_blank'}
                    rel={social.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#5b21b6]/35 bg-white text-[#4c1d95] shadow-sm transition-colors hover:bg-[#f3e8ff]"
                    aria-label={social.label}
                    title={social.label}
                  >
                    <social.icon className="h-5 w-5" strokeWidth={2.25} />
                  </a>
                ))}
                <Link
                  href={`/${locale}/contact`}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-[#7320ab] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#5b21b6]"
                >
                  {t('contactUs')}
                </Link>
                <MessageUsLink
                  message="Hello Blooming Buy, I would like to place an order."
                  className="flex h-11 items-center gap-1.5 rounded-full bg-[#075E54] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#064e46]"
                >
                  WhatsApp
                </MessageUsLink>
              </div>
              {(supportEmail || supportPhone) && (
                <div className="mt-3 space-y-1.5 text-sm text-[#3d2a48]">
                  {supportEmail ? (
                    <a href={`mailto:${supportEmail}`} className="flex items-center gap-1.5 hover:text-[#5b21b6]">
                      <Mail className="h-3.5 w-3.5 shrink-0" /> {supportEmail}
                    </a>
                  ) : null}
                  {supportPhone ? (
                    <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex items-center gap-1.5 hover:text-[#5b21b6]">
                      <Phone className="h-3.5 w-3.5 shrink-0" /> {supportPhone}
                    </a>
                  ) : null}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#4c1d95]">{t('shopSection')}</h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/products`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('allProducts')}</Link></li>
                <li><Link href={`/${locale}/products/featured`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('featured')}</Link></li>
                <li><Link href={`/${locale}/products/top-trending`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('topTrending')}</Link></li>
                <li><Link href={`/${locale}/products/most-sold`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('mostSold')}</Link></li>
                <li><Link href={`/${locale}/products/best-rated`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('bestRated')}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#4c1d95]">{tNav('account')}</h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/account`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('myAccount')}</Link></li>
                <li><Link href={`/${locale}/account/orders`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('myOrders')}</Link></li>
                <li><Link href={`/${locale}/order-tracking`} className="block py-1 transition-colors hover:text-[#5b21b6]">Track Order</Link></li>
                <li><Link href={`/${locale}/account/points`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('obPoints')}</Link></li>
                <li><Link href={`/${locale}/support`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('supportCenter')}</Link></li>
                <li><LiveChatLink href={`/${locale}/chat`} className="block w-full py-1 text-left transition-colors hover:text-[#5b21b6]">{tNav('chat')}</LiveChatLink></li>
                <li><Link href={`/${locale}/returns`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('returnsRefunds')}</Link></li>
                <li><Link href={`/${locale}/tickets`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('supportTickets')}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#4c1d95]">{t('business')}</h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/marketing`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('whyOceanBazar')}</Link></li>
                <li><Link href={`/${locale}/contact`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('contactUs')}</Link></li>
                <li><Link href={`/${locale}/business-inquiries`} className="block py-1 transition-colors hover:text-[#5b21b6]">{t('businessInquiries')}</Link></li>
                <li><Link href={`/${locale}/policies/privacy`} className="block py-1 transition-colors hover:text-[#5b21b6]">{tPolicy('privacyPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/returns`} className="block py-1 transition-colors hover:text-[#5b21b6]">{tPolicy('returnPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/refunds`} className="block py-1 transition-colors hover:text-[#5b21b6]">{tPolicy('refundPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/terms`} className="block py-1 transition-colors hover:text-[#5b21b6]">{tPolicy('termsConditions')}</Link></li>
                <li><Link href={`/${locale}/policies/shipping`} className="block py-1 transition-colors hover:text-[#5b21b6]">{tPolicy('shippingPolicy')}</Link></li>
                <li>
                  <a
                    href={`${(process.env.NEXT_PUBLIC_LITE_SITE_URL || 'https://oceanbazar.com.bd/lite').replace(/\/$/, '')}/prefer?view=lite&next=${encodeURIComponent(`/${locale}`)}`}
                    className="block py-1 transition-colors hover:text-[#5b21b6]"
                  >
                    Lite site (লাইট)
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mb-6 flex flex-wrap gap-2" aria-label={t('payWith')}>
            {['Cash on Delivery', 'bKash · soon', 'Nagad · soon', 'Cards · soon'].map((label) => (
              <span key={label} className="bb-pay-chip">{label}</span>
            ))}
          </div>

          <div className="mb-8 rounded-2xl border border-[#e4d4f0] bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="text-sm font-semibold text-[#201428]">Newsletter</p>
                <p className="mt-1 text-xs text-[#3d2a48]">Get flash sales, restock alerts, and curated picks first.</p>
              </div>
              <form
                className="flex w-full flex-col gap-2 xs:flex-row sm:max-w-md"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newsletterEmail) return;
                  setNewsletterState('loading');
                  try {
                    await newsletterApi.subscribe(newsletterEmail);
                    setNewsletterState('done');
                    setNewsletterEmail('');
                  } catch {
                    setNewsletterState('error');
                  }
                }}
              >
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#d9c4ea] bg-[#fbf9f7] px-3">
                  <Mail className="h-4 w-4 text-[#4c1d95]" />
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    required
                    placeholder="your@email.com"
                    className="h-11 w-full bg-transparent text-sm text-[#201428] placeholder:text-[#5c4d68] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={newsletterState === 'loading'}
                  className="h-11 rounded-full bg-[#7320ab] px-5 text-sm font-semibold text-white transition hover:bg-[#5b21b6] disabled:opacity-50"
                >
                  {newsletterState === 'loading' ? 'Joining…' : 'Subscribe'}
                </button>
              </form>
            </div>
            {newsletterState === 'done' && <p className="mt-2 text-xs font-medium text-[#047857]">Subscribed successfully.</p>}
            {newsletterState === 'error' && <p className="mt-2 text-xs font-medium text-[#be123c]">Could not subscribe right now.</p>}
          </div>

          <div className="-mx-4 mb-8 w-[calc(100%+2rem)] sm:-mx-6 sm:w-[calc(100%+3rem)] lg:-mx-[0.5in] lg:w-[calc(100%+1in)]">
            <PaymentLogos />
          </div>

          {(siteSettings?.registeredAddress || siteSettings?.tradeLicenseNo || siteSettings?.tinNumber) && (
            <div className="mb-6 space-y-1 text-center text-xs text-[#3d2a48] sm:text-left">
              {siteSettings?.legalName ? <p className="font-semibold text-[#201428]">{siteSettings.legalName}</p> : null}
              {siteSettings?.registeredAddress ? (
                <p className="whitespace-pre-line">{siteSettings.registeredAddress}</p>
              ) : null}
              <p>
                {siteSettings?.tradeLicenseNo ? <>Trade License: {siteSettings.tradeLicenseNo}</> : null}
                {siteSettings?.tradeLicenseNo && siteSettings?.tinNumber ? ' · ' : null}
                {siteSettings?.tinNumber ? <>TIN: {siteSettings.tinNumber}</> : null}
              </p>
            </div>
          )}

          <div className="border-t border-[#e4d4f0]" />

          <div
            className="flex flex-col items-center gap-3 py-5 text-center sm:flex-row sm:justify-between sm:text-left"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <p className="text-xs text-[#3d2a48]">
              &copy; {year} Blooming Buy &middot; Made in Bangladesh
            </p>
            <LanguageSelect variant="footer" className="justify-end" />
          </div>
        </div>
      </div>
    </footer>
  );
}
