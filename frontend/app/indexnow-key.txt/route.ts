import { NextResponse } from 'next/server';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  const api = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://api:4000';
  let key = (process.env.INDEXNOW_KEY || 'bb8f4e2a9c1d7e6f3a0b5c8d2e1f4a7b').trim();
  try {
    const res = await fetch(`${api}/api/seo/verification`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json()) as { indexNowKey?: string };
      if (data?.indexNowKey) key = data.indexNowKey.trim();
    }
  } catch { /* fallback to default key */ }

  return new NextResponse(key, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
