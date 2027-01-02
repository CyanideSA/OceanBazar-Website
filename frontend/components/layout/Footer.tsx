'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { newsletterApi } from '@/lib/api';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSelect from '@/components/shared/LanguageSelect';
import Logo from '@/components/shared/Logo';
import LiveChatLink from '@/components/chat/LiveChatLink';
import { ThreadsIcon } from '@/components/shared/ThreadsIcon';
import AppStoreBadges from '@/components/shared/AppStoreBadges';
import type { StorefrontPublicSettings } from '@/lib/fetchStorefrontCatalog';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';
import {
  Facebook,
  Twitter,
  Instagram,
  Youtube,
  Mail,
  Phone,
  Sparkles,
  MessageCircle,
  ArrowUpRight,
} from 'lucide-react';

/**
 * Footer is intentionally free of framer-motion opacity:0 / whileInView gates.
 * Links must remain visible in plain SSR HTML.
 */
export default function Footer({ initialSettings }: { initialSettings?: StorefrontPublicSettings }) {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const t = useTranslations('footer');
  const tPolicy = useTranslations('policies');
  const tNav = useTranslations('nav');
  const year = new Date().getFullYear();
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterState, setNewsletterState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

  const { settings: siteSettings } = useStorefrontSettings(initialSettings);

  const supportEmail = String(siteSettings?.supportEmail || '').trim();
  const supportPhone = String(siteSettings?.supportPhone || '').trim();

  const socialLinks = useMemo(() => {
    const items: Array<{ icon: typeof Facebook | typeof ThreadsIcon; href: string; label: string; style: React.CSSProperties; iconClass?: string }> = [
      {
        icon: Facebook,
        href: siteSettings?.facebookUrl || '',
        label: 'Facebook',
        style: { background: 'linear-gradient(135deg, #1877F2 0%, #0C5DC7 100%)', color: '#FFFFFF', borderColor: '#60A5FA' },
      },
      {
        icon: Instagram,
        href: siteSettings?.instagramUrl || '',
        label: 'Instagram',
        style: { background: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 52%, #8134AF 100%)', color: '#FFFFFF', borderColor: '#F9A8D4' },
      },
      {
        icon: Youtube,
        href: siteSettings?.youtubeUrl || '',
        label: 'YouTube',
        style: { background: 'linear-gradient(135deg, #FF0000 0%, #CC0000 100%)', color: '#FFFFFF', borderColor: '#FCA5A5' },
      },
      {
        icon: ThreadsIcon,
        href: siteSettings?.threadsUrl || '',
        label: 'Threads',
        style: { background: 'linear-gradient(135deg, #27272A 0%, #09090B 100%)', color: '#FFFFFF', borderColor: '#71717A' },
      },
      {
        icon: Twitter,
        href: siteSettings?.twitterUrl || '',
        label: 'Twitter',
        style: { background: 'linear-gradient(135deg, #1DA1F2 0%, #0284C7 100%)', color: '#FFFFFF', borderColor: '#7DD3FC' },
      },
    ];
    if (supportEmail) {
      items.push({
        icon: Mail,
        href: `mailto:${supportEmail}`,
        label: 'Email',
        style: { background: 'linear-gradient(135deg, #4B004B 0%, #830283 55%, #D9266E 100%)', color: '#FDE047', borderColor: '#E5D3B3' },
      });
    }
    return items.filter((s) => s.href && s.href !== '#');
  }, [siteSettings, supportEmail]);

  return (
    <footer
      className="relative overflow-hidden border-t border-[#e5d5bc] bg-gradient-to-b from-[#fbf9f7] via-[#faf6f2] to-[#f6efe8] text-[#201428] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] print:hidden"
      data-ob-footer="visible"
    >
      <style>{`
        @keyframes bbBlogLinkGlow {
          0%, 100% {
            box-shadow: 0 0 0 1px rgba(201, 168, 106, 0.55), 0 0 14px rgba(217, 38, 110, 0.28);
          }
          50% {
            box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.85), 0 0 22px rgba(131, 2, 131, 0.45);
          }
        }
        .bb-blog-glow-pill {
          animation: bbBlogLinkGlow 2.4s ease-in-out infinite;
        }
      `}</style>

      <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#830283]/45 to-transparent" />

      <div className="relative z-10">
        <div className="w-full px-4 sm:px-6 lg:px-[0.5in]">
          {/* Mobile: Brand centered full width (col-span-2), then Shop (left) + Account (right) on row 1, Legal Notices & Support below Shop (left) on row 2.
              Desktop (lg): 4 columns cleanly side by side. */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-9 pt-12 pb-10 sm:gap-x-8 lg:grid-cols-4 lg:pt-16 lg:pb-12">
            {/* Brand Block — Centered on Mobile, Left-Aligned on Desktop */}
            <div className="col-span-2 flex min-w-0 flex-col items-center text-center lg:col-span-1 lg:items-start lg:text-left">
              <div className="mb-3.5 w-full max-w-[15.5rem] rounded-2xl border border-[#EFE1C6] bg-white/90 px-3.5 py-2.5 shadow-[0_10px_28px_-14px_rgba(75,0,75,0.20)] sm:max-w-[17rem]">
                <div className="flex justify-center lg:justify-start">
                  <Logo
                    width={300}
                    height={110}
                    interaction="footer"
                    showTagline
                  />
                </div>
              </div>

              <p className="max-w-sm text-sm leading-relaxed text-[#3d2a48] text-pretty lg:max-w-xs">
                {t('tagline')}
              </p>

              {/* Premium Social Icons + Contact Us Button */}
              <div
                className="mt-4 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start"
                data-ob-footer-socials={String(socialLinks.length)}
              >
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target={social.href.startsWith('mailto:') ? undefined : '_blank'}
                    rel={social.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                    className="group flex h-11 w-11 items-center justify-center rounded-full border shadow-[0_8px_18px_-6px_rgba(30,19,38,0.35)] ring-2 ring-white/85 transition-all duration-200 hover:-translate-y-1 hover:scale-105 hover:brightness-110"
                    style={social.style}
                    aria-label={social.label}
                    title={social.label}
                  >
                    <social.icon className="h-[19px] w-[19px] transition-transform duration-200 group-hover:scale-110" strokeWidth={2.2} />
                  </a>
                ))}
              </div>

              {/* Premium Contact Us CTA + Luxury Mail Pill */}
              <div className="mt-3.5 flex flex-col items-center gap-2.5 lg:items-start">
                <Link
                  href={`/${locale}/contact`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#F2E4C6]/60 px-5 py-2.5 text-xs font-extrabold tracking-wide text-white shadow-[0_10px_24px_-8px_rgba(131,2,131,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110"
                  style={{
                    background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #C2185B 100%)',
                  }}
                >
                  <MessageCircle className="h-4 w-4 text-[#FDE047]" />
                  <span>{t('contactUs')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-90" />
                </Link>

                {(supportEmail || supportPhone) && (
                  <div className="flex flex-col items-center gap-1.5 lg:items-start">
                    {supportEmail ? (
                      <a
                        href={`mailto:${supportEmail}`}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#E5D3B3] bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#4B004B] shadow-sm transition hover:border-[#830283] hover:bg-[#FAF5FF]"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#4B004B] to-[#C2185B] text-[#FDE047]">
                          <Mail className="h-3.5 w-3.5" />
                        </span>
                        <span>{supportEmail}</span>
                      </a>
                    ) : null}
                    {supportPhone ? (
                      <a
                        href={`tel:${supportPhone.replace(/\s/g, '')}`}
                        className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[#E5D3B3] bg-white/95 px-3.5 py-1 text-xs font-bold text-[#4B004B] shadow-sm transition hover:border-[#830283]"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FAF5FF] text-[#4B004B]">
                          <Phone className="h-3.5 w-3.5" />
                        </span>
                        <span>{supportPhone}</span>
                      </a>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            {/* Shop Section (Left on Mobile Row 1) — Glowing Blooming Blog at the very end */}
            <div className="min-w-0">
              <h4 className="mb-3.5 text-xs font-extrabold uppercase tracking-wider text-[#4B004B]">
                {t('shopSection')}
              </h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/products`} className="block py-1 transition-colors hover:text-[#830283]">{t('allProducts')}</Link></li>
                <li><Link href={`/${locale}/products/featured`} className="block py-1 transition-colors hover:text-[#830283]">{t('featured')}</Link></li>
                <li><Link href={`/${locale}/products/top-trending`} className="block py-1 transition-colors hover:text-[#830283]">{t('topTrending')}</Link></li>
                <li><Link href={`/${locale}/products/most-sold`} className="block py-1 transition-colors hover:text-[#830283]">{t('mostSold')}</Link></li>
                <li><Link href={`/${locale}/products/best-rated`} className="block py-1 transition-colors hover:text-[#830283]">{t('bestRated')}</Link></li>
                <li className="pt-1.5">
                  <Link
                    href={`/${locale}/blog`}
                    className="bb-blog-glow-pill inline-flex items-center gap-1.5 rounded-full border border-[#D9A74A] bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#C2185B] px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:scale-[1.03]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#FDE047]" />
                    <span>{t('bloomingBlog')}</span>
                  </Link>
                </li>
              </ul>
            </div>

            {/* Account Section (Right on Mobile Row 1) */}
            <div className="min-w-0">
              <h4 className="mb-3.5 text-xs font-extrabold uppercase tracking-wider text-[#4B004B]">
                {tNav('account')}
              </h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/account`} className="block py-1 transition-colors hover:text-[#830283]">{t('myAccount')}</Link></li>
                <li><Link href={`/${locale}/account/orders`} className="block py-1 transition-colors hover:text-[#830283]">{t('myOrders')}</Link></li>
                <li><Link href={`/${locale}/order-tracking`} className="block py-1 transition-colors hover:text-[#830283]">{isBn ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}</Link></li>
                <li><Link href={`/${locale}/account/points`} className="block py-1 transition-colors hover:text-[#830283]">{t('obPoints')}</Link></li>
                <li><Link href={`/${locale}/returns`} className="block py-1 transition-colors hover:text-[#830283]">{t('returnsRefunds')}</Link></li>
                <li><LiveChatLink href={`/${locale}/chat`} className="block w-full py-1 text-left transition-colors hover:text-[#830283]">{tNav('chat')}</LiveChatLink></li>
              </ul>
            </div>

            {/* Legal Notices & Support Section (Below Shop on Left Side on Mobile Row 2) */}
            <div className="min-w-0">
              <h4 className="mb-3.5 text-xs font-extrabold uppercase tracking-wider text-[#4B004B]">
                {t('business')}
              </h4>
              <ul className="space-y-1.5 text-sm text-[#3d2a48]">
                <li><Link href={`/${locale}/support`} className="block py-1 transition-colors hover:text-[#830283]">{t('supportCenter')}</Link></li>
                <li><Link href={`/${locale}/download`} className="block py-1 font-bold text-[#830283] transition-colors hover:text-[#4B004B]">{isBn ? 'মোবাইল অ্যাপ ডাউনলোড' : 'Download Mobile App'}</Link></li>
                <li><Link href={`/${locale}/tickets`} className="block py-1 transition-colors hover:text-[#830283]">{t('supportTickets')}</Link></li>
                <li><Link href={`/${locale}/marketing`} className="block py-1 transition-colors hover:text-[#830283]">{t('whyOceanBazar')}</Link></li>
                <li><Link href={`/${locale}/business-inquiries`} className="block py-1 transition-colors hover:text-[#830283]">{t('businessInquiries')}</Link></li>
                <li><Link href={`/${locale}/policies/privacy`} className="block py-1 transition-colors hover:text-[#830283]">{tPolicy('privacyPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/returns`} className="block py-1 transition-colors hover:text-[#830283]">{tPolicy('returnPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/refunds`} className="block py-1 transition-colors hover:text-[#830283]">{tPolicy('refundPolicy')}</Link></li>
                <li><Link href={`/${locale}/policies/terms`} className="block py-1 transition-colors hover:text-[#830283]">{tPolicy('termsConditions')}</Link></li>
                <li><Link href={`/${locale}/policies/shipping`} className="block py-1 transition-colors hover:text-[#830283]">{tPolicy('shippingPolicy')}</Link></li>
              </ul>
            </div>
          </div>

          {/* Colorful Brand Payment Method Badges */}
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start" aria-label={t('payWith')}>
            {/* Cash on Delivery (Active) */}
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/70 px-3.5 py-1.5 text-xs font-extrabold text-emerald-900 shadow-sm">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="6" width="20" height="12" rx="2" />
                  <circle cx="12" cy="12" r="2.5" />
                  <path d="M6 12h.01M18 12h.01" />
                </svg>
              </span>
              <span>Cash on Delivery</span>
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">Active</span>
            </span>

            {/* bKash */}
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F9A8D4] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#9D174D] shadow-sm">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E2136E] text-white shadow-sm">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M4 5.5L13.5 11.2L11.1 19L4 5.5ZM14.6 10.6L20.5 6.8L16.5 14.5L14.6 10.6ZM12.3 19L16 15.1L14.2 11.5L12.3 19Z" />
                </svg>
              </span>
              <span>bKash</span>
              <span className="rounded-full bg-[#FDF2F8] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#BE185D]">Soon</span>
            </span>

            {/* Nagad */}
            <span className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#9A3412] shadow-sm">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-white shadow-sm"
                style={{ background: 'linear-gradient(135deg, #F7941D 0%, #ED1C24 100%)' }}
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M12.8 2.5C15.5 6 19 8.8 19 13.5C19 17.6 15.9 21 12 21C8.1 21 5 17.6 5 13.5C5 10.5 6.8 8.3 8.5 6.8C8.3 8.8 9.2 10.2 10.5 10.8C9.8 8.1 10.8 4.8 12.8 2.5Z" />
                </svg>
              </span>
              <span>Nagad</span>
              <span className="rounded-full bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#C2410C]">Soon</span>
            </span>

            {/* Visa & Mastercard Cards */}
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#1E3A8A] shadow-sm">
              <span className="flex h-6 items-center justify-center rounded-full bg-gradient-to-r from-[#1A1F71] to-[#2563EB] px-1.5 shadow-sm">
                <svg className="h-3.5 w-6" viewBox="0 0 36 20" fill="none" aria-hidden>
                  <circle cx="13" cy="10" r="6.5" fill="#EB001B" />
                  <circle cx="23" cy="10" r="6.5" fill="#F79E1B" fillOpacity="0.92" />
                </svg>
              </span>
              <span>Visa · Mastercard</span>
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#3730A3]">Soon</span>
            </span>
          </div>

          {/* Mobile App Download Badges (App Store & Google Play — configurable in Admin CRM Settings) */}
          <AppStoreBadges
            className="mb-6"
            androidHref={siteSettings?.appDownload?.storefrontAndroidUrl}
            iosHref={siteSettings?.appDownload?.storefrontIosUrl}
          />

          <div className="mb-8 rounded-2xl border border-[#E5D3B3] bg-white/95 p-4 shadow-[0_12px_30px_-14px_rgba(75,0,75,0.16)] sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="text-sm font-extrabold text-[#4B004B]">{isBn ? 'নিউজলেটার' : 'Newsletter'}</p>
                <p className="mt-1 text-xs text-[#5E4863]">
                  {isBn
                    ? 'ফ্ল্যাশ সেল, রিস্টক অ্যালার্ট ও এক্সক্লুসিভ অফার সবার আগে পান।'
                    : 'Get flash sales, restock alerts, and curated picks first.'}
                </p>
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
                <div className="flex flex-1 items-center gap-2 rounded-full border border-[#DFC79E] bg-[#FAF8F4] px-4 focus-within:border-[#830283] focus-within:bg-white">
                  <Mail className="h-4 w-4 text-[#830283]" />
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    required
                    placeholder="your@email.com"
                    className="h-11 w-full bg-transparent text-sm text-[#201428] placeholder:text-[#6E5A7A] outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={newsletterState === 'loading'}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#F2E4C6]/65 px-6 text-sm font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(131,2,131,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                  style={{
                    background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #C2185B 100%)',
                  }}
                >
                  {newsletterState === 'loading' ? (isBn ? 'যুক্ত হচ্ছে…' : 'Joining…') : (isBn ? 'সাবস্ক্রাইব' : 'Subscribe')}
                </button>
              </form>
            </div>
            {newsletterState === 'done' && (
              <p className="mt-2 text-xs font-bold text-[#047857]">
                {isBn ? 'সফলভাবে সাবস্ক্রাইব হয়েছে!' : 'Subscribed successfully.'}
              </p>
            )}
            {newsletterState === 'error' && (
              <p className="mt-2 text-xs font-bold text-[#be123c]">
                {isBn ? 'এই মুহূর্তে সাবস্ক্রাইব করা যায়নি।' : 'Could not subscribe right now.'}
              </p>
            )}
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

          <div className="flex flex-col items-center gap-3 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] text-center sm:flex-row sm:justify-between sm:text-left md:pb-5">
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
