import type { AxiosInstance } from 'axios';
import type { AdminUserProfile, MobileBootstrapConfig } from '../types';
import { createIdempotencyKey } from './client';

export function createAdminSdk(api: AxiosInstance) {
  return {
    bootstrap: () => api.get<MobileBootstrapConfig>('/mobile/bootstrap').then((r) => r.data),

    // Auth + Mandatory TOTP 2FA + Step-Up Re-Auth
    login: (username: string, password: string) =>
      api.post('/admin/auth/login', { username, password }).then((r) => r.data),
    login2fa: (tempToken: string, otp: string) =>
      api.post('/admin/auth/login-2fa', { tempToken, otp }).then((r) => r.data),
    reauth: (otp: string) => api.post('/admin/auth/reauth', { otp }).then((r) => r.data),
    me: () => api.get<{ admin: AdminUserProfile }>('/admin/auth/me').then((r) => r.data),

    // Mobile Push & Release Version Control
    registerPushToken: (payload: { fcmToken: string; platform: 'android' | 'ios'; appVersion: string }) =>
      api.post('/admin/mobile/push-token', payload).then((r) => r.data),
    mobileConfig: () => api.get('/admin/mobile/config').then((r) => r.data),
    updateMobileConfig: (app: 'store' | 'admin', payload: Record<string, unknown>) =>
      api.put(`/admin/mobile/config/${app}`, payload).then((r) => r.data),
    testPush: () => api.post('/admin/mobile/test-push').then((r) => r.data),

    // Live Pulse Dashboard
    liveSnapshot: () => api.get('/admin/live/snapshot').then((r) => r.data),
    overview: () => api.get('/admin/overview').then((r) => r.data),

    // Orders & Courier Fulfillment (COD-only aware)
    orders: (params?: Record<string, string | number>) => api.get('/admin/orders', { params }).then((r) => r.data),
    orderDetail: (id: string) => api.get(`/admin/orders/${encodeURIComponent(id)}`).then((r) => r.data),
    updateOrderStatus: (id: string, status: string) =>
      api.patch(`/admin/orders/${encodeURIComponent(id)}/status`, { status }).then((r) => r.data),
    bookCourier: (provider: 'pathao' | 'steadfast' | 'redx' | 'paperfly' | 'manual', payload: Record<string, unknown>) =>
      api.post(`/admin/delivery/${provider}/book`, payload, {
        headers: { 'x-idempotency-key': createIdempotencyKey(`cour_${provider}`) },
      }).then((r) => r.data),

    // Unified Inbox: Live Chat, Tickets, Returns, Blog Comments
    chatSessions: () => api.get('/admin/chat/sessions').then((r) => r.data),
    chatMessages: (id: string) => api.get(`/admin/chat/sessions/${id}/messages`).then((r) => r.data),
    replyChat: (id: string, content: string) =>
      api.post(`/admin/chat/sessions/${id}/messages`, { content }).then((r) => r.data),
    tickets: () => api.get('/admin/tickets').then((r) => r.data),
    returns: () => api.get('/admin/returns').then((r) => r.data),

    // Catalog, Stock, Brands, Tags, Trust Badges
    products: (params?: Record<string, string | number>) => api.get('/admin/products', { params }).then((r) => r.data),
    productDetail: (id: string) => api.get(`/admin/products/${encodeURIComponent(id)}/detail`).then((r) => r.data),
    createProduct: (payload: Record<string, unknown>) => api.post('/admin/products', payload).then((r) => r.data),
    updateProduct: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/products/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    adjustInventory: (id: string, delta: number, reason: string) =>
      api.post(`/admin/inventory/${encodeURIComponent(id)}/adjust`, { delta, reason }).then((r) => r.data),
    brands: () => api.get('/admin/brands').then((r) => r.data),
    updateBrand: (id: string, payload: Record<string, unknown>) =>
      api.put(`/admin/brands/${encodeURIComponent(id)}`, payload).then((r) => r.data),
    trustBadges: () => api.get('/admin/trust-badges').then((r) => r.data),

    // Blooming Blog Management
    blogPosts: (params?: Record<string, string | number>) => api.get('/admin/blog/posts', { params }).then((r) => r.data),
    toggleBlogPin: (id: string, isPinned: boolean) =>
      api.patch(`/admin/blog/posts/${encodeURIComponent(id)}/pin`, { isPinned }).then((r) => r.data),
    blogComments: (params?: Record<string, string | number>) => api.get('/admin/blog/comments', { params }).then((r) => r.data),
    replyBlogComment: (id: string, body: string) =>
      api.post(`/admin/blog/comments/${encodeURIComponent(id)}/reply`, { body }).then((r) => r.data),
    setBlogCommentStatus: (id: string, status: 'visible' | 'hidden') =>
      api.patch(`/admin/blog/comments/${encodeURIComponent(id)}/status`, { status }).then((r) => r.data),

    // Customers, Wholesale Approvals, Finance & VAT, Flash Sales, Coupons, Brevo Email
    customers: (params?: Record<string, string | number>) => api.get('/admin/customers', { params }).then((r) => r.data),
    wholesaleApplications: () => api.get('/admin/applications').then((r) => r.data),
    approveWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/approve`).then((r) => r.data),
    revokeWholesale: (id: string) => api.post(`/admin/wholesale/${encodeURIComponent(id)}/revoke`).then((r) => r.data),
    financeVat: () => api.get('/admin/finance/vat-summary').then((r) => r.data),
    updateVatPolicy: (payload: Record<string, unknown>) => api.put('/admin/finance/vat-policy', payload).then((r) => r.data),
    flashSales: () => api.get('/admin/marketing/flash-sales').then((r) => r.data),
    coupons: () => api.get('/admin/coupons').then((r) => r.data),
    brevoEmails: () => api.get('/admin/email/logs').then((r) => r.data),
    auditLogs: () => api.get('/admin/audit-logs').then((r) => r.data),
    globalSettings: () => api.get('/admin/global-settings').then((r) => r.data),
  };
}
