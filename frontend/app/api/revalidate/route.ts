import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

/**
 * On-demand ISR revalidation for storefront settings / homepage.
 * POST with header `x-revalidate-secret` matching REVALIDATE_SECRET.
 */
export async function POST(req: NextRequest) {
  try {
    const secret = process.env.REVALIDATE_SECRET || '';
    const provided = req.headers.get('x-revalidate-secret') || '';
    if (!secret || provided !== secret) {
      return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
    }

    revalidateTag('storefront-settings');
    revalidateTag('storefront-products');
    revalidateTag('trust-badges');
    revalidateTag('blog-slideshow');
    revalidateTag('blog-posts');
    revalidateTag('blog-groups');
    revalidatePath('/[locale]', 'page');
    revalidatePath('/en', 'page');
    revalidatePath('/bn', 'page');
    revalidatePath('/[locale]/blog', 'page');
    revalidatePath('/en/blog', 'page');
    revalidatePath('/bn/blog', 'page');

    return NextResponse.json({ ok: true, revalidated: true, at: Date.now() });
  } catch (err) {
    console.warn('[revalidate]', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'revalidate_failed' }, { status: 500 });
  }
}
