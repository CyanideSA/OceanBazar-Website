import { readMigrated, removeMigrated, writeMigrated } from "./storageMigrate";

const TOKEN_KEY = "bloomingbuy_admin_token";
const USER_KEY = "bloomingbuy_admin_user";
const LEGACY_TOKEN_KEY = "oceanbazar_admin_token";
const LEGACY_USER_KEY = "oceanbazar_admin_user";

export function isAdminTokenExpired(token) {
  if (!token || typeof token !== "string") return true;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    let payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (payload.length % 4) payload += "=";
    const decoded = JSON.parse(atob(payload));
    const exp = Number(decoded?.exp || 0);
    if (!Number.isFinite(exp) || exp <= 0) return false;
    return exp * 1000 <= Date.now() + 10_000;
  } catch {
    return false;
  }
}

export function clearSession() {
  removeMigrated(localStorage, TOKEN_KEY, LEGACY_TOKEN_KEY);
  removeMigrated(localStorage, USER_KEY, LEGACY_USER_KEY);
}

export function getToken() {
  const token = readMigrated(localStorage, TOKEN_KEY, LEGACY_TOKEN_KEY) || "";
  if (token && isAdminTokenExpired(token)) {
    clearSession();
    return "";
  }
  return token;
}

export function getAdminUser() {
  try {
    const token = getToken();
    if (!token) return null;
    const raw = readMigrated(localStorage, USER_KEY, LEGACY_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(token, admin) {
  writeMigrated(localStorage, TOKEN_KEY, LEGACY_TOKEN_KEY, token || "");
  writeMigrated(localStorage, USER_KEY, LEGACY_USER_KEY, JSON.stringify(admin || null));
}
