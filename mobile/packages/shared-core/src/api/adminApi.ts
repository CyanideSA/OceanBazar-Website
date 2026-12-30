import type { AxiosInstance } from 'axios';
import type { AdminUserProfile, MobileBootstrapConfig } from '../types';
import { createIdempotencyKey } from './client';

function reauthHeaders(reauthToken?: string, extra?: Record<string, string>) {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (reauthToken) headers['x-admin-reauth-token'] = reauthToken;
  return Object.keys(headers).length ? { headers } : undefined;
}

export function createAdminSdk(api: AxiosInstance) {
  return {
    bootstrap: () => api.get<MobileBootstrapConfig>('/mobile/bootstrap').then((r) => r.data),

    // ─── Auth, 2FA, Step-Up Reauth & Profile Photo (#44) ────────────────────
    login: (username: string, password: string) =>
      api.post('/admin/auth/login', { username, password }).then((r) => r.data),
    login2fa: (tempToken: string, otp: string) =>
      api.post('/admin/auth/login-2fa', { tempToken, otp }).then((r) => r.data),
    reauth: (otp: string, password?: string) =>
      api.post('/admin/auth/reauth', { otp, ...(password ? { password } : {}) }).then((r) => r.data),
    me: () => api.get<{ admin: AdminUserProfile }>('/admin/auth/me').then((r) => r.data),
    realtimeToken: () => api.get('/admin/auth/realtime-token').then((r) => r.data),
    twoFaStatus: () => api.get('/admin/auth/2fa/status').then((r) => r.data),
    twoFaSetup: (currentOtp?: string) =>
      api.post('/admin/auth/2fa/setup', currentOtp ? { currentOtp } : {}).then((r) => r.data),
    twoFaEnable: (setupToken: string, otp: string) =>
      api.post('/admin/auth/2fa/enable', { setupToken, otp }).then((r) => r.data),
    deleteProfileImage: () => api.delete('/admin/governance/profile-image').then((r) => r.data),

    // ─── Mobile Push & Release Control ──────────────────────────────────────
    registerPushToken: (payload: { fcmToken: string; platform: 'android' | 'ios'; appVersion: string }) =>
      api.post('/admin/mobile/push-token', payload).then((r) => r.data),
    mobileConfig: () => api.get('/admin/mobile/config').then((r) => r.data),
    updateMobileConfig: (app: 'store' | 'admin', payload: Record<string, unknown>) =>
      api.put(`/admin/mobile/config/${app}`, payload).then((r) => r.data),
    testPush: () => api.post('/admin/mobile/test-push').then((r) => r.data),

    // ─── #1 Dashboard & #2 Analytics ────────────────────────────────────────
    overview: () => api.get('/admin/overview').then((r) => r.data),
    liveSnapshot: () => api.get('/admin/live/snapshot').then((r) => r.data),
    activityFeed: (params?: { page?: number; limit?: number }) =>
      api.get('/admin/activity', { params }).then((r) => r.data),
    salesAnalytics: (params?: Record<string, string | number>) =>
      api.get('/admin/analytics/sales', { params }).then((r) => r.data),
    customerGrowth: () => api.get('/admin/analytics/customer-growth').then((r) => r.data),
    topProducts: (params?: { limit?: number }) =>
      api.get('/admin/analytics/top-products', { params }).then((r) => r.data),
    categoryRevenue: () => api.get('/admin/analytics/category-revenue').then((r) => r.data),
    orderFunnel: () => api.get('/admin/analytics/order-funnel').then((r) => r.data),
    googleAnalyticsInsights: (params?: { days?: number }) =>
      api.get('/admin/integrations/google/analytics', { params }).then((r) => r.data),

    // ─── #3 A/B Tests ───────────────────────────────────────────────────────
    abStats: () => api.get('/ab/stats').then((r) => r.data),
    updateAbTest: (testId: string, payload: { status?: string; trafficAllocation?: number }) =>
      api.patch(`/ab/tests/${encodeURIComponent(testId)}`, payload).then((r) => r.data),

    // ─── #4 Products & #5 Catalog Explorer ──────────────────────────────────
    products: (params?: Record<string, string | number>) => api.get('/admin/products', { params }).then((r) => r.data),
    productDetail: (id: string) => api.get(`/admin/products/${encodeURIComponent(id)}/detail`).then((r) => r.data),
    createProduct: (payload: Record<string, unknown>) => api.post('/admin/products', payload).then((r) => r.data),
    updateProduct: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/products/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteProduct: (id: string) => api.delete(`/admin/products/${encodeURIComponent(id)}`).then((r) => r.data),
    duplicateProduct: (id: string) => api.post(`/admin/products/${encodeURIComponent(id)}/duplicate`).then((r) => r.data),
    moveProduct: (id: string, categoryId: string | null) =>
      api.patch(`/admin/products/${encodeURIComponent(id)}/move`, { categoryId }).then((r) => r.data),
    adjustInventory: (id: string, delta: number, reason: string) =>
      api.post(`/admin/inventory/${encodeURIComponent(id)}/adjust`, { delta, reason }).then((r) => r.data),
    lowStockItems: () => api.get('/admin/inventory/low-stock').then((r) => r.data),
    productOptions: (productId: string) => api.get(`/admin/products/${encodeURIComponent(productId)}/options`).then((r) => r.data),
    replaceProductOptions: (productId: string, options: unknown[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/options`, { options }).then((r) => r.data),
    productVariants: (productId: string) => api.get(`/admin/products/${encodeURIComponent(productId)}/variants`).then((r) => r.data),
    replaceProductVariants: (productId: string, variants: unknown[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/variants`, { variants }).then((r) => r.data),
    setProductCategories: (productId: string, categoryIds: string[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/categories`, { categoryIds }).then((r) => r.data),
    setProductBlogPosts: (productId: string, postIds: string[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/blog-posts`, { postIds }).then((r) => r.data),

    categories: () => api.get('/admin/categories').then((r) => r.data),
    categoryTree: () => api.get('/admin/categories/tree').then((r) => r.data),
    rootContents: () => api.get('/admin/categories/root/contents').then((r) => r.data),
    categoryContents: (id: string, params?: { page?: number; size?: number; includeDescendants?: number | boolean }) =>
      api.get(`/admin/categories/${encodeURIComponent(id)}/contents`, { params }).then((r) => r.data),
    brandsInCategory: (id: string) =>
      api.get(`/admin/categories/${encodeURIComponent(id)}/brands`).then((r) => r.data),
    productsByBrandInCategory: (categoryId: string, brandId: string) =>
      api.get(`/admin/categories/${encodeURIComponent(categoryId)}/brands/${encodeURIComponent(brandId)}/products`).then((r) => r.data),
    categoryBreadcrumb: (id: string) =>
      api.get(`/admin/categories/${encodeURIComponent(id)}/breadcrumb`).then((r) => r.data),
    homepageCategories: () => api.get('/admin/homepage/categories').then((r) => r.data),
    setHomepageCategories: (categoryIds: string[]) =>
      api.post('/admin/homepage/categories', { categoryIds }).then((r) => r.data),
    catalogSearch: (q: string) => api.get('/admin/search', { params: { q } }).then((r) => r.data),
    createCategory: (payload: Record<string, unknown>) => api.post('/admin/categories', payload).then((r) => r.data),
    updateCategory: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/categories/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    moveCategory: (id: string, newParentId: string | null) =>
      api.patch(`/admin/categories/${encodeURIComponent(id)}/move`, { newParentId }).then((r) => r.data),
    deleteCategory: (id: string, force = false) =>
      api.delete(`/admin/categories/${encodeURIComponent(id)}`, { params: { force } }).then((r) => r.data),
    banners: (params?: { productId?: string; categoryId?: string }) =>
      api.get('/admin/banners', { params }).then((r) => r.data),
    createBanner: (payload: Record<string, unknown>) => api.post('/admin/banners', payload).then((r) => r.data),
    updateBanner: (id: string | number, payload: Record<string, unknown>) =>
      api.put(`/admin/banners/${encodeURIComponent(String(id))}`, payload).then((r) => r.data),
    deleteBanner: (id: string | number) => api.delete(`/admin/banners/${encodeURIComponent(String(id))}`).then((r) => r.data),

    // ─── #6 Brands, #7 Tags, #8 Trust Badges ────────────────────────────────
    brands: () => api.get('/admin/brands').then((r) => r.data),
    createBrand: (payload: Record<string, unknown>) => api.post('/admin/brands', payload).then((r) => r.data),
    updateBrand: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/brands/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteBrand: (id: string) => api.delete(`/admin/brands/${encodeURIComponent(id)}`).then((r) => r.data),

    tagGroups: () => api.get('/admin/tag-groups').then((r) => r.data),
    createTagGroup: (payload: { nameEn: string; nameBn?: string; slug?: string }) =>
      api.post('/admin/tag-groups', payload).then((r) => r.data),
    createTag: (payload: { nameEn: string; nameBn?: string; slug?: string; groupId?: number | string | null }) =>
      api.post('/admin/tags', payload).then((r) => r.data),
    updateTag: (id: string | number, payload: { nameEn?: string; nameBn?: string; slug?: string; groupId?: number | string | null }) =>
      api.put(`/admin/tags/${encodeURIComponent(String(id))}`, payload).then((r) => r.data),
    deleteTag: (id: string | number) => api.delete(`/admin/tags/${encodeURIComponent(String(id))}`).then((r) => r.data),
    setProductTags: (productId: string, tagIds: number[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/tags`, { tagIds }).then((r) => r.data),

    trustBadges: () => api.get('/admin/trust-badges').then((r) => r.data),
    trustBadgeDetail: (id: string) => api.get(`/admin/trust-badges/${encodeURIComponent(id)}`).then((r) => r.data),
    createTrustBadge: (payload: Record<string, unknown>) => api.post('/admin/trust-badges', payload).then((r) => r.data),
    updateTrustBadge: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/trust-badges/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteTrustBadge: (id: string) => api.delete(`/admin/trust-badges/${encodeURIComponent(id)}`).then((r) => r.data),
    reorderTrustBadges: (ids: string[]) => api.put('/admin/trust-badges/reorder', { ids }).then((r) => r.data),
    seedDemoTrustBadges: () => api.post('/admin/trust-badges/seed-demo').then((r) => r.data),
    setProductTrustBadges: (productId: string, badgeIds: string[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/trust-badges`, { badgeIds }).then((r) => r.data),

    // ─── #9 Blooming Blog & #10 Search Analytics ────────────────────────────
    blogPosts: (params?: Record<string, string | number>) => api.get('/admin/blog/posts', { params }).then((r) => r.data),
    blogPostDetail: (id: string) => api.get(`/admin/blog/posts/${encodeURIComponent(id)}`).then((r) => r.data),
    createBlogPost: (payload: Record<string, unknown>) => api.post('/admin/blog/posts', payload).then((r) => r.data),
    updateBlogPost: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/blog/posts/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteBlogPost: (id: string) => api.delete(`/admin/blog/posts/${encodeURIComponent(id)}`).then((r) => r.data),
    duplicateBlogPost: (id: string) => api.post(`/admin/blog/posts/${encodeURIComponent(id)}/duplicate`).then((r) => r.data),
    toggleBlogPin: (id: string, isPinned: boolean) =>
      api.patch(`/admin/blog/posts/${encodeURIComponent(id)}/pin`, { isPinned }).then((r) => r.data),
    reorderPinnedBlogPosts: (ids: string[]) => api.put('/admin/blog/posts/pins/reorder', { ids }).then((r) => r.data),
    blogGroups: () => api.get('/admin/blog/groups').then((r) => r.data),
    createBlogGroup: (payload: Record<string, unknown>) => api.post('/admin/blog/groups', payload).then((r) => r.data),
    updateBlogGroup: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/blog/groups/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteBlogGroup: (id: string) => api.delete(`/admin/blog/groups/${encodeURIComponent(id)}`).then((r) => r.data),
    setBlogGroupPosts: (id: string, postIds: string[]) =>
      api.put(`/admin/blog/groups/${encodeURIComponent(id)}/posts`, { postIds }).then((r) => r.data),
    blogComments: (params?: Record<string, string | number>) => api.get('/admin/blog/comments', { params }).then((r) => r.data),
    replyBlogComment: (id: string, body: string) =>
      api.post(`/admin/blog/comments/${encodeURIComponent(id)}/reply`, { body }).then((r) => r.data),
    setBlogCommentStatus: (id: string, status: 'visible' | 'hidden') =>
      api.patch(`/admin/blog/comments/${encodeURIComponent(id)}/status`, { status }).then((r) => r.data),
    deleteBlogComment: (id: string) => api.delete(`/admin/blog/comments/${encodeURIComponent(id)}`).then((r) => r.data),

    searchAnalytics: () => api.get('/admin/governance/search-analytics').then((r) => r.data),

    // ─── #11 Orders & #12 Delivery ──────────────────────────────────────────
    orders: (params?: Record<string, string | number>) => api.get('/admin/orders', { params }).then((r) => r.data),
    orderDetail: (id: string) => api.get(`/admin/orders/${encodeURIComponent(id)}`).then((r) => r.data),
    updateOrderStatus: (id: string, status: string, note?: string) =>
      api.patch(`/admin/orders/${encodeURIComponent(id)}/status`, { status, ...(note ? { note } : {}) }).then((r) => r.data),
    updateOrderTracking: (id: string, payload: { trackingNumber?: string; carrier?: string; courier?: string }) =>
      api.patch(`/admin/orders/${encodeURIComponent(id)}/tracking`, payload).then((r) => r.data),

    deliveries: (params?: Record<string, string | number>) => api.get('/admin/delivery', { params }).then((r) => r.data),
    deliveryDetail: (id: string) => api.get(`/admin/delivery/${encodeURIComponent(id)}`).then((r) => r.data),
    trackDelivery: (orderId: string) => api.get(`/admin/delivery/track/${encodeURIComponent(orderId)}`).then((r) => r.data),
    cancelDelivery: (orderId: string) =>
      api
        .post(`/admin/delivery/cancel/${encodeURIComponent(orderId)}`, {}, {
          headers: { 'x-idempotency-key': createIdempotencyKey('cour_cancel') },
        })
        .then((r) => r.data),
    assignCourier: (payload: Record<string, unknown>) =>
      api
        .post('/admin/delivery/assign', payload, {
          headers: { 'x-idempotency-key': createIdempotencyKey('cour_assign') },
        })
        .then((r) => r.data),
    manualTracking: (payload: Record<string, unknown>) => api.post('/admin/delivery/manual', payload).then((r) => r.data),
    availableCouriers: () => api.get('/admin/delivery/couriers').then((r) => r.data),
    bookCourier: (provider: 'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual', payload: Record<string, unknown>) => {
      if (provider === 'manual') {
        return api.post('/admin/delivery/manual', payload).then((r) => r.data);
      }
      return api
        .post(
          '/admin/delivery/assign',
          { ...payload, courier: provider, provider },
          { headers: { 'x-idempotency-key': createIdempotencyKey(`cour_${provider}`) } },
        )
        .then((r) => r.data);
    },

    // ─── #13 Returns (Full 9-Stage RMA State Machine) ───────────────────────
    returns: (params?: Record<string, string | number>) => api.get('/admin/returns', { params }).then((r) => r.data),
    returnDetail: (id: string) => api.get(`/admin/returns/${encodeURIComponent(id)}`).then((r) => r.data),
    approveReturn: (id: string, note?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/approve`, { note }).then((r) => r.data),
    rejectReturn: (id: string, note?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/reject`, { note }).then((r) => r.data),
    returnCourier: (id: string, payload: Record<string, unknown>) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/courier`, payload).then((r) => r.data),
    returnReceived: (id: string, note?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/received`, { note }).then((r) => r.data),
    returnUnderReview: (id: string, note?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/under-review`, { note }).then((r) => r.data),
    returnRefundEligible: (id: string, payload: { refundAmount: number; note?: string }) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/refund-eligible`, payload).then((r) => r.data),
    returnRefundConfirm: (id: string, payload: { amount: number; method: string; reference?: string; notes?: string }, reauthToken?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/refund-confirm`, payload, reauthHeaders(reauthToken)).then((r) => r.data),
    returnClose: (id: string, note?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/close`, { note }).then((r) => r.data),
    updateReturn: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/returns/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    refundReturn: (id: string, payload: Record<string, unknown>, reauthToken?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/refund-confirm`, payload, reauthHeaders(reauthToken)).then((r) => r.data),

    // ─── #14 Payments & #15 Finance & VAT ───────────────────────────────────
    payments: (params?: Record<string, string | number>) => api.get('/admin/payments', { params }).then((r) => r.data),
    paymentMismatches: () => api.get('/admin/payments/reconciliation/mismatches').then((r) => r.data),
    paymentDetail: (id: string) => api.get(`/admin/payments/${encodeURIComponent(id)}`).then((r) => r.data),
    paymentInvoice: (orderId: string) => api.get(`/admin/payments/invoice/${encodeURIComponent(orderId)}`).then((r) => r.data),
    markPaymentPaid: (id: string) => api.post(`/admin/payments/${encodeURIComponent(id)}/mark-paid`).then((r) => r.data),
    requestPaymentRepay: (id: string, note?: string) =>
      api.post(`/admin/payments/${encodeURIComponent(id)}/request-repay`, { note }).then((r) => r.data),
    refundPayment: (id: string, payload: { amount: number; method?: string; note?: string }, reauthToken?: string) =>
      api
        .post(
          `/admin/payments/${encodeURIComponent(id)}/refund`,
          payload,
          reauthHeaders(reauthToken, { 'x-idempotency-key': createIdempotencyKey('pay_refund') }),
        )
        .then((r) => r.data),

    financeVat: (days = 30) => api.get('/admin/finance/vat-summary', { params: { days } }).then((r) => r.data),
    taxPolicy: () => api.get('/admin/finance/tax-policy').then((r) => r.data),
    updateTaxPolicy: (payload: Record<string, unknown>) => api.put('/admin/finance/tax-policy', payload).then((r) => r.data),

    // ─── #16 Coupons, #17 Bloom Points & Referrals, #18 Flash Sales ─────────
    coupons: () => api.get('/admin/coupons').then((r) => r.data),
    createCoupon: (payload: Record<string, unknown>) => api.post('/admin/coupons', payload).then((r) => r.data),
    updateCoupon: (id: string | number, payload: Record<string, unknown>) =>
      api.put(`/admin/coupons/${encodeURIComponent(String(id))}`, payload).then((r) => r.data),
    deleteCoupon: (id: string | number) =>
      api.delete(`/admin/coupons/${encodeURIComponent(String(id))}`).then((r) => r.data),

    obPointsOverview: () => api.get('/admin/ob-points').then((r) => r.data),
    adjustObPoints: (payload: { userId: string; points: number; note?: string; reason?: string }) =>
      api.put('/admin/ob-points/adjust', { ...payload, note: payload.note || payload.reason }).then((r) => r.data),
    referrals: (q?: string) => api.get('/admin/referrals', { params: q ? { q } : undefined }).then((r) => r.data),

    flashSales: () => api.get('/flash-sales').then((r) => r.data),
    flashSaleAdminDetail: (id: string) => api.get(`/flash-sales/${encodeURIComponent(id)}/admin`).then((r) => r.data),
    createFlashSale: (payload: Record<string, unknown>) => api.post('/flash-sales', payload).then((r) => r.data),
    updateFlashSale: (id: string, payload: Record<string, unknown>) =>
      api.put(`/flash-sales/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    scheduleFlashSale: (id: string) => api.post(`/flash-sales/${encodeURIComponent(id)}/schedule`).then((r) => r.data),
    completeFlashSale: (id: string) => api.post(`/flash-sales/${encodeURIComponent(id)}/complete`).then((r) => r.data),
    deleteFlashSale: (id: string) => api.delete(`/flash-sales/${encodeURIComponent(id)}`).then((r) => r.data),
    flashSaleReport: (id: string) => api.get(`/flash-sales/${encodeURIComponent(id)}/report`).then((r) => r.data),

    // ─── #19 Customers, #20 Reviews, #21 Q&A, #22 Disputes ──────────────────
    customers: (params?: Record<string, string | number>) => api.get('/admin/customers', { params }).then((r) => r.data),
    customerDetail: (id: string) => api.get(`/admin/customers/${encodeURIComponent(id)}`).then((r) => r.data),
    customerOrders: (id: string) => api.get(`/admin/customers/${encodeURIComponent(id)}/orders`).then((r) => r.data),
    customer360: (id: string) => api.get(`/admin/customers/${encodeURIComponent(id)}/360`).then((r) => r.data),
    updateCustomer: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/customers/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    patchCustomerAccountStatus: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/customers/${encodeURIComponent(id)}/account-status`, payload).then((r) => r.data),
    suspendCustomer: (id: string, reauthToken?: string) =>
      api.delete(`/admin/customers/${encodeURIComponent(id)}`, reauthHeaders(reauthToken)).then((r) => r.data),
    approveWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/approve`).then((r) => r.data),
    revokeWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/revoke`).then((r) => r.data),

    reviews: (params?: { status?: string }) => api.get('/admin/reviews', { params }).then((r) => r.data),
    moderateReview: (id: string, status: 'approved' | 'rejected' | 'pending') =>
      api.patch(`/admin/reviews/${encodeURIComponent(id)}/moderate`, { status }).then((r) => r.data),

    qaList: (params?: { status?: string }) => api.get('/admin/qa', { params }).then((r) => r.data),
    moderateQa: (id: string, payload: { approved: boolean; answer?: string | null; answerImageUrls?: string[] }) =>
      api.patch(`/admin/qa/${encodeURIComponent(id)}`, payload).then((r) => r.data),

    disputes: () => api.get('/admin/disputes').then((r) => r.data),
    createDispute: (payload: { title: string; description?: string; priority?: string; status?: string }) =>
      api.post('/admin/disputes', payload).then((r) => r.data),
    updateDispute: (id: string, payload: { status?: string; resolution_note?: string }) =>
      api.patch(`/admin/disputes/${encodeURIComponent(id)}`, payload).then((r) => r.data),

    // ─── #23 Live Chat & #24 Tickets & #25 Client Errors ────────────────────
    chatQueue: (params?: { page?: number; status?: string }) =>
      api.get('/admin/chat/sessions', { params }).then((r) => r.data),
    chatSessions: (params?: { page?: number; status?: string }) =>
      api.get('/admin/chat/sessions/all', { params }).then((r) => r.data),
    chatSession: (id: string) => api.get(`/admin/chat/sessions/${encodeURIComponent(id)}`).then((r) => r.data),
    chatClaim: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/claim`).then((r) => r.data),
    replyChat: (id: string, message: string, attachments?: string[]) =>
      api
        .post(`/admin/chat/sessions/${encodeURIComponent(id)}/messages`, {
          message,
          ...(attachments?.length ? { attachments } : {}),
        })
        .then((r) => r.data),
    chatFinish: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/finish`).then((r) => r.data),
    chatNotResolved: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/not-resolved`).then((r) => r.data),
    chatTyping: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/typing`).then((r) => r.data),
    chatMarkRead: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/read`).then((r) => r.data),
    chatGreeting: () => api.get('/admin/chat/greeting').then((r) => r.data),
    updateChatGreeting: (greeting: string) => api.put('/admin/chat/greeting', { greeting }).then((r) => r.data),

    tickets: (params?: Record<string, string | number>) => api.get('/admin/tickets', { params }).then((r) => r.data),
    ticketStats: () => api.get('/admin/tickets/stats').then((r) => r.data),
    ticketDetail: (id: string) => api.get(`/admin/tickets/${encodeURIComponent(id)}`).then((r) => r.data),
    createTicket: (payload: Record<string, unknown>) => api.post('/admin/tickets', payload).then((r) => r.data),
    replyTicket: (id: string, message: string, attachments?: string[]) =>
      api
        .post(`/admin/tickets/${encodeURIComponent(id)}/reply`, {
          message,
          ...(attachments?.length ? { attachments } : {}),
        })
        .then((r) => r.data),
    updateTicket: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/tickets/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    markTicketSeen: (id: string) => api.post(`/admin/tickets/${encodeURIComponent(id)}/seen`).then((r) => r.data),

    clientErrors: (params?: { page?: number }) => api.get('/admin/client-errors', { params }).then((r) => r.data),
    clientErrorDetail: (id: string) => api.get(`/admin/client-errors/${encodeURIComponent(id)}`).then((r) => r.data),
    markClientErrorReviewed: (id: string) =>
      api.post(`/admin/client-errors/${encodeURIComponent(id)}/reviewed`).then((r) => r.data),

    // ─── #26 Email, #27 Meta, #28 Integrations, #29 Timeline, #30 Alerts, #31 Engagement ─
    brevoStatus: () => api.get('/admin/email/status').then((r) => r.data),
    brevoTest: (to: string, from?: string) => api.post('/admin/email/test', { to, ...(from ? { from } : {}) }).then((r) => r.data),
    brevoEmails: (params?: Record<string, string | number>) => api.get('/admin/email/logs', { params }).then((r) => r.data),
    brevoInbox: () => api.get('/admin/email/inbox').then((r) => r.data),
    brevoSend: (payload: { to: string; subject: string; body?: string; html?: string; text?: string; from?: string; cc?: string; bcc?: string }) =>
      api.post('/admin/email/send', payload).then((r) => r.data),
    emailTemplates: (category?: string) =>
      api.get('/admin/email-templates', { params: category ? { category } : undefined }).then((r) => r.data),
    createEmailTemplate: (payload: Record<string, unknown>) => api.post('/admin/email-templates', payload).then((r) => r.data),
    updateEmailTemplate: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/email-templates/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteEmailTemplate: (id: string) => api.delete(`/admin/email-templates/${encodeURIComponent(id)}`).then((r) => r.data),

    metaStatus: () => api.get('/admin/meta/status').then((r) => r.data),
    metaConnect: (payload: Record<string, unknown>) => api.post('/admin/meta/connect', payload).then((r) => r.data),
    metaSyncCatalog: () => api.post('/admin/meta/catalog/sync').then((r) => r.data),
    metaPosts: () => api.get('/admin/meta/posts').then((r) => r.data),
    createMetaPost: (payload: Record<string, unknown>) => api.post('/admin/meta/posts', payload).then((r) => r.data),
    publishMetaPost: (id: string) => api.post(`/admin/meta/posts/${encodeURIComponent(id)}/publish`).then((r) => r.data),
    metaCampaigns: () => api.get('/admin/meta/campaigns').then((r) => r.data),
    createMetaCampaign: (payload: Record<string, unknown>) => api.post('/admin/meta/campaigns', payload).then((r) => r.data),

    integrationsStatus: () => api.get('/admin/integrations/status').then((r) => r.data),
    syncGoogleMerchant: () => api.post('/admin/integrations/google/merchant/sync').then((r) => r.data),

    timelineSearch: (q: string) => api.get('/admin/communications/timeline/search', { params: { q } }).then((r) => r.data),
    customerTimeline: (customerId: string) =>
      api.get(`/admin/communications/timeline/${encodeURIComponent(customerId)}`).then((r) => r.data),

    notifications: (params?: Record<string, string | number>) =>
      api.get('/admin/notifications', { params }).then((r) => r.data),
    unreadNotificationsCount: () => api.get('/admin/notifications/unread-count').then((r) => r.data),
    markNotificationRead: (id: string | number) => api.patch(`/admin/notifications/${id}/read`).then((r) => r.data),
    markAllNotificationsRead: () => api.post('/admin/notifications/read-all').then((r) => r.data),
    createNotification: (payload: Record<string, unknown>, reauthToken?: string) =>
      api.post('/admin/notifications', payload, reauthHeaders(reauthToken)).then((r) => r.data),
    deleteNotification: (id: string | number, reauthToken?: string) =>
      api.delete(`/admin/notifications/${id}`, reauthHeaders(reauthToken)).then((r) => r.data),
    broadcastWebPush: (payload: { title: string; body: string; url?: string }, reauthToken?: string) =>
      api.post('/push/broadcast', payload, reauthHeaders(reauthToken)).then((r) => r.data),

    newsletterSubscribers: () => api.get('/admin/newsletter/subscribers').then((r) => r.data),
    stockAlertSubscribers: () => api.get('/admin/stock-alerts/subscribers').then((r) => r.data),
    pendingQa: () => api.get('/admin/qa/pending').then((r) => r.data),

    // ─── #32 CRM Intel, #33 AI Analytics, #34 AI Marketing, #35 Ads, #36 SEO ─
    aiInsights: () => api.get('/admin/intelligence/insights').then((r) => r.data),
    crmOverview: () => api.get('/admin/intelligence/overview').then((r) => r.data),
    crmChurn: (params?: { limit?: number; minScore?: number }) =>
      api.get('/admin/intelligence/churn', { params }).then((r) => r.data),
    crmSegments: () => api.get('/admin/intelligence/segments').then((r) => r.data),
    crmClv: (params?: { limit?: number }) => api.get('/admin/intelligence/clv', { params }).then((r) => r.data),
    crmDeals: (params?: { pipelineId?: string; status?: string }) =>
      api.get('/admin/intelligence/deals', { params }).then((r) => r.data),
    createCrmDeal: (payload: Record<string, unknown>) => api.post('/admin/intelligence/deals', payload).then((r) => r.data),
    updateCrmDeal: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/intelligence/deals/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteCrmDeal: (id: string) => api.delete(`/admin/intelligence/deals/${encodeURIComponent(id)}`).then((r) => r.data),
    recomputeIntelligence: () => api.post('/admin/intelligence/recompute').then((r) => r.data),

    aiForecast: (days = 30) => api.get('/admin/intelligence/forecast', { params: { days } }).then((r) => r.data),
    aiCohorts: () => api.get('/admin/intelligence/cohorts').then((r) => r.data),
    aiRestock: () => api.get('/admin/intelligence/restock').then((r) => r.data),
    aiAbandonedCarts: () => api.get('/admin/intelligence/abandoned-carts').then((r) => r.data),

    marketingCampaigns: (params?: { status?: string }) =>
      api.get('/admin/marketing/campaigns', { params }).then((r) => r.data),
    createMarketingCampaign: (payload: Record<string, unknown>) =>
      api.post('/admin/marketing/campaigns', payload).then((r) => r.data),
    updateMarketingCampaign: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/marketing/campaigns/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteMarketingCampaign: (id: string) =>
      api.delete(`/admin/marketing/campaigns/${encodeURIComponent(id)}`).then((r) => r.data),
    previewMarketingAudience: (payload: Record<string, unknown>) =>
      api.post('/admin/marketing/audience/preview', payload).then((r) => r.data),
    enrollMarketingCampaign: (id: string) =>
      api.post(`/admin/marketing/campaigns/${encodeURIComponent(id)}/enroll`).then((r) => r.data),
    generateMarketingCopy: (payload: Record<string, unknown>) =>
      api.post('/admin/marketing/generate', payload).then((r) => r.data),

    adsOverview: () => api.get('/admin/ads/overview').then((r) => r.data),
    adsCampaigns: (params?: { platform?: string; status?: string }) =>
      api.get('/admin/ads/campaigns', { params }).then((r) => r.data),
    createAdCampaign: (payload: Record<string, unknown>) => api.post('/admin/ads/campaigns', payload).then((r) => r.data),
    updateAdCampaign: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/ads/campaigns/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteAdCampaign: (id: string) => api.delete(`/admin/ads/campaigns/${encodeURIComponent(id)}`).then((r) => r.data),
    adsCatalog: () => api.get('/admin/ads/catalog').then((r) => r.data),
    syncAdsCatalog: () => api.post('/admin/ads/catalog/sync').then((r) => r.data),
    adsTracking: () => api.get('/admin/ads/tracking').then((r) => r.data),

    seoOverview: () => api.get('/admin/seo/overview').then((r) => r.data),
    seoMetadata: (params?: { entityType?: string; limit?: number; offset?: number }) =>
      api.get('/admin/seo/metadata', { params }).then((r) => r.data),
    seoGenerate: (payload: { entityType: string; entityId: string; locale?: string; persist?: boolean }) =>
      api.post('/admin/seo/generate', payload).then((r) => r.data),
    seoBulkGenerate: (payload: { entityType: string; limit?: number; locale?: string }) =>
      api.post('/admin/seo/bulk-generate', payload).then((r) => r.data),
    seoPingSitemap: () => api.post('/admin/seo/sitemap/ping').then((r) => r.data),

    // ─── #37 Applications, #38 Team, #39 Verification, #40 Perms, #41 Audit, #42 Security, #43 Settings ─
    wholesaleApplications: (params?: { status?: string; page?: number }) =>
      api.get('/admin/applications/wholesale', { params }).then((r) => r.data),
    updateWholesaleApplication: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/applications/wholesale/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    businessInquiries: (params?: { page?: number }) =>
      api.get('/admin/applications/business-inquiries', { params }).then((r) => r.data),
    updateBusinessInquiry: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/applications/partner-requests/${encodeURIComponent(id)}`, payload).then((r) => r.data),

    teamMembers: (params?: { page?: number }) => api.get('/admin/team/members', { params }).then((r) => r.data),
    addTeamMember: (payload: Record<string, unknown>) => api.post('/admin/team/members', payload).then((r) => r.data),
    updateTeamMember: (id: string | number, payload: Record<string, unknown>) =>
      api.put(`/admin/team/members/${encodeURIComponent(String(id))}`, payload).then((r) => r.data),
    resetTeamMemberPassword: (id: string | number, password: string, reauthToken?: string) =>
      api
        .put(`/admin/team/members/${encodeURIComponent(String(id))}/password`, { password }, reauthHeaders(reauthToken))
        .then((r) => r.data),
    deactivateTeamMember: (id: string | number, reauthToken?: string) =>
      api.delete(`/admin/team/members/${encodeURIComponent(String(id))}`, reauthHeaders(reauthToken)).then((r) => r.data),
    teamMemberSessions: (id: string | number) =>
      api.get(`/admin/team/members/${encodeURIComponent(String(id))}/sessions`).then((r) => r.data),
    revokeTeamMemberSessions: (id: string | number) =>
      api.post(`/admin/team/members/${encodeURIComponent(String(id))}/sessions/revoke-all`).then((r) => r.data),

    pendingApprovals: (status: 'pending' | 'approved' | 'rejected' = 'pending') =>
      api.get('/admin/governance/pending', { params: { status } }).then((r) => r.data),
    reviewPendingApproval: (id: string | number, payload: { approve: boolean; note?: string }) =>
      api.post(`/admin/governance/pending/${encodeURIComponent(String(id))}/review`, payload).then((r) => r.data),

    allRolePermissions: () => api.get('/admin/governance/permissions/all').then((r) => r.data),
    rolePermissions: (role: 'admin' | 'staff') =>
      api.get(`/admin/governance/permissions/${role}`).then((r) => r.data),
    updateRolePermissions: (role: 'admin' | 'staff', permissions: Record<string, Record<string, boolean>>) =>
      api.put(`/admin/governance/permissions/${role}`, { permissions }).then((r) => r.data),

    auditLogs: (params?: Record<string, string | number>) => api.get('/admin/audit-logs', { params }).then((r) => r.data),
    globalSettings: () => api.get('/admin/global-settings').then((r) => r.data),
    updateGlobalSettings: (payload: Record<string, unknown>) =>
      api.put('/admin/global-settings', payload).then((r) => r.data),
  };
}
