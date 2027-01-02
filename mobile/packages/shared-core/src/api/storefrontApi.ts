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

export function createStorefrontSdk(api: AxiosInstance) {
  return {
    bootstrap: () => api.get<MobileBootstrapConfig>('/mobile/bootstrap').then((r) => r.data),
    settings: () => api.get<any>('/storefront/settings').then((r) => r.data),
    trustBadges: () => api.get<{ badges: TrustBadgeBrief[] }>('/trust-badges').then((r) => r.data),
    categories: (lang: Locale = 'en') => api.get('/categories', { params: { lang } }).then((r) => r.data),
    brands: () => api.get('/brands').then((r) => r.data),
    flashSales: (lang: Locale = 'en') => api.get('/flash-sales', { params: { lang } }).then((r) => r.data),

    // Products, Filters, Search, Compare, Reviews & Q&A
    products: (params?: Record<string, string | number | boolean | undefined>) =>
      api.get<{ products: ProductItem[]; total?: number; pagination?: any }>('/products', { params }).then((r) => r.data),
    productFilters: (lang: Locale = 'en') =>
      api.get('/products/filters', { params: { lang } }).then((r) => r.data),
    compareProducts: (ids: string[], lang: Locale = 'en') =>
      api.get<{ products: any[] }>('/products/compare', { params: { ids: ids.join(','), lang } }).then((r) => r.data),
    searchSuggest: (q: string, lang: Locale = 'en', limit = 8) =>
      api.get<{ suggestions: Array<{ id: string; title: string; price?: number; image?: string; category?: string }> }>(
        '/search/suggest',
        { params: { q, lang, limit } },
      ).then((r) => r.data),
    searchTrending: (lang: Locale = 'en', limit = 8) =>
      api.get<{ trending: string[] }>('/search/trending', { params: { lang, limit } }).then((r) => r.data),
    searchLog: (query: string) =>
      api.post('/search/log', { query }).then((r) => r.data).catch(() => ({ ok: false })),
    topBrands: () => api.get('/products/top-brands').then((r) => r.data),
    product: (id: string, lang: Locale = 'en') =>
      api.get<{ product: ProductItem }>(`/products/${encodeURIComponent(id)}`, { params: { lang } }).then((r) => r.data),
    productReviews: (productId: string, params?: { sort?: string; rating?: number; page?: number; limit?: number }) =>
      api.get(`/reviews/product/${encodeURIComponent(productId)}`, { params }).then((r) => r.data),
    submitReview: (payload: { productId: string; rating: number; comment?: string; body?: string; title?: string; lang?: Locale }) =>
      api.post('/reviews', {
        ...payload,
        body: payload.body ?? payload.comment ?? '',
        comment: payload.comment ?? payload.body ?? '',
      }).then((r) => r.data),
    markReviewHelpful: (reviewId: string) =>
      api.post(`/reviews/${encodeURIComponent(reviewId)}/helpful`).then((r) => r.data),
    qaList: (productId: string) =>
      api.get(`/qa/${encodeURIComponent(productId)}`).then((r) => r.data),
    qaAsk: (productId: string, payload: { question: string; askerName?: string; askerEmail?: string }) =>
      api.post(`/qa/${encodeURIComponent(productId)}`, payload).then((r) => r.data),

    // Auth (Google Firebase Handoff, Email/Phone OTP, Password, Register + ReferralCode, Forgot/Reset Password)
    sendOtp: (target: string, type: 'login' | 'forgot_password' | 'verify_email' = 'login') =>
      api.post('/auth/send-otp', { target, type }).then((r) => r.data),
    verifyOtp: (target: string, code: string, type: 'login' | 'verify_email' = 'login', referralCode?: string) =>
      api.post('/auth/verify-otp', {
        target,
        code,
        type,
        clientPlatform: 'mobile',
        ...(referralCode ? { referralCode } : {}),
      }).then((r) => r.data),
    loginPassword: (identifier: string, password: string) =>
      api.post('/auth/login', { identifier, password, clientPlatform: 'mobile' }).then((r) => r.data),
    register: (payload: { name: string; email?: string; phone?: string; password: string; referralCode?: string }) =>
      api.post('/auth/register', { ...payload, clientPlatform: 'mobile' }).then((r) => r.data),
    forgotPassword: (target: string) =>
      api.post('/auth/forgot-password', { target }).then((r) => r.data),
    resetPassword: (target: string, otp: string, newPassword: string) =>
      api.post('/auth/reset-password', { target, otp, newPassword }).then((r) => r.data),
    firebaseLogin: (idToken: string, referralCode?: string) =>
      api.post('/auth/firebase', {
        idToken,
        clientPlatform: 'mobile',
        ...(referralCode ? { referralCode } : {}),
      }).then((r) => r.data),
    me: () => api.get<{ user: CustomerUser }>('/auth/me').then((r) => r.data),
    logout: (refreshToken?: string) => api.post('/auth/logout', { refreshToken }).then((r) => r.data),

    // Push & In-App Notifications
    registerPushToken: (payload: { fcmToken: string; platform: 'android' | 'ios'; locale: Locale; appVersion: string; deviceId?: string }) =>
      api.post('/mobile/push-token', payload).then((r) => r.data),
    unregisterPushToken: (fcmToken: string) =>
      api.delete('/mobile/push-token', { data: { fcmToken } }).then((r) => r.data),
    storefrontNotifications: () =>
      api.get<{ notifications: any[] }>('/storefront/notifications').then((r) => r.data),
    markNotificationRead: (id: string) =>
      api.post(`/storefront/notifications/${encodeURIComponent(id)}/read`).then((r) => r.data),
    markAllNotificationsRead: () =>
      api.post('/storefront/notifications/read-all').then((r) => r.data),

    // Saved Addresses & Profile
    profile: () => api.get('/profile').then((r) => r.data),
    updateProfile: (payload: Record<string, unknown>) => api.put('/profile', payload).then((r) => r.data),
    addresses: () => api.get('/profile/addresses').then((r) => r.data),
    addAddress: (payload: Record<string, unknown>) => api.post('/profile/addresses', payload).then((r) => r.data),
    updateAddress: (id: number, payload: Record<string, unknown>) =>
      api.put(`/profile/addresses/${id}`, payload).then((r) => r.data),
    deleteAddress: (id: number) => api.delete(`/profile/addresses/${id}`).then((r) => r.data),

    // Live Courier API (Pathao Cities -> Zones -> Areas & Live Delivery Fee Quote)
    pathaoCities: () =>
      api.get<{ cities: Array<{ city_id: number; city_name: string }> }>('/delivery/pathao/cities').then((r) => r.data),
    pathaoZones: (cityId: number) =>
      api.get<{ zones: Array<{ zone_id: number; zone_name: string }> }>(`/delivery/pathao/zones/${cityId}`).then((r) => r.data),
    pathaoAreas: (zoneId: number) =>
      api.get<{ areas: Array<{ area_id: number; area_name: string }> }>(`/delivery/pathao/areas/${zoneId}`).then((r) => r.data),
    quoteDelivery: (payload: {
      shippingAddressId?: number;
      pathaoCityId?: number | null;
      pathaoZoneId?: number | null;
      city?: string;
      district?: string;
      area?: string;
      itemCount?: number;
    }) =>
      api.post<{
        quote: {
          price: number;
          provider: string;
          providerLabel?: string;
          discount?: number;
          weightKg?: number;
          verified?: boolean;
          pathaoCityId?: number;
          pathaoZoneId?: number;
          pathaoCityName?: string;
          pathaoZoneName?: string;
        };
      }>('/delivery/pathao/quote', payload).then((r) => r.data),

    // Cart & Coupons
    cartGet: () => api.get('/cart').then((r) => r.data),
    cartAdd: (productId: string, quantity: number, variantId?: string | null) =>
      api.post('/cart/add', { productId, quantity, variantId: variantId || undefined }).then((r) => r.data),
    cartUpdate: (productId: string, quantity: number, variantId?: string | null) =>
      api.put('/cart/update', { productId, quantity, variantId: variantId || undefined }).then((r) => r.data),
    cartRemove: (productId: string, variantId?: string | null) =>
      api.delete(`/cart/remove/${encodeURIComponent(productId)}`, {
        params: variantId ? { variantId } : undefined,
      }).then((r) => r.data),
    coupons: () => api.get<{ coupons: Array<{ id: number; code: string; type: string; value: number; minOrder: number; maxUsesPerUser?: number | null; loggedInOnly?: boolean; expiresAt?: string | null }> }>('/storefront/coupons').then((r) => r.data),
    validateCoupon: (code: string, subtotal: number, opts?: { email?: string; phone?: string }) =>
      api.post('/storefront/coupons/validate', {
        code,
        subtotal,
        ...(opts?.email ? { email: opts.email } : {}),
        ...(opts?.phone ? { phone: opts.phone } : {}),
      }).then((r) => r.data),

    // Orders (Logged-in + Guest + Public Tracking + Live Courier Refresh)
    placeOrder: (payload: Record<string, unknown>) => api.post('/orders/place', payload).then((r) => r.data),
    placeGuestOrder: (payload: Record<string, unknown>) => api.post('/orders/place-guest', payload).then((r) => r.data),
    orders: (page = 1) => api.get('/orders', { params: { page } }).then((r) => r.data),
    orderDetail: (id: string) => api.get(`/orders/${encodeURIComponent(id)}`).then((r) => r.data),
    orderTracking: (id: string) => api.get(`/orders/${encodeURIComponent(id)}/tracking`).then((r) => r.data),
    cancelOrder: (id: string) => api.post(`/orders/${encodeURIComponent(id)}/cancel`).then((r) => r.data),
    reorder: (id: string) => api.post(`/orders/${encodeURIComponent(id)}/reorder`).then((r) => r.data),
    trackPublic: (orderNumber: string, phone: string, email?: string) =>
      api.post('/orders/track-public', { orderNumber, phone, email }).then((r) => r.data),

    // Returns & Refunds (with Return Detail & Refund Payout Account)
    returns: () => api.get('/returns').then((r) => r.data),
    returnDetail: (id: string) => api.get(`/returns/${encodeURIComponent(id)}`).then((r) => r.data),
    createReturn: (payload: { orderId: string; reason: string; reasonCategory?: string; description?: string; items?: unknown[] }) =>
      api.post('/returns', payload).then((r) => r.data),
    submitReturnRefundAccount: (
      id: string,
      payload: { method: 'bkash' | 'nagad' | 'rocket' | 'bank_transfer'; accountNumber: string; accountName?: string; bankName?: string; branchName?: string; notes?: string },
    ) => api.post(`/returns/${encodeURIComponent(id)}/refund-account`, payload).then((r) => r.data),

    // Support Tickets
    tickets: () => api.get<{ tickets: any[] }>('/tickets').then((r) => r.data),
    ticketDetail: (id: string) => api.get<{ ticket: any }>(`/tickets/${encodeURIComponent(id)}`).then((r) => r.data),
    createTicket: (payload: { orderId?: string; productId?: string; subject: string; category?: string; priority?: string; message: string }) =>
      api.post('/tickets', payload).then((r) => r.data),
    replyTicket: (id: string, payload: { message: string; attachments?: string[] }) =>
      api.post(`/tickets/${encodeURIComponent(id)}/messages`, payload).then((r) => r.data),
    markTicketSeen: (id: string) =>
      api.post(`/tickets/${encodeURIComponent(id)}/seen`).then((r) => r.data),

    // Business Inquiries, Contact Us & Newsletter
    submitBusinessInquiry: (payload: {
      fullName: string;
      businessName?: string;
      email: string;
      phone?: string;
      businessType?: string;
      country?: string;
      message: string;
    }) => api.post('/storefront/business-inquiries', payload).then((r) => r.data),
    submitContact: (payload: { name: string; email: string; phone?: string; subject: string; message: string }) =>
      api.post('/storefront/contact', payload).then((r) => r.data),
    subscribeNewsletter: (email: string) =>
      api.post('/newsletter/subscribe', { email }).then((r) => r.data),

    // Bloom Points & Referrals
    obPointsBalance: () => api.get('/ob-points/balance').then((r) => r.data),
    obPointsLedger: (page = 1) => api.get('/ob-points/ledger', { params: { page } }).then((r) => r.data),
    obPointsTiers: () => api.get('/ob-points/tiers').then((r) => r.data),
    validateReferral: (code: string) =>
      api.get<{ valid: boolean; code?: string; referrerName?: string; signupBonusPoints?: number; welcomeBonusPoints?: number }>(
        '/referral/validate',
        { params: { code } },
      ).then((r) => r.data),
    referralMyCode: () => api.get('/referral/my-code').then((r) => r.data),
    referralStats: () => api.get('/referral/stats').then((r) => r.data),
    referralClaim: (code: string) => api.post('/referral/claim', { code }).then((r) => r.data),

    // Wishlist & Wholesale Application
    wishlist: () => api.get('/wishlist').then((r) => r.data),
    toggleWishlist: (productId: string) => api.post('/wishlist/toggle', { productId }).then((r) => r.data),
    applyWholesale: (payload: Record<string, unknown>) => api.post('/wholesale/apply', payload).then((r) => r.data),
    wholesaleStatus: () => api.get('/wholesale/status').then((r) => r.data),

    // Blooming Blog
    blogSlideshow: (lang: Locale = 'en', limit = 8) =>
      api.get<{ posts: BlogPostSummary[] }>('/blog/slideshow', { params: { lang, limit } }).then((r) => r.data),
    blogPosts: (params?: Record<string, string | number | undefined>) =>
      api.get<{ posts: BlogPostSummary[]; total: number }>('/blog/posts', { params }).then((r) => r.data),
    blogPost: (slugOrId: string, lang: Locale = 'en') =>
      api.get<{ post: BlogPostDetail }>(`/blog/posts/${encodeURIComponent(slugOrId)}`, { params: { lang } }).then((r) => r.data),
    blogGroups: (lang: Locale = 'en') =>
      api.get<{ groups: BlogGroupBrief[] }>('/blog/groups', { params: { lang } }).then((r) => r.data),
    blogComments: (slugOrId: string) =>
      api.get<{ comments: BlogCommentItem[] }>(`/blog/posts/${encodeURIComponent(slugOrId)}/comments`).then((r) => r.data),
    addBlogComment: (slugOrId: string, body: string) =>
      api.post(`/blog/posts/${encodeURIComponent(slugOrId)}/comments`, { body }).then((r) => r.data),

    // Live Support Chat (exact real BFF /api/chat routes with actions, typing & read receipts)
    startChat: (payload?: { name?: string; email?: string; phone?: string; issue?: string; visitorId?: string; channel?: string }) =>
      api.post('/chat/start', { channel: 'mobile', ...(payload || {}) }).then((r) => r.data),
    chatSession: (visitorId?: string) =>
      api.get('/chat/session', { params: visitorId ? { visitorId } : undefined }).then((r) => r.data),
    sendChatMessage: (sessionId: string, message: string, visitorId?: string, attachments?: string[]) =>
      api.post('/chat/message', {
        sessionId,
        message,
        ...(visitorId ? { visitorId } : {}),
        ...(attachments?.length ? { attachments } : {}),
      }).then((r) => r.data),
    chatAction: (sessionId: string, action: string, payload?: Record<string, unknown>, visitorId?: string) =>
      api.post('/chat/action', {
        sessionId,
        action,
        ...(payload ? { payload } : {}),
        ...(visitorId ? { visitorId } : {}),
      }).then((r) => r.data),
    escalateChat: (sessionId: string, visitorId?: string) =>
      api.post('/chat/escalate', { sessionId, ...(visitorId ? { visitorId } : {}) }).then((r) => r.data),
    chatTyping: (sessionId: string) =>
      api.post('/chat/typing', { sessionId }).then((r) => r.data).catch(() => ({ ok: false })),
    chatRead: (sessionId: string, visitorId?: string) =>
      api.post('/chat/read', { sessionId, ...(visitorId ? { visitorId } : {}) }).then((r) => r.data).catch(() => ({ ok: false })),
    closeChat: (sessionId: string, visitorId?: string) =>
      api.post('/chat/session/close', { sessionId, ...(visitorId ? { visitorId } : {}) }).then((r) => r.data),
  };
}
