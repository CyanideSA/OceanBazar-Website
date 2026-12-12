/** Read a renamed storage key, copying a legacy oceanbazar value forward once. */
export function readMigrated(storage, key, legacyKey) {
  try {
    const current = storage.getItem(key);
    if (current != null && current !== "") return current;
    const legacy = storage.getItem(legacyKey);
    if (legacy != null && legacy !== "") {
      storage.setItem(key, legacy);
      storage.removeItem(legacyKey);
      return legacy;
    }
  } catch {
    /* private mode or blocked storage */
  }
  return null;
}

export function writeMigrated(storage, key, legacyKey, value) {
  try {
    if (value == null || value === "") {
      storage.removeItem(key);
    } else {
      storage.setItem(key, String(value));
    }
    storage.removeItem(legacyKey);
  } catch {
    /* ignore */
  }
}

export function removeMigrated(storage, key, legacyKey) {
  try {
    storage.removeItem(key);
    storage.removeItem(legacyKey);
  } catch {
    /* ignore */
  }
}
