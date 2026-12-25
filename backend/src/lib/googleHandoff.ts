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
    "form-action 'self' https://accounts.google.com https://*.firebaseapp.com https://bloomingbuy.shop",
    "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com https://bloomingbuy.shop",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://bloomingbuy.shop wss://*.firebaseio.com",
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://bloomingbuy.shop",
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

  const titleText = locale === 'bn' ? 'Google দিয়ে সাইন ইন — Blooming Buy' : 'Sign in with Google — Blooming Buy';
  const headingText = locale === 'bn' ? 'Blooming Buy অ্যাকাউন্ট' : 'Blooming Buy Account';
  const subtitleText =
    locale === 'bn'
      ? 'নিরাপদে আপনার Google অ্যাকাউন্ট দিয়ে Blooming Buy-এ লগইন করুন।'
      : 'Continue securely with your Google account to return to Blooming Buy.';
  const btnText = locale === 'bn' ? 'Google দিয়ে এগিয়ে যান' : 'Continue with Google';
  const backText = locale === 'bn' ? 'অ্যাপে ফিরে যান' : 'Back to login';

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(titleText)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
      display: flex; align-items: center; justify-content: center;
      min-height: 100vh; margin: 0; padding: 20px;
      background: #FAF8F4; color: #1E1326;
    }
    .card {
      background: #FFFFFF; border: 1px solid #E9DEC7; border-radius: 20px;
      padding: 30px 24px; width: 100%; max-width: 390px; text-align: center;
      box-shadow: 0 18px 44px rgba(75, 0, 75, 0.08);
    }
    .brand {
      display: inline-block; font-weight: 800; font-size: 13px; letter-spacing: 0.12em;
      text-transform: uppercase; color: #4B004B; background: #F5EEDF;
      border: 1px solid #E5D4B2; border-radius: 999px; padding: 6px 14px; margin-bottom: 14px;
    }
    h1 { margin: 0 0 8px; font-size: 22px; color: #4B004B; }
    .sub { margin: 0 0 22px; font-size: 14px; line-height: 1.6; color: #5B4B66; }
    .btn {
      width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 10px;
      background: #4B004B; color: #FAF8F4; border: none; border-radius: 14px;
      padding: 14px 18px; font-size: 15px; font-weight: 700; cursor: pointer;
      box-shadow: 0 8px 20px rgba(75, 0, 75, 0.22);
    }
    .btn:disabled { opacity: 0.6; cursor: wait; }
    .muted { font-size: 13px; color: #6B5B77; margin: 14px 0 0; min-height: 20px; }
    .err { color: #B91C1C; background: #FEF2F2; border: 1px solid #FECACA; border-radius: 12px; padding: 10px 12px; font-size: 13px; margin: 14px 0 0; }
    .back { display: inline-block; margin-top: 16px; color: #4B004B; font-size: 13px; font-weight: 600; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">Blooming Buy</div>
    <h1>${escHtml(headingText)}</h1>
    <p class="sub">${escHtml(subtitleText)}</p>
    <button type="button" class="btn" id="googleBtn">${escHtml(btnText)}</button>
    <p class="muted" id="status"></p>
    <p class="err" id="error" style="display:none"></p>
    <a class="back" id="back" href="${escHtml(loginUrl)}">${escHtml(backText)}</a>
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
  var btnEl = document.getElementById('googleBtn');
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
  function showStatus(msg) {
    errorEl.style.display = 'none';
    statusEl.textContent = msg || '';
  }
  function showError(msg) {
    btnEl.disabled = false;
    statusEl.textContent = '';
    errorEl.textContent = msg;
    errorEl.style.display = 'block';
    backEl.href = loginUrl;
  }

  function finishWithUser(user) {
    if (!user || finishing) return;
    finishing = true;
    btnEl.disabled = true;
    showStatus('Signing you in…');
    user.getIdToken(true).then(function (token) {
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
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (j) {
            throw new Error((j && j.error) || 'Session could not be created');
          });
        }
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
      if (auth.currentUser) { resolve(auth.currentUser); return; }
      var done = false;
      var unsub = auth.onAuthStateChanged(function (user) {
        if (done) return;
        if (user) { done = true; try { unsub(); } catch (e) {} resolve(user); }
      });
      setTimeout(function () {
        if (done) return;
        done = true; try { unsub(); } catch (e) {} resolve(auth.currentUser || null);
      }, maxMs);
    });
  }

  function startRedirect() {
    try { sessionStorage.setItem(REDIRECT_KEY, '1'); } catch (e) {}
    showStatus('Redirecting to Google…');
    return auth.signInWithRedirect(provider);
  }

  function startSignIn() {
    if (finishing) return;
    btnEl.disabled = true;
    showStatus('Opening Google sign-in…');
    auth.signInWithPopup(provider).then(function (result) {
      if (result && result.user) {
        clearPending();
        finishWithUser(result.user);
      } else {
        btnEl.disabled = false;
        showError('No Google account was selected.');
      }
    }).catch(function (err) {
      var code = (err && err.code) || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        startRedirect().catch(function (e2) {
          showError((e2 && e2.message) || 'Google sign-in redirect failed');
        });
        return;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        btnEl.disabled = false;
        showStatus('Tap the button above to try again.');
        return;
      }
      showError(((err && err.message) || 'Google sign-in failed') + (code ? ' (' + code + ')' : ''));
    });
  }

  if (!cfg || !cfg.apiKey) {
    btnEl.disabled = true;
    showError('Google sign-in is not configured.');
    return;
  }
  try { firebase.initializeApp(cfg); } catch (e) {}
  var auth = firebase.auth();
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {});
  var provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  btnEl.addEventListener('click', startSignIn);

  if (pendingRedirect()) {
    btnEl.disabled = true;
    showStatus('Completing Google sign-in…');
    auth.getRedirectResult().then(function (result) {
      if (result && result.user) { clearPending(); finishWithUser(result.user); return; }
      return waitForUser(5000).then(function (user) {
        if (user) { clearPending(); finishWithUser(user); return; }
        clearPending();
        btnEl.disabled = false;
        showStatus('Tap Continue with Google to sign in.');
      });
    }).catch(function (err) {
      clearPending();
      btnEl.disabled = false;
      showError((err && err.message) || 'Google sign-in did not complete.');
    });
  } else {
    showStatus('Tap Continue with Google to sign in securely.');
  }
})();
  </script>
</body>
</html>`;
}
