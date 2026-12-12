import { readMigrated, removeMigrated, writeMigrated } from "./storageMigrate";

const TOKEN_KEY = "bloomingbuy_admin_token";
const USER_KEY = "bloomingbuy_admin_user";
const LEGACY_TOKEN_KEY = "oceanbazar_admin_token";
const LEGACY_USER_KEY = "oceanbazar_admin_user";

export function getToken() {
  return readMigrated(localStorage, TOKEN_KEY, LEGACY_TOKEN_KEY) || "";
}

export function getAdminUser() {
  try {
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

export function clearSession() {
  removeMigrated(localStorage, TOKEN_KEY, LEGACY_TOKEN_KEY);
  removeMigrated(localStorage, USER_KEY, LEGACY_USER_KEY);
}
