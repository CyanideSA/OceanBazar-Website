import { readMigrated, removeMigrated, writeMigrated } from "./storageMigrate";

/**
 * Admin deep-link helpers — sessionStorage + module navigation.
 * App.jsx consumes these keys on module switch / mount.
 * Legacy oceanbazar_* keys are copied once, then removed.
 */
const LEGACY_DEEP_LINK = {
  customer: "oceanbazar_customer_detail",
  timeline: "oceanbazar_timeline_customer",
  order: "oceanbazar_order_detail",
  product: "oceanbazar_product_search",
  return: "oceanbazar_return_detail",
  payment: "oceanbazar_payment_detail",
};

export const DEEP_LINK = {
  customer: "bloomingbuy_customer_detail",
  timeline: "bloomingbuy_timeline_customer",
  order: "bloomingbuy_order_detail",
  product: "bloomingbuy_product_search",
  return: "bloomingbuy_return_detail",
  payment: "bloomingbuy_payment_detail",
};

function legacyKey(key) {
  const name = Object.keys(DEEP_LINK).find((k) => DEEP_LINK[k] === key);
  return name ? LEGACY_DEEP_LINK[name] : null;
}

export function setDeepLink(key, value) {
  const legacy = legacyKey(key);
  if (value == null || value === "") removeMigrated(sessionStorage, key, legacy || key);
  else writeMigrated(sessionStorage, key, legacy || key, String(value));
}

export function consumeDeepLink(key) {
  const legacy = legacyKey(key);
  const value = legacy ? readMigrated(sessionStorage, key, legacy) : null;
  if (value != null) removeMigrated(sessionStorage, key, legacy || key);
  return value;
}

export function peekDeepLink(key) {
  const legacy = legacyKey(key);
  return legacy ? readMigrated(sessionStorage, key, legacy) : null;
}

/** True if value looks like a registered User.id (8-char alphanumeric). */
export function isRealUserId(id) {
  return typeof id === "string" && /^[A-Za-z0-9]{8}$/.test(id) && !id.startsWith("visitor");
}
