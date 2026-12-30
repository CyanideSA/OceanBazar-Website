import type { Metadata, Viewport } from 'next';
import { Playfair_Display, Poppins, Hind_Siliguri } from 'next/font/google';
import MetaPixel from '@/components/analytics/MetaPixel';
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics';
import { GtmHeadScript, GtmNoscript } from '@/components/analytics/GtmSnippet';
import AdsSession from '@/components/analytics/AdsSession';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop';
const GA_MEASUREMENT_ID = (() => {
  const raw = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim();
  return /^G-[A-Z0-9]+$/.test(raw) ? raw : '';
})();
const META_PIXEL_ID = (() => {
  const raw = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();
  return /^\d{5,25}$/.test(raw) ? raw : '';
})();
const GSC_VERIFICATION = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '').trim();

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});
const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});
const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-bengali',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Blooming Buy — Quality & Integrity',
    template: '%s | Blooming Buy',
  },
  description:
    'Blooming Buy — Bangladesh’s trusted online shop for genuine skincare, Korean sheet masks, press-on nails, ornaments & hair care. Prices in Taka with nationwide Cash on Delivery.',
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  ...(GSC_VERIFICATION ? { verification: { google: GSC_VERIFICATION } } : {}),
  icons: {
    icon: [
      { url: '/brand/storefront-app-icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/brand/blooming-buy-logo-square.png', type: 'image/png', sizes: '1200x1200' },
      { url: '/brand/favicon.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [{ url: '/brand/apple-touch-icon.png', sizes: '180x180' }],
  },
  other: {
    thumbnail: `${SITE_URL}/brand/blooming-buy-logo-square.png`,
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'Blooming Buy',
    title: 'Blooming Buy — Quality & Integrity',
    description:
      'Genuine skincare, sheet masks, press-on nails, ornaments & hair care delivered across Bangladesh. Quality & Integrity.',
    images: [
      { url: '/brand/og-image.png', width: 1200, height: 630, alt: 'Blooming Buy — Quality & Integrity' },
      { url: '/brand/blooming-buy-logo-square.png', width: 1200, height: 1200, alt: 'Blooming Buy Logo' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Blooming Buy — Quality & Integrity',
    description: 'Genuine skincare, sheet masks, press-on nails, ornaments & hair care delivered across Bangladesh.',
    images: ['/brand/og-image.png'],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf7fb' },
    { media: '(prefers-color-scheme: dark)', color: '#140a1c' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

// Real runtime crashes only — no debug-session beacons.
const EARLY_ERROR_CAPTURE = `(function(){
  try {
    var sent = 0;
    function beacon(kind, msg, extra){
      if (sent >= 4) return; sent++;
      try {
        var body = JSON.stringify({
          message: String(msg || kind).slice(0, 300),
          url: location.href,
          userAgent: navigator.userAgent,
          snapshot: { kind: kind, extra: extra || null }
        });
        if (navigator.sendBeacon) { navigator.sendBeacon('/api/client-errors', new Blob([body],{type:'application/json'})); return; }
        var x = new XMLHttpRequest(); x.open('POST','/api/client-errors',true);
        x.setRequestHeader('Content-Type','application/json'); x.send(body);
      } catch(e){}
    }
    window.addEventListener('error', function(ev){
      var t = ev && ev.target;
      if (t && (t.tagName==='SCRIPT'||t.tagName==='LINK')) return;
      beacon('window-error', (ev&&ev.message)||'window error', {
        file: String((ev&&ev.filename)||'').slice(0,140),
        line: (ev&&ev.lineno)||null
      });
    });
    window.addEventListener('unhandledrejection', function(ev){
      var r = ev && ev.reason;
      beacon('unhandledrejection', (r&&r.message)||r||'unhandledrejection', {
        stack: String((r&&r.stack)||'').slice(0,400)
      });
    });
  } catch(e){}
})();`;

/**
 * ES5: only auto-send truly old iOS (≤15) to Lite — same rule as nginx.
 * Never use deviceMemory / hardwareConcurrency: Safari on modern iPhones
 * (incl. 14 Pro Max) under-reports cores as ≤4 and was false-positive redirecting.
 */
const LITE_DEVICE_HINT = `(function(){
  try {
    if (/[?&]ob_view=full(?:&|$)/.test(location.search)) return;
    var m = document.cookie.match(/(?:^|; )ob_view=([^;]*)/);
    var view = m ? decodeURIComponent(m[1]) : '';
    if (view === 'full') return;
    var ua = navigator.userAgent || '';
    var oldIos = /iP(hone|od|ad).*OS (1[0-5])_/.test(ua);
    var mem = navigator.deviceMemory;
    if (!oldIos) return;
    // Account and order pages exist only on the full site; the lite build 404s on
    // them, so never divert those routes to lite.
    if (/\\/(en|bn)\\/(account|orders)(\\/|$)/.test(location.pathname)) return;
    var lite = ${JSON.stringify(
      (process.env.NEXT_PUBLIC_LITE_SITE_URL || 'https://oceanbazar.com.bd/lite').replace(/\/$/, ''),
    )};
    var next = location.pathname + location.search + location.hash;
    location.replace(lite + '/prefer?view=lite&next=' + encodeURIComponent(next || '/bn'));
  } catch (e) {}
})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning className={`${poppins.variable} ${playfair.variable} ${hindSiliguri.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{localStorage.removeItem('theme');document.documentElement.classList.remove('dark');document.documentElement.style.colorScheme='light';}catch(e){}`,
          }}
        />
        <GtmHeadScript />
        {GA_MEASUREMENT_ID ? (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`}
            />
            <script
              id="ga4-gtag-init"
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: true });`,
              }}
            />
          </>
        ) : null}
        {META_PIXEL_ID ? (
          <script
            id="meta-pixel-head"
            dangerouslySetInnerHTML={{
              __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');window.__bbMetaPixelIds=window.__bbMetaPixelIds||{};window.__bbMetaPixelIds[${JSON.stringify(META_PIXEL_ID)}]=true;fbq('init',${JSON.stringify(META_PIXEL_ID)});fbq('track','PageView');`,
            }}
          />
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: LITE_DEVICE_HINT }} />
        {/* #region agent log */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_ERROR_CAPTURE }} />
        {/* #endregion */}
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased" suppressHydrationWarning>
        <GtmNoscript />
        {children}
        <AdsSession />
        <GoogleAnalytics />
        <MetaPixel />
      </body>
    </html>
  );
}
