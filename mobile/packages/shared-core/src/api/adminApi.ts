import type { AxiosInstance } from 'axios';
import type { AdminUserProfile, MobileBootstrapConfig } from '../types';
import { createIdempotencyKey } from './client';

function reauthHeaders(reauthToken?: string) {
  return reauthToken ? { headers: { 'x-admin-reauth-token': reauthToken } } : undefined;
}

export function createAdminSdk(api: AxiosInstance) {
  return {
    bootstrap: () => api.get<MobileBootstrapConfig>('/mobile/bootstrap').then((r) => r.data),

    // Auth + Mandatory TOTP 2FA + Step-Up Re-Auth
    login: (username: string, password: string) =>
      api.post('/admin/auth/login', { username, password }).then((r) => r.data),
    login2fa: (tempToken: string, otp: string) =>
      api.post('/admin/auth/login-2fa', { tempToken, otp }).then((r) => r.data),
    reauth: (otp: string, password?: string) =>
      api.post('/admin/auth/reauth', { otp, ...(password ? { password } : {}) }).then((r) => r.data),
    me: () => api.get<{ admin: AdminUserProfile }>('/admin/auth/me').then((r) => r.data),

    // Mobile Push & Release Version Control
    registerPushToken: (payload: { fcmToken: string; platform: 'android' | 'ios'; appVersion: string }) =>
      api.post('/admin/mobile/push-token', payload).then((r) => r.data),
    mobileConfig: () => api.get('/admin/mobile/config').then((r) => r.data),
    updateMobileConfig: (app: 'store' | 'admin', payload: Record<string, unknown>) =>
      api.put(`/admin/mobile/config/${app}`, payload).then((r) => r.data),
    testPush: () => api.post('/admin/mobile/test-push').then((r) => r.data),

    // Live Pulse Dashboard & Analytics (exact real BFF paths)
    overview: () => api.get('/admin/overview').then((r) => r.data),
    liveSnapshot: () => api.get('/admin/live/snapshot').then((r) => r.data),
    salesAnalytics: (params?: Record<string, string | number>) =>
      api.get('/admin/analytics/sales', { params }).then((r) => r.data),
    topProducts: () => api.get('/admin/analytics/top-products').then((r) => r.data),

    // Orders & Real Courier Fulfillment (COD-only aware)
    orders: (params?: Record<string, string | number>) => api.get('/admin/orders', { params }).then((r) => r.data),
    orderDetail: (id: string) => api.get(`/admin/orders/${encodeURIComponent(id)}`).then((r) => r.data),
    updateOrderStatus: (id: string, status: string, note?: string) =>
      api.patch(`/admin/orders/${encodeURIComponent(id)}/status`, { status, ...(note ? { note } : {}) }).then((r) => r.data),
    updateOrderTracking: (id: string, payload: { trackingNumber?: string; carrier?: string; courier?: string }) =>
      api.patch(`/admin/orders/${encodeURIComponent(id)}/tracking`, payload).then((r) => r.data),
    assignCourier: (payload: Record<string, unknown>) =>
      api
        .post('/admin/delivery/assign', payload, {
          headers: { 'x-idempotency-key': createIdempotencyKey('cour_assign') },
        })
        .then((r) => r.data),
    manualTracking: (payload: Record<string, unknown>) =>
      api.post('/admin/delivery/manual', payload).then((r) => r.data),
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

    // Unified Inbox: Live Chat, Tickets, Returns & Refunds, Blog Comments
    chatSessions: () => api.get('/admin/chat/sessions/all').then((r) => r.data),
    chatSession: (id: string) => api.get(`/admin/chat/sessions/${encodeURIComponent(id)}`).then((r) => r.data),
    chatClaim: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/claim`).then((r) => r.data),
    replyChat: (id: string, content: string) =>
      api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/messages`, { content }).then((r) => r.data),
    chatFinish: (id: string) => api.post(`/admin/chat/sessions/${encodeURIComponent(id)}/finish`).then((r) => r.data),

    tickets: (params?: Record<string, string | number>) => api.get('/admin/tickets', { params }).then((r) => r.data),
    ticketDetail: (id: string) => api.get(`/admin/tickets/${encodeURIComponent(id)}`).then((r) => r.data),
    replyTicket: (id: string, message: string) =>
      api.post(`/admin/tickets/${encodeURIComponent(id)}/reply`, { message }).then((r) => r.data),
    updateTicket: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/tickets/${encodeURIComponent(id)}`, payload).then((r) => r.data),

    returns: (params?: Record<string, string | number>) => api.get('/admin/returns', { params }).then((r) => r.data),
    returnDetail: (id: string) => api.get(`/admin/returns/${encodeURIComponent(id)}`).then((r) => r.data),
    updateReturn: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/returns/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    refundReturn: (id: string, payload: Record<string, unknown>, reauthToken?: string) =>
      api.post(`/admin/returns/${encodeURIComponent(id)}/refund`, payload, reauthHeaders(reauthToken)).then((r) => r.data),

    // Catalog, Products CRUD, Categories, Brands, Tags, Trust Badges, Inventory
    products: (params?: Record<string, string | number>) => api.get('/admin/products', { params }).then((r) => r.data),
    productDetail: (id: string) => api.get(`/admin/products/${encodeURIComponent(id)}/detail`).then((r) => r.data),
    createProduct: (payload: Record<string, unknown>) => api.post('/admin/products', payload).then((r) => r.data),
    updateProduct: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/products/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteProduct: (id: string) => api.delete(`/admin/products/${encodeURIComponent(id)}`).then((r) => r.data),
    duplicateProduct: (id: string) => api.post(`/admin/products/${encodeURIComponent(id)}/duplicate`).then((r) => r.data),
    adjustInventory: (id: string, delta: number, reason: string) =>
      api.post(`/admin/inventory/${encodeURIComponent(id)}/adjust`, { delta, reason }).then((r) => r.data),
    lowStockItems: () => api.get('/admin/inventory/low-stock').then((r) => r.data),

    categories: () => api.get('/admin/categories').then((r) => r.data),
    createCategory: (payload: Record<string, unknown>) => api.post('/admin/categories', payload).then((r) => r.data),

    tagGroups: () => api.get('/admin/tag-groups').then((r) => r.data),
    createTag: (payload: { nameEn: string; nameBn?: string }) => api.post('/admin/tags', payload).then((r) => r.data),
    setProductTags: (productId: string, tagIds: number[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/tags`, { tagIds }).then((r) => r.data),

    productOptions: (productId: string) => api.get(`/admin/products/${encodeURIComponent(productId)}/options`).then((r) => r.data),
    replaceProductOptions: (productId: string, options: unknown[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/options`, { options }).then((r) => r.data),
    productVariants: (productId: string) => api.get(`/admin/products/${encodeURIComponent(productId)}/variants`).then((r) => r.data),
    replaceProductVariants: (productId: string, variants: unknown[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/variants`, { variants }).then((r) => r.data),

    notifications: () => api.get('/admin/notifications').then((r) => r.data),
    unreadNotificationsCount: () => api.get('/admin/notifications/unread-count').then((r) => r.data),
    markNotificationRead: (id: string | number) => api.patch(`/admin/notifications/${id}/read`).then((r) => r.data),

    brands: () => api.get('/admin/brands').then((r) => r.data),
    createBrand: (payload: Record<string, unknown>) => api.post('/admin/brands', payload).then((r) => r.data),
    updateBrand: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/brands/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteBrand: (id: string) => api.delete(`/admin/brands/${encodeURIComponent(id)}`).then((r) => r.data),

    trustBadges: () => api.get('/admin/trust-badges').then((r) => r.data),
    createTrustBadge: (payload: Record<string, unknown>) => api.post('/admin/trust-badges', payload).then((r) => r.data),
    updateTrustBadge: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/trust-badges/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteTrustBadge: (id: string) => api.delete(`/admin/trust-badges/${encodeURIComponent(id)}`).then((r) => r.data),
    setProductTrustBadges: (productId: string, badgeIds: string[]) =>
      api.put(`/admin/products/${encodeURIComponent(productId)}/trust-badges`, { badgeIds }).then((r) => r.data),

    // Blooming Blog Management (full CRUD + comments)
    blogPosts: (params?: Record<string, string | number>) => api.get('/admin/blog/posts', { params }).then((r) => r.data),
    createBlogPost: (payload: Record<string, unknown>) => api.post('/admin/blog/posts', payload).then((r) => r.data),
    updateBlogPost: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/blog/posts/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    deleteBlogPost: (id: string) => api.delete(`/admin/blog/posts/${encodeURIComponent(id)}`).then((r) => r.data),
    toggleBlogPin: (id: string, isPinned: boolean) =>
      api.patch(`/admin/blog/posts/${encodeURIComponent(id)}/pin`, { isPinned }).then((r) => r.data),
    blogComments: (params?: Record<string, string | number>) => api.get('/admin/blog/comments', { params }).then((r) => r.data),
    replyBlogComment: (id: string, body: string) =>
      api.post(`/admin/blog/comments/${encodeURIComponent(id)}/reply`, { body }).then((r) => r.data),
    setBlogCommentStatus: (id: string, status: 'visible' | 'hidden') =>
      api.patch(`/admin/blog/comments/${encodeURIComponent(id)}/status`, { status }).then((r) => r.data),
    deleteBlogComment: (id: string) => api.delete(`/admin/blog/comments/${encodeURIComponent(id)}`).then((r) => r.data),

    // Customers 360 & Wholesale Approvals
    customers: (params?: Record<string, string | number>) => api.get('/admin/customers', { params }).then((r) => r.data),
    customer360: (id: string) => api.get(`/admin/customers/${encodeURIComponent(id)}/360`).then((r) => r.data),
    patchCustomerAccountStatus: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/customers/${encodeURIComponent(id)}/account-status`, payload).then((r) => r.data),
    wholesaleApplications: () => api.get('/admin/applications/wholesale').then((r) => r.data),
    updateWholesaleApplication: (id: string, payload: Record<string, unknown>) =>
      api.patch(`/admin/applications/wholesale/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    approveWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/approve`).then((r) => r.data),
    revokeWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/revoke`).then((r) => r.data),

    // Finance & VAT (exact real BFF paths!)
    financeVat: (days = 30) => api.get('/admin/finance/vat-summary', { params: { days } }).then((r) => r.data),
    taxPolicy: () => api.get('/admin/finance/tax-policy').then((r) => r.data),
    updateTaxPolicy: (payload: Record<string, unknown>) => api.put('/admin/finance/tax-policy', payload).then((r) => r.data),

    // Flash Sales, Coupons, Bloom Points, Team & RBAC, Settings, Brevo Email, Audit
    flashSales: () => api.get('/admin/marketing/campaigns').then((r) => r.data),
    coupons: () => api.get('/admin/coupons').then((r) => r.data),
    createCoupon: (payload: Record<string, unknown>) => api.post('/admin/coupons', payload).then((r) => r.data),
    updateCoupon: (id: string | number, payload: Record<string, unknown>) =>
      api.put(`/admin/coupons/${encodeURIComponent(String(id))}`, payload).then((r) => r.data),
    deleteCoupon: (id: string | number) =>
      api.delete(`/admin/coupons/${encodeURIComponent(String(id))}`).then((r) => r.data),

    obPointsOverview: () => api.get('/admin/ob-points').then((r) => r.data),
    adjustObPoints: (payload: { userId: string; points: number; reason: string }) =>
      api.put('/admin/ob-points/adjust', payload).then((r) => r.data),

    teamMembers: () => api.get('/admin/team/members').then((r) => r.data),
    addTeamMember: (payload: Record<string, unknown>) => api.post('/admin/team/members', payload).then((r) => r.data),
    revokeTeamMemberSessions: (id: string) =>
      api.post(`/admin/team/members/${encodeURIComponent(id)}/sessions/revoke-all`).then((r) => r.data),

    brevoStatus: () => api.get('/admin/email/status').then((r) => r.data),
    brevoEmails: () => api.get('/admin/email/logs').then((r) => r.data),
    brevoSend: (payload: { to: string; subject: string; body?: string; html?: string; text?: string; from?: string }) =>
      api.post('/admin/email/send', payload).then((r) => r.data),

    auditLogs: (params?: Record<string, string | number>) => api.get('/admin/audit-logs', { params }).then((r) => r.data),
    globalSettings: () => api.get('/admin/global-settings').then((r) => r.data),
    updateGlobalSettings: (payload: Record<string, unknown>) =>
      api.put('/admin/global-settings', payload).then((r) => r.data),
  };
}
