import type { AxiosInstance } from 'axios';
import type {
  BlogCommentItem,
  BlogGroupBrief,
  BlogPostDetail,
  BlogPostSummary,
  CustomerUser,
  Locale,
  MobileBootstrapConfig,
  ProductItem,
  TrustBadgeBrief,
} from '../types';
import { createIdempotencyKey } from './client';

export function createStorefrontSdk(api: AxiosInstance) {
  return {
    bootstrap: () => api.get<MobileBootstrapConfig>('/mobile/bootstrap').then((r) => r.data),
    settings: () => api.get('/storefront/settings').then((r) => r.data),

    // Auth (Google Firebase + Email/Phone OTP + Password; Facebook Coming Soon)
    sendOtp: (target: string, type: 'email' | 'phone' = 'phone') =>
      api.post('/auth/send-otp', { target, type, clientPlatform: 'mobile' }).then((r) => r.data),
    verifyOtp: (target: string, code: string, type: 'email' | 'phone' = 'phone') =>
      api.post('/auth/verify-otp', { target, code, type, clientPlatform: 'mobile' }).then((r) => r.data),
    loginPassword: (identifier: string, password: string) =>
      api.post('/auth/login', { identifier, password, clientPlatform: 'mobile' }).then((r) => r.data),
    register: (payload: { name: string; email?: string; phone?: string; password: string }) =>
      api.post('/auth/register', { ...payload, clientPlatform: 'mobile' }).then((r) => r.data),
    firebaseLogin: (idToken: string, referralCode?: string) =>
      api.post('/auth/firebase', { idToken, referralCode, clientPlatform: 'mobile' }).then((r) => r.data),
    me: () => api.get<{ user: CustomerUser }>('/auth/me').then((r) => r.data),
    logout: (refreshToken?: string | null) =>
      api.post('/auth/logout', { refreshToken, clientPlatform: 'mobile' }).then((r) => r.data),

    // Push tokens
    registerPushToken: (payload: { fcmToken: string; platform: 'android' | 'ios'; locale: Locale; appVersion: string }) =>
      api.post('/mobile/push-token', payload).then((r) => r.data),
    unregisterPushToken: (fcmToken: string) =>
      api.delete('/mobile/push-token', { data: { fcmToken } }).then((r) => r.data),

    // Catalog & Discovery
    products: (params?: Record<string, string | number | boolean>) =>
      api.get<{ products: ProductItem[]; pagination?: { page: number; pages: number; total: number } }>('/products', { params }).then((r) => r.data),
    product: (id: string, lang: Locale = 'en') =>
      api.get<{ product: ProductItem }>(`/products/${encodeURIComponent(id)}`, { params: { lang } }).then((r) => r.data),
    filters: (lang: Locale = 'en') => api.get('/products/filters', { params: { lang } }).then((r) => r.data),
    search: (q: string, lang: Locale = 'en') => api.get('/search', { params: { q, lang } }).then((r) => r.data),
    categories: (lang: Locale = 'en') => api.get('/categories', { params: { lang } }).then((r) => r.data),
    topBrands: () => api.get('/products/top-brands').then((r) => r.data),
    flashSales: (lang: Locale = 'en') => api.get('/flash-sales/active', { params: { lang } }).then((r) => r.data),
    trustBadges: () => api.get<{ badges: TrustBadgeBrief[] }>('/trust-badges').then((r) => r.data),
    reviews: (productId: string) => api.get(`/reviews/product/${encodeURIComponent(productId)}`).then((r) => r.data),
    notifyStock: (productId: string, email: string) => api.post('/products/notify-stock', { productId, email }).then((r) => r.data),

    // Blooming Blog & Customer Comments
    blogSlideshow: (lang: Locale = 'en', limit = 8) =>
      api.get<{ posts: BlogPostSummary[] }>('/blog/slideshow', { params: { lang, limit } }).then((r) => r.data),
    blogPosts: (params?: Record<string, string | number>) =>
      api.get<{ posts: BlogPostSummary[]; pagination: { page: number; pages: number; total: number } }>('/blog/posts', { params }).then((r) => r.data),
    blogPost: (slug: string, lang: Locale = 'en') =>
      api.get<{ post: BlogPostDetail; relatedPosts: BlogPostSummary[] }>(`/blog/posts/${encodeURIComponent(slug)}`, { params: { lang } }).then((r) => r.data),
    blogGroups: (lang: Locale = 'en') =>
      api.get<{ groups: BlogGroupBrief[] }>('/blog/groups', { params: { lang } }).then((r) => r.data),
    blogGroup: (slug: string, lang: Locale = 'en') =>
      api.get<{ group: BlogGroupBrief; posts: BlogPostSummary[] }>(`/blog/groups/${encodeURIComponent(slug)}`, { params: { lang } }).then((r) => r.data),
    blogComments: (slug: string) =>
      api.get<{ commentsEnabled: boolean; comments: BlogCommentItem[] }>(`/blog/posts/${encodeURIComponent(slug)}/comments`).then((r) => r.data),
    addBlogComment: (slug: string, body: string) =>
      api.post(`/blog/posts/${encodeURIComponent(slug)}/comments`, { body }).then((r) => r.data),
    deleteBlogComment: (commentId: string) =>
      api.delete(`/blog/comments/${encodeURIComponent(commentId)}`).then((r) => r.data),

    // Cart, Coupons & Checkout (COD Only at Launch + Dynamic VAT)
    getCart: () => api.get('/cart').then((r) => r.data),
    addToCart: (productId: string, qty: number, variantId?: string | null) =>
      api.post('/cart/add', { productId, quantity: qty, variantId: variantId || undefined }).then((r) => r.data),
    applyCoupon: (code: string, subtotal?: number) =>
      api.post('/cart/apply-coupon', { code, subtotal }).then((r) => r.data),
    pathaoCities: () => api.get('/delivery/pathao/cities').then((r) => r.data),
    pathaoZones: (cityId: number) => api.get(`/delivery/pathao/cities/${cityId}/zones`).then((r) => r.data),
    pathaoAreas: (zoneId: number) => api.get(`/delivery/pathao/zones/${zoneId}/areas`).then((r) => r.data),
    pathaoQuote: (payload: { pathaoCityId: number; pathaoZoneId: number; itemCount?: number }) =>
      api.post('/delivery/pathao/quote', payload).then((r) => r.data),
    placeOrder: (payload: Record<string, unknown>) =>
      api.post('/orders/place', payload, { headers: { 'x-idempotency-key': createIdempotencyKey('ord') } }).then((r) => r.data),
    placeGuestOrder: (payload: Record<string, unknown>) =>
      api.post('/orders/place-guest', payload, { headers: { 'x-idempotency-key': createIdempotencyKey('gord') } }).then((r) => r.data),

    // Orders, Tracking, Returns, Wholesale & Bloom Points
    orders: () => api.get('/orders').then((r) => r.data),
    orderDetail: (id: string) => api.get(`/orders/${encodeURIComponent(id)}`).then((r) => r.data),
    trackOrder: (orderNumber: string, phone?: string) =>
      api.get(`/delivery/track/${encodeURIComponent(orderNumber)}`, { params: phone ? { phone } : undefined }).then((r) => r.data),
    reorder: (id: string) => api.post(`/orders/${encodeURIComponent(id)}/reorder`).then((r) => r.data),
    bloomPoints: () => api.get('/ob-points/balance').then((r) => r.data),
    bloomPointsLedger: () => api.get('/ob-points/ledger').then((r) => r.data),
    applyWholesale: (payload: Record<string, unknown>) => api.post('/wholesale/apply', payload).then((r) => r.data),
    addresses: () => api.get('/profile/addresses').then((r) => r.data),
    saveAddress: (payload: Record<string, unknown>) => api.post('/profile/addresses', payload).then((r) => r.data),
    wishlist: () => api.get('/wishlist').then((r) => r.data),
    toggleWishlist: (productId: string) => api.post('/wishlist/toggle', { productId }).then((r) => r.data),
    referralStats: () => api.get('/referral/my-code').then((r) => r.data),

    // Live Chat & Support Tickets
    chatSessions: () => api.get('/chat/sessions').then((r) => r.data),
    startChat: () => api.post('/chat/sessions').then((r) => r.data),
    chatMessages: (sessionId: string) => api.get(`/chat/sessions/${sessionId}/messages`).then((r) => r.data),
    sendChatMessage: (sessionId: string, content: string) =>
      api.post(`/chat/sessions/${sessionId}/messages`, { content }).then((r) => r.data),
    tickets: () => api.get('/tickets').then((r) => r.data),
    createTicket: (payload: Record<string, unknown>) => api.post('/tickets', payload).then((r) => r.data),
  };
}
