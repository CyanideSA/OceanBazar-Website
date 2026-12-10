/** Mirrors frontend/lib/passwordRules.ts for lite register. */
function validatePassword(password) {
  const errors = [];
  const pw = String(password || '');
  if (pw.length < 8) errors.push('At least 8 characters');
  if (!/[A-Z]/.test(pw)) errors.push('At least one uppercase letter');
  if (!/[a-z]/.test(pw)) errors.push('At least one lowercase letter');
  if (!/\d/.test(pw)) errors.push('At least one number');
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw)) errors.push('At least one symbol');
  return { valid: errors.length === 0, errors };
}

function isValidBdMobile(raw) {
  const { normalizeAuthTarget } = require('./authNormalize');
  const n = normalizeAuthTarget(raw);
  return /^\+8801[3-9]\d{8}$/.test(n);
}

module.exports = { validatePassword, isValidBdMobile };
