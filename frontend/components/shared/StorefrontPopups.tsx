'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useStorefrontSettings } from '@/lib/useStorefrontSettings';

export type CrmStorefrontPopup = {
  id: string;
  enabled?: boolean;
  type?: string;
  title?: string;
  body?: string;
  imageUrl?: string;
  buttonLabel?: string;
  titleBn?: string;
  bodyBn?: string;
  buttonLabelBn?: string;
  buttonAction?: 'link' | 'close' | string;
  buttonUrl?: string;
  buttonCloseMessage?: string;
  couponCode?: string;
  startsAt?: string;
  endsAt?: string;
  sortOrder?: number;
  showToLoggedIn?: boolean;
  dismissHours?: number;
  delayMs?: number;
};

function popupInWindow(p: CrmStorefrontPopup, now = Date.now()) {
  if (p.startsAt) {
    const start = Date.parse(p.startsAt);
    if (Number.isFinite(start) && now < start) return false;
  }
  if (p.endsAt) {
    const end = Date.parse(p.endsAt);
    if (Number.isFinite(end) && now > end) return false;
  }
  return true;
}

function localizedPopup(p: CrmStorefrontPopup, locale: string): CrmStorefrontPopup {
  if (locale !== 'bn') return p;
  return {
    ...p,
    title: p.titleBn?.trim() || p.title,
    body: p.bodyBn?.trim() || p.body,
    buttonLabel: p.buttonLabelBn?.trim() || p.buttonLabel,
  };
}

function dismissKey(id: string) {
  return `ob_popup_dismissed_${id}`;
}

function isDismissed(p: CrmStorefrontPopup) {
  const raw = localStorage.getItem(dismissKey(p.id));
  if (!raw) return false;
  const hours = Number(p.dismissHours != null ? p.dismissHours : 24);
  if (!Number.isFinite(hours) || hours <= 0) return true;
  return Date.now() - Number(raw) < hours * 3600000;
}

export default function StorefrontPopups() {
  const locale = useLocale();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { settings } = useStorefrontSettings();
  const [queue, setQueue] = useState<CrmStorefrontPopup[]>([]);
  const [active, setActive] = useState<CrmStorefrontPopup | null>(null);

  const rawPopups = (settings as { storefrontPopups?: CrmStorefrontPopup[] })?.storefrontPopups;

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_E2E_DISABLE_POPUPS === '1') return;
    if (typeof window !== 'undefined' && window.localStorage.getItem('ob_e2e_disable_popups') === '1') {
      return;
    }

    const list = Array.isArray(rawPopups) ? rawPopups : [];
    const filtered = list
      .filter((p) => p && p.enabled !== false && p.id)
      .filter((p) => popupInWindow(p))
      .filter((p) => !isDismissed(p))
      .filter((p) => {
        if (!isAuthenticated) return true;
        if (p.type === 'welcome') return false;
        if (p.showToLoggedIn === false) return false;
        return true;
      })
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    setQueue((prev) =>
      prev.length === filtered.length && prev.every((item, idx) => item.id === filtered[idx].id)
        ? prev
        : filtered,
    );
  }, [isAuthenticated, rawPopups]);

  useEffect(() => {
    if (!queue.length) {
      setActive(null);
      return;
    }
    const delay = Math.max(0, Number(queue[0].delayMs) || 1200);
    const t = window.setTimeout(() => setActive(queue[0]), delay);
    return () => window.clearTimeout(t);
  }, [queue]);

  const shown = active ? localizedPopup(active, locale) : null;

  const cta = useMemo(() => {
    if (!shown) return null;
    const isLink = shown.buttonAction === 'link';
    const label = isLink
      ? shown.buttonLabel || 'Continue'
      : shown.buttonCloseMessage || shown.buttonLabel || 'Close';
    const href = shown.buttonUrl || `/${locale}/products`;
    return { isLink, label, href };
  }, [shown, locale]);

  function dismiss() {
    if (!active) return;
    localStorage.setItem(dismissKey(active.id), String(Date.now()));
    const rest = queue.filter((p) => p.id !== active.id);
    setActive(null);
    setQueue(rest);
  }

  if (!active || !shown) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        onClick={dismiss}
        aria-label="Close announcement"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={shown.title || 'Announcement'}
        className={cn(
          'relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-primary/20 bg-background shadow-2xl',
        )}
      >
        <button
          type="button"
          onClick={dismiss}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        {shown.imageUrl ? (
          <div className="relative bg-card">
            <img src={shown.imageUrl} alt={shown.title || ''} className="h-auto max-h-[50vh] w-full object-contain" />
          </div>
        ) : null}

        <div className="space-y-4 px-6 py-5">
          {shown.title ? (
            <h2 className="font-display text-center text-xl font-bold text-foreground">{shown.title}</h2>
          ) : null}
          {shown.body ? (
            <p className="text-center text-sm text-muted-foreground whitespace-pre-line">{shown.body}</p>
          ) : null}
          {shown.couponCode ? (
            <p className="text-center text-sm">
              <span className="text-muted-foreground">{locale === 'bn' ? 'কুপন ' : 'Code '}</span>
              <span className="font-mono font-bold tracking-wide text-foreground">{shown.couponCode}</span>
            </p>
          ) : null}

          {cta?.isLink ? (
            <Link
              href={cta.href}
              onClick={dismiss}
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 text-sm font-bold text-primary-foreground',
                'shadow-soft transition-all hover:brightness-110 active:scale-[0.98]',
              )}
            >
              {cta.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={dismiss}
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3.5 text-sm font-bold text-primary-foreground',
                'shadow-soft transition-all hover:brightness-110 active:scale-[0.98]',
              )}
            >
              {cta?.label || 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
