export const ADMIN_PERMISSIONS: Record<string, Record<string, string[]>> = {
  dashboard: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  products: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  catalog: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  brands: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN'] },
  tags: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  trustBadges: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  blog: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  customers: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  inventory: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'], edit: ['SUPER_ADMIN', 'ADMIN', 'WAREHOUSE'] },
  warehouses: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'], edit: ['SUPER_ADMIN', 'ADMIN', 'WAREHOUSE'] },
  delivery: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'], delete: ['SUPER_ADMIN', 'ADMIN'] },
  orders: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF', 'WAREHOUSE'] },
  payments: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  financeVat: { view: ['SUPER_ADMIN', 'ADMIN'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  reviews: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], moderate: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  qa: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], moderate: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  returns: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], refund: ['SUPER_ADMIN', 'ADMIN'] },
  coupons: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  analytics: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  chat: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], reply: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  notifications: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], send: ['SUPER_ADMIN', 'ADMIN'] },
  email: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], send: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  meta: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  customerTimeline: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  integrations: { view: ['SUPER_ADMIN', 'ADMIN'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  seo: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  crmIntelligence: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  analyticsAi: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  aiMarketing: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  engagement: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  disputes: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  audit: { view: ['SUPER_ADMIN', 'ADMIN'] },
  adminUsers: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'], delete: ['SUPER_ADMIN'] },
  applications: { view: ['SUPER_ADMIN', 'ADMIN'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  settings: { view: ['SUPER_ADMIN', 'ADMIN'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  security: { view: ['SUPER_ADMIN', 'ADMIN'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  obPoints: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  tickets: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], reply: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  clientErrors: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  abTests: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  flashSales: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  advertising: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'], edit: ['SUPER_ADMIN', 'ADMIN'] },
  pendingApprovals: { view: ['SUPER_ADMIN'], edit: ['SUPER_ADMIN'] },
  searchAnalytics: { view: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  rolePermissions: { view: ['SUPER_ADMIN'], edit: ['SUPER_ADMIN'] },
};

export const ADMIN_PERMISSION_CATALOG = Object.entries(ADMIN_PERMISSIONS).map(([module, actions]) => ({
  module,
  actions: Object.keys(actions),
}));

let customOverrides: Record<string, Record<string, Record<string, boolean>>> = {};

export function setCustomAdminRolePermissions(map: Record<string, Record<string, Record<string, boolean>>> | null | undefined) {
  customOverrides = map || {};
}

export function hasAdminPermission(role: string | undefined, moduleKey: string, action = 'view'): boolean {
  const normalized = String(role || '').toUpperCase();
  if (normalized === 'SUPER_ADMIN') return true;
  const override = customOverrides[normalized.toLowerCase()]?.[moduleKey]?.[action];
  if (override !== undefined) return Boolean(override);
  const allowed = ADMIN_PERMISSIONS[moduleKey]?.[action];
  return Array.isArray(allowed) ? allowed.includes(normalized) : false;
}
