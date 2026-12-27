import { NextResponse } from 'next/server';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const revalidate = 1800;

export async function GET() {
  const api = SERVER_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://api:4000';
  try {
    const res = await fetch(`${api}/api/seo/google-merchant.xml`, {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return new NextResponse('Product feed temporarily unavailable', { status: 503 });
    }
    const xml = await res.text();
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      },
    });
  } catch {
    return new NextResponse('Product feed unavailable', { status: 503 });
  }
}
