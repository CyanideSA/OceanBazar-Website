import Link from 'next/link';
import { notFound } from 'next/navigation';
import Script from 'next/script';
import { SERVER_API_URL } from '@/lib/fetchStorefrontCatalog';

export const revalidate = 30;

export default async function AdsCampaignPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === 'bn' ? 'bn' : 'en';
  const isBn = locale === 'bn';

  const res = await fetch(`${SERVER_API_URL}/api/ads-pages/${encodeURIComponent(slug)}`, {
    next: { revalidate: 30 },
  }).catch(() => null);

  if (!res || !res.ok) notFound();
  const data = await res.json();
  const page = data?.adsPage;
  const products: any[] = Array.isArray(data?.products) ? data.products : [];
  if (!page) notFound();

  const title = (isBn && page.titleBn) || page.titleEn;
  const subtitle = (isBn && page.subtitleBn) || page.subtitleEn || '';

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#1E1326]">
      {page.metaPixelId && (
        <Script
          id={`ads-pixel-${page.slug}`}
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `if(window.fbq){fbq('init', ${JSON.stringify(page.metaPixelId)});fbq('trackSingle', ${JSON.stringify(page.metaPixelId)}, 'PageView');}`,
          }}
        />
      )}

      <header className="sticky top-0 z-20 border-b border-[#E9DEC7] bg-[#FAF8F4]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href={`/${locale}`} className="font-serif text-xl font-bold text-[#4B004B]">
            Blooming Buy
          </Link>
          <Link
            href={`/${locale}/products`}
            className="rounded-full border border-[#4B004B]/20 bg-white px-4 py-1.5 text-xs font-semibold text-[#4B004B]"
          >
            {isBn ? 'সব পণ্য দেখুন' : 'Browse Full Store'}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {page.bannerUrl && (
          <div className="mb-8 overflow-hidden rounded-3xl border border-[#E9DEC7] shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={page.bannerUrl} alt={title} className="max-h-80 w-full object-cover" />
          </div>
        )}

        <div className="text-center">
          <span className="inline-block rounded-full border border-[#E5D4B2] bg-[#F5EEDF] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#4B004B]">
            {isBn ? 'বিশেষ ক্যাম্পেইন কালেকশন' : 'Curated Campaign Collection'}
          </span>
          <h1 className="mt-3 font-serif text-3xl font-bold text-[#4B004B] sm:text-4xl">{title}</h1>
          {subtitle && <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-[#5B4B66]">{subtitle}</p>}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => (
            <Link
              key={p.id}
              href={`/${locale}/product/${encodeURIComponent(p.id)}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E9DEC7] bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="aspect-square w-full overflow-hidden bg-[#F5EEDF]">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt={p.titleEn} className="h-full w-full object-cover transition group-hover:scale-105" />
                ) : null}
              </div>
              <div className="flex flex-1 flex-col p-3.5">
                {p.brand && <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A742A]">{p.brand}</span>}
                <h2 className="mt-1 line-clamp-2 text-sm font-bold text-[#1E1326]">
                  {(isBn && p.titleBn) || p.titleEn}
                </h2>
                <div className="mt-auto flex items-baseline gap-2 pt-3">
                  <span className="text-base font-extrabold text-[#4B004B]">৳{Number(p.price || 0).toLocaleString('en-BD')}</span>
                  {p.compareAt && p.compareAt > p.price && (
                    <span className="text-xs text-[#8D7F97] line-through">৳{Number(p.compareAt).toLocaleString('en-BD')}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
