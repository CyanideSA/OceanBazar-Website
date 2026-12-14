import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/_next/', '/auth/callback', '/account/orders/'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
