import { readMigrated, removeMigrated, writeMigrated } from "./storageMigrate";

const KEY = "bloomingbuy_admin_reauth";
const LEGACY_KEY = "oceanbazar_admin_reauth";

export function setReauthToken(token, expiresInSec = 300) {
  const exp = Date.now() + Math.max(30, Number(expiresInSec || 300)) * 1000;
  writeMigrated(sessionStorage, KEY, LEGACY_KEY, JSON.stringify({ token, exp }));
}

export function getReauthToken() {
  try {
    const raw = readMigrated(sessionStorage, KEY, LEGACY_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.exp) return "";
    if (Date.now() >= Number(parsed.exp)) {
      removeMigrated(sessionStorage, KEY, LEGACY_KEY);
      return "";
    }
    return String(parsed.token);
  } catch {
    return "";
  }
}

export function clearReauthToken() {
  removeMigrated(sessionStorage, KEY, LEGACY_KEY);
}
