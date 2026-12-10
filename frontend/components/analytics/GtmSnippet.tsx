/**
 * Official GTM Web snippet. Server-rendered so it sits at the top of <head>.
 * Hard-coded gtag/Pixel stay until Purchase QA; then those loaders are removed (Phase E).
 */

export const GTM_CONTAINER_ID = resolveGtmId();

function resolveGtmId(): string {
  const raw = (process.env.NEXT_PUBLIC_GTM_ID || 'GTM-WVRDDZ8N').trim();
  return /^GTM-[A-Z0-9]+$/.test(raw) ? raw : '';
}

export function GtmHeadScript() {
  const id = GTM_CONTAINER_ID;
  if (!id) return null;
  return (
    <script
      id="gtm-script"
      dangerouslySetInnerHTML={{
        __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${id}');`,
      }}
    />
  );
}

export function GtmNoscript() {
  const id = GTM_CONTAINER_ID;
  if (!id) return null;
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(id)}`}
        height="0"
        width="0"
        style={{ display: 'none', visibility: 'hidden' }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}

/** @deprecated use GtmHeadScript + GtmNoscript */
export default function GtmSnippet() {
  return (
    <>
      <GtmHeadScript />
      <GtmNoscript />
    </>
  );
}
