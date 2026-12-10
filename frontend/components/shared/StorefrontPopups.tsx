'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import { storefrontApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

export type CrmStorefrontPopup = {
  id: string;
  enabled?: boolean;
  type?: string;
  title?: string;
  body?: string;
  imageUrl?: string;
  buttonLabel?: string;
  buttonAction?: 'link' | 'close' | string;
  buttonUrl?: string;
  buttonCloseMessage?: string;
  sortOrder?: number;
  showToLoggedIn?: boolean;
  dismissHours?: number;
  delayMs?: number;
};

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
  const [queue, setQueue] = useState<CrmStorefrontPopup[]>([]);
  const [active, setActive] = useState<CrmStorefrontPopup | null>(null);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_E2E_DISABLE_POPUPS === '1') return;
    if (typeof window !== 'undefined' && window.localStorage.getItem('ob_e2e_disable_popups') === '1') {
      return;
    }

    let cancelled = false;
    storefrontApi
      .settings()
      .then((r) => {
        if (cancelled) return;
        const raw = (r.data as { storefrontPopups?: CrmStorefrontPopup[] })?.storefrontPopups;
        const list = Array.isArray(raw) ? raw : [];
        const filtered = list
          .filter((p) => p && p.enabled !== false && p.id)
          .filter((p) => !isDismissed(p))
          .filter((p) => {
            if (!isAuthenticated) return true;
            if (p.type === 'welcome') return false;
            if (p.showToLoggedIn === false) return false;
            return true;
          })
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        setQueue(filtered);
      })
      .catch(() => {
        if (!cancelled) setQueue([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!queue.length) {
      setActive(null);
      return;
    }
    const delay = Math.max(0, Number(queue[0].delayMs) || 1200);
    const t = window.setTimeout(() => setActive(queue[0]), delay);
    return () => window.clearTimeout(t);
  }, [queue]);

  const cta = useMemo(() => {
    if (!active) return null;
    const isLink = active.buttonAction === 'link';
    const label = isLink
      ? active.buttonLabel || 'Continue'
      : active.buttonCloseMessage || active.buttonLabel || 'Close';
    const href = active.buttonUrl || `/${locale}/products`;
    return { isLink, label, href };
  }, [active, locale]);

  function dismiss() {
    if (!active) return;
    localStorage.setItem(dismissKey(active.id), String(Date.now()));
    const rest = queue.filter((p) => p.id !== active.id);
    setActive(null);
    setQueue(rest);
  }

  if (!active) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={dismiss}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={active.title || 'Announcement'}
        className={cn(
          'fixed left-1/2 top-1/2 z-[101] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-primary/20 bg-background shadow-2xl',
          'animate-in fade-in zoom-in-95 duration-300 ease-out',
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

        {active.imageUrl ? (
          <div className="relative bg-card">
            <Image
              src={active.imageUrl}
              alt={active.title || ''}
              width={1024}
              height={576}
              priority
              unoptimized
              className="h-auto w-full object-contain"
            />
          </div>
        ) : null}

        <div className="space-y-4 px-6 py-5">
          {active.title ? (
            <h2 className="font-display text-center text-xl font-bold text-foreground">{active.title}</h2>
          ) : null}
          {active.body ? (
            <p className="text-center text-sm text-muted-foreground whitespace-pre-line">{active.body}</p>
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
    </>
  );
}
