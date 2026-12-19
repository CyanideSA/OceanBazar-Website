import type { Request } from 'express';

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readFirebasePublicConfig() {
  return {
    apiKey: (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim(),
    authDomain: (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim(),
    appId: (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID || '').trim(),
  };
}

export function resolveLiteHandoffNext(raw: string | undefined, origin: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const next = raw.trim();
  if (/^https?:\/\/([^/]+\.)?bloomingbuy\.com(\.bd)?\/lite(\/|$)/i.test(next)) return next;
  if (next.startsWith('/lite/')) {
    const base = origin.replace(/\/$/, '');
    return `${base}${next}`;
  }
  return null;
}

export function resolveHandoffLoginUrl(
  from: string,
  locale: string,
  liteNext: string | null,
  origin: string,
): string {
  if (from === 'lite' && liteNext) {
    try {
      const u = new URL(liteNext);
      const base = u.pathname.replace(/\/$/, '');
      u.pathname = `${base}/auth/login`;
      return u.toString();
    } catch {
      /* fall through */
    }
    return `${origin.replace(/\/$/, '')}/lite/${locale}/auth/login`;
  }
  return `${origin.replace(/\/$/, '')}/${locale}/auth/login`;
}

export function googleHandoffContentSecurityPolicy(): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com",
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com",
    "object-src 'none'",
  ].join('; ');
}

export function buildGoogleHandoffHtml(req: Request): string | null {
  const cfg = readFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId || !cfg.appId) {
    return null;
  }

  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'bloomingbuy.shop').split(',')[0].trim();
  const origin = `${proto}://${host}`;

  const from = String(req.query.from || '').toLowerCase();
  const locale = String(req.query.locale || 'en').toLowerCase() === 'bn' ? 'bn' : 'en';
  const rawNext = typeof req.query.next === 'string' ? req.query.next : '';
  const isMobileHandoff = from === 'mobile';

  let successUrl = `${origin}/${locale}`;
  let loginUrl = `${origin}/${locale}/auth/login`;

  if (isMobileHandoff) {
    const trimmed = rawNext.trim();
    if (!/^bloomingbuy:\/\/[a-z0-9/_-]+$/i.test(trimmed)) {
      successUrl = 'bloomingbuy://auth-callback';
    } else {
      successUrl = trimmed;
    }
    loginUrl = `${successUrl}?error=cancelled`;
  } else if (from === 'lite') {
    const liteNext = resolveLiteHandoffNext(rawNext, origin);
    if (!liteNext) return null;
    successUrl = liteNext;
    loginUrl = resolveHandoffLoginUrl('lite', locale, liteNext, origin);
  } else if (rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//')) {
    successUrl = `${origin}${rawNext}`;
  }

  const cfgJson = JSON.stringify(cfg);
  const successJson = JSON.stringify(successUrl);
  const loginJson = JSON.stringify(loginUrl);
  const mobileFlag = isMobileHandoff ? 'true' : 'false';

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Google sign-in — Blooming Buy</title>
  <style>
    body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f8fafc; color: #334155; }
    .card { background: #fff; border-radius: 12px; padding: 2rem; max-width: 360px; text-align: center; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
    .err { color: #dc2626; font-size: 14px; margin-bottom: 1rem; }
    a { color: #0369a1; font-size: 14px; }
    .muted { font-size: 14px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <p class="muted" id="status">Connecting to Google…</p>
    <p class="err" id="error" style="display:none"></p>
    <a id="back" href="${escHtml(loginUrl)}" style="display:none">Back to login</a>
  </div>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
  <script>
(function () {
  var cfg = ${cfgJson};
  var successUrl = ${successJson};
  var loginUrl = ${loginJson};
  var isMobileHandoff = ${mobileFlag};
  var REDIRECT_KEY = 'ob_google_handoff_pending';
  var statusEl = document.getElementById('status');
  var errorEl = document.getElementById('error');
  var backEl = document.getElementById('back');
  var finishing = false;

  function pendingRedirect() {
    try { return sessionStorage.getItem(REDIRECT_KEY) === '1'; } catch (e) { return false; }
  }

  function clearPending() {
    try { sessionStorage.removeItem(REDIRECT_KEY); } catch (e) {}
  }

  function showError(msg) {
    statusEl.style.display = 'none';
    errorEl.textContent = msg;
    errorEl.style.display = 'block';
    backEl.style.display = 'inline';
    backEl.href = loginUrl;
  }

  function finishWithUser(user, source) {
    if (!user || finishing) return;
    finishing = true;
    statusEl.textContent = 'Signing you in…';
    user.getIdToken().then(function (token) {
      var headers = { 'Content-Type': 'application/json' };
      if (isMobileHandoff) {
        headers['X-Client-Platform'] = 'mobile';
        headers['X-Device-Id'] = 'bb_mobile_google_handoff';
      }
      return fetch('/api/auth/firebase', {
        method: 'POST',
        headers: headers,
        credentials: 'include',
        body: JSON.stringify({ idToken: token, clientPlatform: isMobileHandoff ? 'mobile' : 'web' })
      }).then(function (res) {
        if (!res.ok) throw new Error('Session could not be created');
        return res.json().catch(function () { return {}; });
      }).then(function (data) {
        clearPending();
        if (isMobileHandoff && data && data.access) {
          var sep = successUrl.indexOf('?') >= 0 ? '&' : '?';
          var target = successUrl + sep + 'access=' + encodeURIComponent(data.access);
          if (data.refreshToken || data.refresh) {
            target += '&refresh=' + encodeURIComponent(data.refreshToken || data.refresh);
          }
          window.location.replace(target);
          return;
        }
        window.location.replace(successUrl);
      });
    }).catch(function (err) {
      finishing = false;
      showError((err && err.message) || 'Google sign-in failed');
      clearPending();
    });
  }

  function waitForUser(maxMs) {
    return new Promise(function (resolve) {
      if (auth.currentUser) {
        resolve(auth.currentUser);
        return;
      }
      var done = false;
      var unsub = auth.onAuthStateChanged(function (user) {
        if (done) return;
        if (user) {
          done = true;
          try { unsub(); } catch (e) {}
          resolve(user);
        }
      });
      setTimeout(function () {
        if (done) return;
        done = true;
        try { unsub(); } catch (e) {}
        resolve(auth.currentUser || null);
      }, maxMs);
    });
  }

  function completeAfterGoogleReturn() {
    statusEl.textContent = 'Completing sign-in…';
    waitForUser(8000).then(function (user) {
      if (user) {
        finishWithUser(user, 'return-wait');
        return;
      }
      clearPending();
      showError('Google sign-in did not complete. Please try again.');
    });
  }

  function startRedirect() {
    try { sessionStorage.setItem(REDIRECT_KEY, '1'); } catch (e) {}
    statusEl.textContent = 'Redirecting to Google…';
    return auth.signInWithRedirect(provider);
  }

  if (!cfg || !cfg.apiKey) {
    showError('Google sign-in is not configured.');
    return;
  }
  try { firebase.initializeApp(cfg); } catch (e) {}
  var auth = firebase.auth();
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {});
  var provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  auth.getRedirectResult().then(function (result) {
    if (result && result.user) {
      clearPending();
      finishWithUser(result.user, 'redirectResult');
      return;
    }
    if (auth.currentUser) {
      clearPending();
      finishWithUser(auth.currentUser, 'currentUser');
      return;
    }
    if (pendingRedirect()) {
      completeAfterGoogleReturn();
      return;
    }
    startRedirect();
  }).catch(function (err) {
    if (auth.currentUser) {
      clearPending();
      finishWithUser(auth.currentUser, 'catch-currentUser');
      return;
    }
    if (pendingRedirect()) {
      completeAfterGoogleReturn();
      return;
    }
    var msg = (err && err.message) || 'Google sign-in failed';
    if (err && err.code) msg += ' (' + err.code + ')';
    showError(msg);
    clearPending();
  });
})();
  </script>
</body>
</html>`;
}
