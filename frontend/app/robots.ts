import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

const PRIVATE_DISALLOW = [
  '/api/',
  '/_next/',
  '/auth/',
  '/payment/',
  '/en/checkout',
  '/bn/checkout',
  '/en/cart',
  '/bn/cart',
  '/en/account/',
  '/bn/account/',
  '/en/orders/',
  '/bn/orders/',
  '/en/chat',
  '/bn/chat',
];

export default function robots(): MetadataRoute.Robots {
  const BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bloomingbuy.shop').replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'GPTBot',
          'ChatGPT-User',
          'OAI-SearchBot',
          'PerplexityBot',
          'ClaudeBot',
          'anthropic-ai',
          'Google-Extended',
          'Applebot',
        ],
        allow: ['/', '/llms.txt', '/llms-full.txt', '/sitemap.xml'],
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: '*',
        allow: '/',
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
