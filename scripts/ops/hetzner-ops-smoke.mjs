#!/usr/bin/env node
/**
 * Non-destructive Hetzner public smoke (no tokens printed).
 * Env: OB_SMOKE_BASE (default https://api.bloomingbuy.shop)
 *      OB_SMOKE_USER / OB_SMOKE_PASS for auth checks
 */
const BASE = (process.env.OB_SMOKE_BASE || 'https://api.bloomingbuy.shop').replace(/\/$/, '');
const USER = process.env.OB_SMOKE_USER || '';
const PASS = process.env.OB_SMOKE_PASS || '';

async function req(method, path, { token, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* ignore */ }
  return { status: res.status, json };
}

function log(ok, name, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  console.log(`Smoke target: ${BASE}`);
  const health = await req('GET', '/api/health');
  const healthOk = health.status === 200 && health.json?.status === 'ok';
  log(healthOk, 'public /api/health', `HTTP ${health.status}`);

  if (!USER || !PASS) {
    console.log('SKIP  auth checks (set OB_SMOKE_USER / OB_SMOKE_PASS)');
    process.exit(healthOk ? 0 : 1);
  }

  const login = await req('POST', '/api/admin/auth/login', { body: { username: USER, password: PASS } });
  const token = login.json?.token || login.json?.accessToken || null;
  log(Boolean(token) || Boolean(login.json?.requires2fa), 'admin login', token ? 'token_received' : `HTTP ${login.status}`);
  if (!token) process.exit(healthOk ? 0 : 1);

  for (const [path, name] of [
    ['/api/admin/orders?page=1&limit=1', 'orders'],
    ['/api/admin/delivery/health/summary', 'delivery health'],
    ['/api/admin/delivery/couriers', 'couriers'],
    ['/api/admin/warehouses', 'warehouses'],
    ['/api/admin/inventory?page=1&limit=1', 'inventory'],
  ]) {
    const r = await req('GET', path, { token });
    log(r.status === 200, name, `HTTP ${r.status}`);
  }
  process.exit(0);
}

main().catch((e) => { console.error('FAIL', e?.message || e); process.exit(1); });
