/**
 * Role model (aligned with backend admin JWT roles):
 * - SUPER_ADMIN — full access (including deleting admin accounts, revoking sessions, downloading DB backups).
 * - ADMIN — operational + P&L/finance/settings access; cannot delete admins or download raw DB dumps.
 * - MODERATOR — manages orders, incomplete orders, products (without Cost Price), inventory, reviews, Q&A, chat, blog, synonyms; STRICTLY BLOCKED from P&L, Expenses, Finance & VAT, Settings, Team, Backups.
 * - FINANCE — read/write finance, P&L, expenses, payments, returns.
 * - STAFF / WAREHOUSE — scoped operational access.
 */
const PERMISSIONS = {
  dashboard:        { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "FINANCE", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  products:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN", "ADMIN"] },
  catalog:          { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN", "ADMIN"] },
  brands:           { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN"] },
  tags:             { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN", "ADMIN"] },
  trustBadges:      { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"], delete: ["SUPER_ADMIN", "ADMIN"] },
  blog:             { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN", "ADMIN"] },
  customers:        { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], delete: ["SUPER_ADMIN", "ADMIN"] },
  inventory:        { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF", "WAREHOUSE"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "WAREHOUSE"] },
  stockForecast:    { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "WAREHOUSE"], edit: ["SUPER_ADMIN", "ADMIN", "WAREHOUSE"] },
  warehouses:       { view: ["SUPER_ADMIN", "ADMIN", "STAFF", "WAREHOUSE"], edit: ["SUPER_ADMIN", "ADMIN", "WAREHOUSE"] },
  delivery:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF", "WAREHOUSE"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF", "WAREHOUSE"], delete: ["SUPER_ADMIN", "ADMIN"] },
  orders:           { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "FINANCE", "STAFF", "WAREHOUSE"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF", "WAREHOUSE"] },
  incompleteOrders: { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  orderOps:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
  payments:         { view: ["SUPER_ADMIN", "ADMIN", "FINANCE", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "FINANCE"] },
  financeVat:       { view: ["SUPER_ADMIN", "ADMIN", "FINANCE"], edit: ["SUPER_ADMIN", "ADMIN", "FINANCE"] },
  netPnl:           { view: ["SUPER_ADMIN", "ADMIN", "FINANCE"], edit: ["SUPER_ADMIN", "ADMIN", "FINANCE"] },
  reviews:          { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], moderate: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  qa:               { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], moderate: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  returns:          { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "FINANCE", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], refund: ["SUPER_ADMIN", "ADMIN", "FINANCE"] },
  coupons:          { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  analytics:        { view: ["SUPER_ADMIN", "ADMIN", "FINANCE", "STAFF"] },
  chat:             { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], reply: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  notifications:    { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], send: ["SUPER_ADMIN", "ADMIN"] },
  email:            { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], send: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  meta:             { view: ["SUPER_ADMIN", "ADMIN", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  customerTimeline: { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  integrations:     { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"] },
  landingPages:     { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
  adsPages:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
  seo:              { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
  crmIntelligence:  { view: ["SUPER_ADMIN", "ADMIN", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  analyticsAi:      { view: ["SUPER_ADMIN", "ADMIN", "STAFF"] },
  aiMarketing:      { view: ["SUPER_ADMIN", "ADMIN", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  advertising:      { view: ["SUPER_ADMIN", "ADMIN", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  engagement:       { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  disputes:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  audit:            { view: ["SUPER_ADMIN", "ADMIN"] },
  adminUsers:       { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"], delete: ["SUPER_ADMIN"] },
  applications:     { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"] },
  settings:         { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"] },
  growthOps:        { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"] },
  security:         { view: ["SUPER_ADMIN", "ADMIN"], edit: ["SUPER_ADMIN", "ADMIN"] },
  obPoints:         { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  tickets:          { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], reply: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  clientErrors:     { view: ["SUPER_ADMIN", "ADMIN", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN"] },
  abTests:          { view: ["SUPER_ADMIN", "ADMIN", "STAFF"] },
  flashSales:       { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"], edit: ["SUPER_ADMIN", "ADMIN", "MODERATOR"] },
  pendingApprovals: { view: ["SUPER_ADMIN"], edit: ["SUPER_ADMIN"] },
  searchAnalytics:  { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "STAFF"] },
  rolePermissions:  { view: ["SUPER_ADMIN"], edit: ["SUPER_ADMIN"] },
  helpGuide:        { view: ["SUPER_ADMIN", "ADMIN", "MODERATOR", "FINANCE", "WAREHOUSE", "STAFF"] },
};

export const PERMISSION_CATALOG = Object.entries(PERMISSIONS).map(([module, actions]) => ({
  module,
  actions: Object.keys(actions),
}));

let customRoleOverrides = {};

export function setCustomRolePermissions(map) {
  customRoleOverrides = map || {};
}

export function canSeeProfit(role) {
  const r = String(role || "").toUpperCase();
  return r === "SUPER_ADMIN" || r === "ADMIN" || r === "FINANCE";
}

export function hasPermission(role, module, action = "view") {
  const normalizedRole = String(role || "").toUpperCase();
  if (normalizedRole === "SUPER_ADMIN") return true;

  const override = customRoleOverrides[normalizedRole.toLowerCase()]?.[module]?.[action];
  if (override !== undefined) return Boolean(override);

  const modulePerms = PERMISSIONS[module];
  if (!modulePerms) return false;
  const allowed = modulePerms[action];
  if (!allowed) return false;
  return allowed.includes(normalizedRole);
}

export function getAccessibleModules(role) {
  const normalizedRole = String(role || "").toUpperCase();
  return Object.entries(PERMISSIONS)
    .filter(([key]) => hasPermission(normalizedRole, key, "view"))
    .map(([key]) => key);
}

export default PERMISSIONS;
