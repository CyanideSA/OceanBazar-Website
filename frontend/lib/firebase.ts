'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth';

function readFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || '',
  };
}

function isComplete(cfg: ReturnType<typeof readFirebaseConfig>): boolean {
  return !!(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

/** Values copied verbatim from `.env.example` break Firebase and confuse local dev */
function looksLikeExamplePlaceholder(cfg: ReturnType<typeof readFirebaseConfig>): boolean {
  return (
    cfg.apiKey === 'your_firebase_api_key' ||
    cfg.authDomain === 'your_project.firebaseapp.com' ||
    cfg.projectId === 'your_firebase_project_id' ||
    cfg.appId === 'your_firebase_app_id'
  );
}

let cachedApp: FirebaseApp | null | undefined;
let warnedMissing = false;
let phoneVerifier: RecaptchaVerifier | null = null;
let phoneConfirmation: ConfirmationResult | null = null;

function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp !== undefined) return cachedApp;

  const cfg = readFirebaseConfig();
  const usable = isComplete(cfg) && !looksLikeExamplePlaceholder(cfg);

  if (!usable) {
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development' && !warnedMissing) {
      warnedMissing = true;
      console.warn(
        '[Blooming Buy] Firebase client env not configured. Google Sign-In stays disabled until NEXT_PUBLIC_FIREBASE_* vars are set.',
      );
    }
    cachedApp = null;
    return null;
  }

  try {
    cachedApp = getApps().length === 0 ? initializeApp(cfg) : getApps()[0];
  } catch (e) {
    console.error('[Blooming Buy] Firebase initializeApp failed:', e);
    cachedApp = null;
  }

  return cachedApp ?? null;
}

function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const missingConfigMessage =
  'Google Sign-In is temporarily unavailable. Please sign in with Email or Password.';

/** Map Firebase client error codes to clean, customer-friendly messages. */
export function formatFirebaseAuthError(err: unknown): string | null {
  const code = (err as { code?: string })?.code;
  if (!code) return null;
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Redirecting to Google Sign-In…';
    case 'auth/unauthorized-domain':
      return 'Google Sign-In domain is still being authorized. Please try again shortly or use Email sign-in.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is currently being enabled. Please use Email sign-in for now.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google. Please check your internet and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email. Please sign in with your original method.';
    case 'auth/user-disabled':
      return 'This account has been suspended. Please contact contact@bloomingbuy.shop.';
    default:
      return 'Google Sign-In could not be completed. Please try again.';
  }
}

/**
 * Sign in with Google via Firebase popup and return the Firebase ID token.
 * Automatically falls back to redirect sign-in if the browser blocks popups (e.g. mobile in-app browsers).
 * Returns null if redirect flow was initiated (browser will navigate away).
 */
export async function signInWithGoogle(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error(missingConfigMessage);
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const idToken = await result.user.getIdToken();
    return idToken;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

/**
 * Complete any pending Google redirect sign-in on page load (fallback when popups were blocked).
 */
export async function consumeGoogleRedirectToken(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    return await result.user.getIdToken();
  } catch (err) {
    console.warn('[Blooming Buy] Firebase redirect result error:', err);
    return null;
  }
}

/**
 * Facebook sign-in is disabled for now ("Coming soon").
 */
export async function signInWithFacebook(): Promise<never> {
  throw new Error('Facebook login is coming soon. Please continue with Google.');
}

/**
 * Start Firebase Phone Auth with an invisible reCAPTCHA bound to the submit
 * button. Firebase creates and manages the underlying reCAPTCHA client keys.
 */
export async function startPhoneSignIn(
  phoneNumber: string,
  buttonId: string,
  languageCode = 'bn',
): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error(missingConfigMessage);

  auth.languageCode = languageCode;
  phoneVerifier?.clear();
  phoneVerifier = new RecaptchaVerifier(auth, buttonId, {
    size: 'invisible',
    'expired-callback': () => {
      phoneVerifier?.clear();
      phoneVerifier = null;
    },
  });

  try {
    phoneConfirmation = await signInWithPhoneNumber(auth, phoneNumber, phoneVerifier);
  } catch (error) {
    phoneVerifier.clear();
    phoneVerifier = null;
    phoneConfirmation = null;
    throw error;
  }
}

/** Confirm the Firebase SMS code and return the ID token for the Node BFF. */
export async function confirmPhoneSignIn(code: string): Promise<string> {
  if (!phoneConfirmation) {
    throw new Error('Request a new verification code before continuing.');
  }

  const result = await phoneConfirmation.confirm(code);
  const idToken = await result.user.getIdToken();
  phoneConfirmation = null;
  phoneVerifier?.clear();
  phoneVerifier = null;
  return idToken;
}

export function resetPhoneSignIn(): void {
  phoneConfirmation = null;
  phoneVerifier?.clear();
  phoneVerifier = null;
}

/**
 * Sign out from Firebase (client-side cleanup).
 */
export async function firebaseSignOut(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await fbSignOut(auth);
}

export function isFirebaseClientConfigured(): boolean {
  return getFirebaseAuth() !== null;
}
