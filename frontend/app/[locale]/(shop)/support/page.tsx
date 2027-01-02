import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import AppStoreBadges from '@/components/shared/AppStoreBadges';
import {
  MessageSquare, RefreshCcw, ShieldCheck, FileText,
  Clock, CheckCircle2, ChevronRight,
  Package, CreditCard, Truck, AlertCircle, Star,
} from 'lucide-react';

export default async function SupportPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  const { locale } = params;
  const t = await getTranslations({ locale, namespace: 'support' });

  return (
    <div className="container-tight py-10">

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <div
        className="relative mb-10 overflow-hidden rounded-[28px] border border-[#F2E4C6]/50 px-6 py-9 text-white shadow-[0_24px_60px_-18px_rgba(75,0,75,0.55)] md:px-12 md:py-11"
        style={{
          background: 'linear-gradient(108deg, #3A003A 0%, #750275 48%, #D9266E 100%)',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full opacity-25 blur-2xl"
          style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
        />
        <p className="relative text-xs font-extrabold uppercase tracking-[0.2em] text-[#FDE047]">Blooming Buy Support</p>
        <h1 className="relative mt-2 font-serif text-2xl font-extrabold tracking-tight text-white md:text-4xl">{t('title')}</h1>
        <p className="relative mt-2 max-w-lg text-sm text-[#FCE7F3]">{t('subtitle')}</p>
        <div className="relative mt-6 flex flex-wrap gap-3">
          <Link
            href={`/${locale}/tickets`}
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-[#4B004B] shadow-lg transition-all hover:-translate-y-0.5 hover:bg-[#FFF8EC]"
          >
            <MessageSquare className="h-4 w-4 text-[#D9266E]" />
            {t('openTicket')}
          </Link>
          <Link
            href={`/${locale}/returns`}
            className="inline-flex items-center gap-2 rounded-full border border-[#F2E4C6]/60 bg-white/15 px-6 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition-all hover:bg-white/25"
          >
            <RefreshCcw className="h-4 w-4 text-[#FDE047]" />
            {t('startReturn')}
          </Link>
        </div>
      </div>

      {/* ── Quick Links ───────────────────────────────────────────────── */}
      <section className="mb-10">
        <h2 className="mb-4 font-serif text-xl font-extrabold text-[#4B004B]">{t('helpTitle')}</h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {([
            { icon: Package,     color: 'text-amber-700',   bg: 'bg-amber-50 border border-amber-200',     titleKey: 'orderIssues',      subKey: 'orderIssuesSub',      href: `/${locale}/tickets` },
            { icon: RefreshCcw,  color: 'text-emerald-700', bg: 'bg-emerald-50 border border-emerald-200', titleKey: 'returnsRefunds',   subKey: 'returnsRefundsSub',   href: `/${locale}/returns` },
            { icon: CreditCard,  color: 'text-blue-700',    bg: 'bg-blue-50 border border-blue-200',       titleKey: 'paymentProblems',  subKey: 'paymentProblemsSub', href: `/${locale}/tickets` },
            { icon: Truck,       color: 'text-[#830283]',   bg: 'bg-[#FAF5FF] border border-[#E8D0F5]',   titleKey: 'deliveryTracking', subKey: 'deliveryTrackingSub',href: `/${locale}/account/orders` },
            { icon: Star,        color: 'text-[#D9266E]',   bg: 'bg-rose-50 border border-rose-200',       titleKey: 'accountPoints',    subKey: 'accountPointsSub',    href: `/${locale}/account` },
            { icon: ShieldCheck, color: 'text-[#9A742A]',   bg: 'bg-[#FFF8EC] border border-[#EED9B3]',   titleKey: 'warrantyClaims',   subKey: 'warrantyClaimsSub',   href: `/${locale}/tickets` },
          ] as const).map((item) => (
            <Link
              key={item.titleKey}
              href={item.href}
              className="flex items-start gap-3.5 rounded-2xl border border-[#EAD9BC] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(75,0,75,0.14)] transition-all hover:-translate-y-0.5 hover:border-[#830283]/45 hover:shadow-[0_14px_32px_-12px_rgba(131,2,131,0.22)]"
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.bg}`}>
                <item.icon className={`h-4.5 w-4.5 ${item.color}`} />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#4B004B]">{t(item.titleKey)}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#6B546B]">{t(item.subKey)}</p>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#9A742A]" />
            </Link>
          ))}
        </div>
      </section>

      {/* ── Dispute & Return Process ──────────────────────────────────── */}
      <section className="mb-10">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Dispute flow */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                <AlertCircle className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="font-bold text-foreground">{t('disputeProcess')}</h3>
                <p className="text-xs text-muted-foreground">{t('disputeProcessSub')}</p>
              </div>
            </div>
            <ol className="space-y-3">
              {([1,2,3,4] as const).map((step) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {step}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t(`disputeStep${step}Title` as Parameters<typeof t>[0])}</p>
                    <p className="text-xs text-muted-foreground">{t(`disputeStep${step}Sub` as Parameters<typeof t>[0])}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link
              href={`/${locale}/tickets`}
              className="mt-5 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold text-white shadow-md transition-all hover:brightness-110"
              style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
            >
              <MessageSquare className="h-4 w-4 text-[#FDE047]" />
              {t('openDisputeTicket')}
            </Link>
          </div>

          {/* Return flow */}
          <div className="rounded-2xl border border-[#EAD9BC] bg-white p-6 shadow-[0_10px_28px_-14px_rgba(75,0,75,0.14)]">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50">
                <RefreshCcw className="h-5 w-5 text-emerald-700" />
              </div>
              <div>
                <h3 className="font-bold text-[#4B004B]">{t('returnProcess')}</h3>
                <p className="text-xs text-[#6B546B]">{t('returnProcessSub')}</p>
              </div>
            </div>
            <ol className="space-y-3">
              {([1,2,3,4] as const).map((step) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-extrabold text-emerald-700 border border-emerald-200">
                    {step}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#2B0C2B]">{t(`returnStep${step}Title` as Parameters<typeof t>[0])}</p>
                    <p className="text-xs text-[#6B546B]">{t(`returnStep${step}Sub` as Parameters<typeof t>[0])}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Link
              href={`/${locale}/returns`}
              className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 py-3 text-sm font-extrabold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <RefreshCcw className="h-4 w-4" />
              {t('startReturnRequest')}
            </Link>
          </div>
        </div>
      </section>

      {/* ── Timelines ─────────────────────────────────────────────────── */}
      <section className="mb-10">
        <h2 className="mb-4 text-lg font-bold text-foreground">{t('timelinesTitle')}</h2>
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left font-bold">{t('colRequestType')}</th>
                <th className="px-5 py-3 text-left font-bold">{t('colInitialResponse')}</th>
                <th className="px-5 py-3 text-left font-bold">{t('colResolution')}</th>
              </tr>
            </thead>
            <tbody>
              {([1,2,3,4,5,6,7] as const).map((n) => (
                <tr key={n} className="border-t border-border/60 transition-colors hover:bg-muted/20">
                  <td className="px-5 py-3 font-medium text-foreground">{t(`row${n}Type` as Parameters<typeof t>[0])}</td>
                  <td className="px-5 py-3">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3 text-primary" />
                      {t(`row${n}Response` as Parameters<typeof t>[0])}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      {t(`row${n}Resolution` as Parameters<typeof t>[0])}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── FAQ ───────────────────────────────────────────────────────── */}
      <section className="mb-10">
        <h2 className="mb-4 text-lg font-bold text-foreground">{t('faqTitle')}</h2>
        <div className="space-y-3">
          {([1,2,3,4,5,6,7,8] as const).map((n) => (
            <div key={n} className="rounded-xl border border-border bg-card p-5 shadow-soft">
              <p className="font-semibold text-foreground">{t(`faq${n}q` as Parameters<typeof t>[0])}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t(`faq${n}a` as Parameters<typeof t>[0])}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Contact ───────────────────────────────────────────────────── */}
      <section>
        <h2 className="mb-4 text-lg font-bold text-foreground">{t('stillNeedHelp')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href={`/${locale}/tickets`}
            className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft transition-all hover:border-primary/20 hover:shadow-soft-md"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <MessageSquare className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-foreground">{t('supportTicketsTitle')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('supportTicketsDesc')}</p>
              <p className="mt-2 text-xs font-semibold text-primary">{t('openTicketCta')}</p>
            </div>
          </Link>
          <div className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <FileText className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="font-semibold text-foreground">{t('policyDocsTitle')}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t('policyDocsDesc')}</p>
              <Link href={`/${locale}/policies/returns`} className="mt-2 inline-block text-xs font-semibold text-primary">
                {t('readPoliciesCta')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Mobile App Download Banner ───────────────────────────────── */}
      <section className="mt-10">
        <AppStoreBadges
          titleEn="Faster Support & Live Alerts on the Blooming Buy App"
          titleBn="ব্লুমিং বাই অ্যাপে আরও দ্রুত সাপোর্ট ও লাইভ অ্যালার্ট"
          subtitleEn="Open tickets, chat live, track parcels & manage returns right from your phone."
          subtitleBn="ফোন থেকেই লাইভ চ্যাট, অর্ডার ট্র্যাকিং ও সহজ রিটার্ন আবেদন করুন।"
        />
      </section>

    </div>
  );
}
