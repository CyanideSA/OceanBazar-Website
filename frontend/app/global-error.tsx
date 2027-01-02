'use client';

import { useEffect } from 'react';
import { reportClientError } from '@/lib/reportClientError';
import { isChunkLoadError, reloadOnceForChunkError } from '@/lib/chunkLoadRecovery';

/**
 * Catches errors in the root layout. Light Warm Ivory Blooming Buy theme only.
 */
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (isChunkLoadError(error) && reloadOnceForChunkError(error.message)) return;
    reportClientError({
      digest: error.digest,
      message: error.message,
      stack: error.stack,
      snapshot: { boundary: 'global-error' },
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          fontFamily: 'system-ui, sans-serif',
          background: '#FAF8F4',
          color: '#381538',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          textAlign: 'center',
        }}
      >
        <img
          src="/ob-brand-logo.png?v=7"
          alt="Blooming Buy"
          width={200}
          height={94}
          style={{ height: 'auto', width: 'min(200px, 70vw)', objectFit: 'contain', marginBottom: '1.5rem' }}
        />
        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.5rem', fontWeight: 800, color: '#4B004B' }}>
          Something went wrong
        </h1>
        <p style={{ color: '#5E4863', maxWidth: '26rem', marginBottom: '0.35rem', lineHeight: 1.5 }}>
          Please try again or return to Blooming Buy Home.
        </p>
        <p
          lang="bn"
          style={{
            fontFamily: "'Noto Sans Bengali', system-ui, sans-serif",
            color: '#6B546B',
            maxWidth: '26rem',
            marginBottom: '1.5rem',
            lineHeight: 1.6,
          }}
        >
          কিছু ভুল হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন বা হোমে ফিরে যান।
        </p>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.removeItem('ob_chunk_reload_v2');
            } catch {
              /* ignore */
            }
            window.location.replace(`/en?_obcb=${Date.now()}`);
          }}
          style={{
            padding: '0.75rem 1.75rem',
            borderRadius: '999px',
            border: '1px solid #F2E4C6',
            background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)',
            color: '#FFFFFF',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Try again
        </button>
        {/* eslint-disable @next/next/no-html-link-for-pages */}
        <a href="/en" style={{ marginTop: '1.25rem', color: '#830283', fontSize: '0.9rem', fontWeight: 700 }}>
          Back to home (EN)
        </a>
        <a href="/bn" style={{ marginTop: '0.5rem', color: '#830283', fontSize: '0.9rem', fontWeight: 700 }}>
          হোমে ফিরুন (BN)
        </a>
        {/* eslint-enable @next/next/no-html-link-for-pages */}
      </body>
    </html>
  );
}
