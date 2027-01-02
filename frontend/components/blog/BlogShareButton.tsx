'use client';

import { useState } from 'react';
import { Check, Link2, Share2 } from 'lucide-react';

export default function BlogShareButton({ title, locale }: { title: string; locale: string }) {
  const isBn = locale === 'bn';
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (!url) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // user cancelled or unsupported — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch { /* ignore */ }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#DFD2BA] bg-white px-4 py-2 text-xs font-bold text-[#4B004B] transition hover:border-[#830283] hover:text-[#830283]"
    >
      {copied ? <Check className="h-4 w-4 text-[#047857]" /> : <Share2 className="h-4 w-4" />}
      <span>{copied ? (isBn ? 'লিংক কপি হয়েছে' : 'Link copied') : isBn ? 'শেয়ার / লিংক কপি' : 'Share / Copy Link'}</span>
    </button>
  );
}
