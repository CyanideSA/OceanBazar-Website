import { NextRequest, NextResponse } from 'next/server';

const ALLOWED = new Set(['success', 'fail', 'cancel']);

function bffOrigin(): string {
  return (
    process.env.BFF_INTERNAL_URL ||
    (process.env.NODE_ENV === 'production' ? 'http://api:4000' : 'http://127.0.0.1:4401')
  );
}

function fallbackDest(kind: string): string {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
  const status = kind === 'success' ? 'success' : kind === 'cancel' ? 'cancelled' : 'failed';
  return `${site}/en/payment/complete?status=${status}`;
}

async function relay(req: NextRequest, kind: string): Promise<NextResponse> {
  const target = `${bffOrigin().replace(/\/$/, '')}/api/payments/sslcommerz/${kind}${req.nextUrl.search}`;
  const headers = new Headers();
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const cookie = req.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);

  let body: ArrayBuffer | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = await req.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
    });
  } catch (err) {
    console.error('[ssl-return] bff unreachable', err);
    const dest = fallbackDest(kind);
    return htmlBreakout(dest, 'Returning to Blooming Buy');
  }

  const location = upstream.headers.get('location');
  if (location) {
    return htmlBreakout(location, 'Returning to Blooming Buy');
  }

  const html = await upstream.text();
  if ((upstream.headers.get('content-type') || '').includes('text/html') && html) {
    return new NextResponse(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors *",
      },
    });
  }

  return htmlBreakout(fallbackDest(kind), 'Returning to Blooming Buy');
}

function htmlBreakout(dest: string, heading: string): NextResponse {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${heading}</title>
</head>
<body style="font-family:system-ui,sans-serif;text-align:center;padding:48px">
<p><a href="${dest.replace(/"/g, '&quot;')}">Continue to Blooming Buy</a></p>
<script>
(function(){
  var u=${JSON.stringify(dest)};
  var url=new URL(u,location.origin);
  var status=url.searchParams.get('status')||'unknown';
  if(window.opener){
    try{window.opener.postMessage({type:'sslcommerz-result',status:status,url:u},'*');window.close();return;}catch(e){}
  }
  if(window.parent!==window){
    try{window.parent.postMessage({type:'sslcommerz-result',status:status,url:u},'*');return;}catch(e){}
  }
  try{window.top.location.replace(u);}catch(e){location.replace(u);}
})();
</script>
</body>
</html>`;
  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors *",
    },
  });
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ kind: string }> },
) {
  const { kind } = await ctx.params;
  if (!ALLOWED.has(kind)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return relay(req, kind);
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ kind: string }> },
) {
  const { kind } = await ctx.params;
  if (!ALLOWED.has(kind)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return relay(req, kind);
}
