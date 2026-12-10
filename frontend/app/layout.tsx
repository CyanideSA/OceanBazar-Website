import type { Metadata, Viewport } from 'next';
import { Playfair_Display, Poppins, Hind_Siliguri } from 'next/font/google';
import MetaPixel from '@/components/analytics/MetaPixel';
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics';
import { GtmHeadScript, GtmNoscript } from '@/components/analytics/GtmSnippet';
import AdsSession from '@/components/analytics/AdsSession';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://oceanbazar.com';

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
    'Blooming Buy is a Bangladesh shop for genuine personal and household goods — press-on nails, women’s tops, and Korean sheet masks. Prices in Taka. Quality & Integrity.',
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  icons: {
    icon: [
      { url: '/brand/favicon.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [{ url: '/brand/apple-touch-icon.png', sizes: '180x180' }],
  },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'Blooming Buy',
    title: 'Blooming Buy — Quality & Integrity',
    description: 'Genuine personal and household goods, delivered across Bangladesh. Quality & Integrity.',
    images: [{ url: '/brand/og-image.png', width: 1200, height: 630, alt: 'Blooming Buy' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Blooming Buy',
    description: 'Quality & Integrity. Personal and household goods in Bangladesh.',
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

// #region agent log
// Early (pre-hydration) global error capture for debug session 078c95.
// Runs before any chunk so it catches the real exception that blocks hydration
// on old devices. ES5-only for old WebKit. Beacons to prod /api/client-errors.
const EARLY_ERROR_CAPTURE = `(function(){
  try {
    var sent = 0;
    function beacon(hyp, msg, extra){
      if (sent >= 6) return; sent++;
      try {
        var snap = { sessionId:'078c95', runId:'early-capture', hypothesisId:hyp,
          location:'layout.tsx:early', message:msg,
          data: { ua:(navigator.userAgent||'').slice(0,180), href:location.href,
            path:location.pathname, chunks: (function(){ try {
              var s=document.querySelectorAll('script[src*="_next/static/chunks/"]'); var a=[];
              for (var i=0;i<s.length && a.length<6;i++){ var m=(s[i].src||'').split('/chunks/')[1]; if(m)a.push(m); }
              return a; } catch(e){ return null; } })(),
            online: (navigator.onLine!==undefined?navigator.onLine:null),
            conn: (navigator.connection&&navigator.connection.effectiveType)||null,
            extra: extra||null }, timestamp: Date.now() };
        var body = JSON.stringify({ message:'[debug-078c95] '+msg, url:location.href,
          userAgent:navigator.userAgent, snapshot:snap });
        if (navigator.sendBeacon) { navigator.sendBeacon('/api/client-errors', new Blob([body],{type:'application/json'})); return; }
        var x = new XMLHttpRequest(); x.open('POST','/api/client-errors',true);
        x.setRequestHeader('Content-Type','application/json'); x.send(body);
      } catch(e){}
    }
    window.addEventListener('error', function(ev){
      var t = ev && ev.target;
      if (t && (t.tagName==='SCRIPT'||t.tagName==='LINK')) {
        beacon('H14','resource load error',{ src:(t.src||t.href||'').slice(0,160), tag:t.tagName });
      } else {
        beacon('H13','window error',{ msg:String((ev&&ev.message)||'').slice(0,220),
          file:String((ev&&ev.filename)||'').slice(0,140), line:(ev&&ev.lineno)||null, col:(ev&&ev.colno)||null,
          stack:String((ev&&ev.error&&ev.error.stack)||'').slice(0,400) });
      }
    }, true);
    window.addEventListener('unhandledrejection', function(ev){
      var r = ev && ev.reason;
      beacon('H13','unhandledrejection',{ msg:String((r&&r.message)||r||'').slice(0,220),
        stack:String((r&&r.stack)||'').slice(0,400) });
    });
    window.addEventListener('pageshow', function(ev){
      if (ev && ev.persisted) beacon('H15','bfcache restore (persisted)',{});
    });
    // Hydration watchdog: if the shop shell never marks itself hydrated, report it.
    setTimeout(function(){
      if (!window.__ob_hydrated) beacon('H16','no-hydration after 8s',{});
    }, 8000);
  } catch(e){}
})();`;
// #endregion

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
    var cores = navigator.hardwareConcurrency;
    // #region agent log
    try {
      var snap = { sessionId:'078c95', runId:'lite-redirect-fix', hypothesisId:'H2',
        location:'layout.tsx:LITE_DEVICE_HINT', message:'device hint evaluate',
        data:{ view: view || null, oldIos: oldIos, mem: (typeof mem==='number'?mem:null),
          cores: (typeof cores==='number'?cores:null), willRedirect: !!oldIos,
          ua: ua.slice(0,140) }, timestamp: Date.now() };
      var body = JSON.stringify({ message:'[debug-078c95] device hint evaluate',
        url: location.href, userAgent: ua, snapshot: snap });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/client-errors', new Blob([body],{type:'application/json'}));
      }
    } catch (e1) {}
    // #endregion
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
        <GtmHeadScript />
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
