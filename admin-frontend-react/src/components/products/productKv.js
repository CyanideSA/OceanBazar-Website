/** Turn specifications / attributesExtra into editable key/value rows.
 *  Accepts a JSON string or an already-parsed array/object. Never JSON.parse an object.
 *  `preserve` means the original value had content we could not represent — callers must not null it out.
 */
export function parseKvField(raw) {
  if (raw == null || raw === "") return { rows: [], preserve: false };

  let parsed = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return { rows: [], preserve: false };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { rows: [], preserve: true };
    }
  } else if (typeof raw !== "object") {
    return { rows: [], preserve: true };
  }

  if (Array.isArray(parsed)) {
    const rows = parsed.map(rowFromItem).filter(Boolean);
    return { rows, preserve: parsed.length > 0 && rows.length === 0 };
  }

  if (parsed && typeof parsed === "object") {
    const keys = Object.keys(parsed);
    const pairKeys = new Set(["key", "attrKey", "name", "label", "value", "attrValue", "val"]);
    const onlyPair = keys.length > 0 && keys.every((k) => pairKeys.has(k));
    const direct = rowFromItem(parsed);
    if (onlyPair && direct) return { rows: [direct], preserve: false };
    const rows = Object.entries(parsed)
      .map(([k, v]) => ({ key: k, value: kvValue(v) }))
      .filter((r) => r.key.trim());
    return { rows, preserve: keys.length > 0 && rows.length === 0 };
  }

  return { rows: [], preserve: true };
}

/** Rows to send on create. Empty becomes null. Does not stringify (API stores JSON). */
export function kvRowsToPayload(rows) {
  const filled = normalizeRows(rows);
  return filled.length ? filled : null;
}

/** Rows to send on update. Returns undefined to omit the field and keep the stored value. */
export function kvRowsForUpdate(rows, preserveOriginal) {
  const filled = normalizeRows(rows);
  if (filled.length) return filled;
  if (preserveOriginal) return undefined;
  return null;
}

function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => ({
      key: String(r?.key ?? r?.attrKey ?? r?.name ?? "").trim(),
      value: kvValue(r?.value ?? r?.attrValue ?? r?.val),
    }))
    .filter((r) => r.key);
}

function rowFromItem(item) {
  if (item == null) return null;
  if (typeof item !== "object") {
    const key = String(item).trim();
    return key ? { key, value: "" } : null;
  }
  const key = item.key ?? item.attrKey ?? item.name ?? item.label;
  const value = item.value ?? item.attrValue ?? item.val;
  if (key == null && value == null) return null;
  const keyStr = String(key ?? "").trim();
  if (!keyStr && !kvValue(value).trim()) return null;
  return { key: keyStr, value: kvValue(value) };
}

function kvValue(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  try { return JSON.stringify(v); } catch { return ""; }
}
