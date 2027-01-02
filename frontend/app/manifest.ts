import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Blooming Buy — Style That Blooms',
    short_name: 'Blooming Buy',
    description: 'Genuine skincare, beauty, ornaments & lifestyle essentials in Bangladesh',
    start_url: '/en',
    display: 'standalone',
    background_color: '#FAF8F4',
    theme_color: '#4B004B',
    orientation: 'portrait',
    categories: ['shopping', 'lifestyle', 'beauty'],
    icons: [
      { src: '/brand/storefront-app-icon.png', sizes: '192x192', type: 'image/png' },
      { src: '/brand/storefront-app-icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/brand/storefront-app-icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Products', url: '/en/products', icons: [{ src: '/brand/storefront-app-icon.png', sizes: '192x192' }] },
      { name: 'My Orders', url: '/en/account/orders', icons: [{ src: '/brand/storefront-app-icon.png', sizes: '192x192' }] },
      { name: 'Get App', url: '/en/download', icons: [{ src: '/brand/storefront-app-icon.png', sizes: '192x192' }] },
    ],
  };
}
