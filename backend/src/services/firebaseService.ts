import axios from 'axios';

export interface FirebaseUserInfo {
  uid: string;
  email?: string;
  phone?: string;
  name?: string;
  picture?: string;
  provider: 'google.com' | 'facebook.com' | 'password' | 'phone';
  emailVerified: boolean;
}

function getFirebaseApiKey(): string {
  return (process.env.FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '').trim();
}

function getExpectedProjectId(): string {
  return (process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim();
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Verify a Firebase ID token using Google Identity Toolkit accounts:lookup REST endpoint
 * and ensure the token belongs to the configured Blooming Buy Firebase project.
 */
export async function verifyFirebaseToken(idToken: string): Promise<FirebaseUserInfo | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    console.error('[firebase] FIREBASE_API_KEY is not configured on backend.');
    return null;
  }

  const expectedProject = getExpectedProjectId();
  const payload = decodeJwtPayload(idToken);
  if (expectedProject && payload?.aud && String(payload.aud) !== expectedProject) {
    console.error(`[firebase] Token project mismatch: got "${payload.aud}", expected "${expectedProject}"`);
    return null;
  }

  try {
    const { data } = await axios.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      { idToken },
      { timeout: 10_000 },
    );

    if (!data.users || data.users.length === 0) return null;
    const user = data.users[0];
    const providers: Array<{ providerId?: string; displayName?: string; photoUrl?: string; phoneNumber?: string }> =
      Array.isArray(user.providerUserInfo) ? user.providerUserInfo : [];

    // Prefer the sign-in provider from the JWT claim when available
    const signInProvider = (payload?.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider;
    const googleInfo = providers.find((p) => p.providerId === 'google.com');
    const fbInfo = providers.find((p) => p.providerId === 'facebook.com');
    const phoneInfo = providers.find((p) => p.providerId === 'phone');
    const primaryInfo = googleInfo || fbInfo || phoneInfo || providers[0];

    const rawProvider = signInProvider || primaryInfo?.providerId || 'password';
    const provider = (['google.com', 'facebook.com', 'phone'].includes(rawProvider)
      ? rawProvider
      : 'password') as FirebaseUserInfo['provider'];

    return {
      uid: user.localId,
      email: user.email || undefined,
      phone: user.phoneNumber || primaryInfo?.phoneNumber || undefined,
      name: user.displayName || primaryInfo?.displayName || undefined,
      picture: user.photoUrl || primaryInfo?.photoUrl || undefined,
      provider,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch (err: any) {
    console.error('[firebase] Token verification failed:', err.response?.data?.error?.message || err.message);
    return null;
  }
}

/**
 * Exchange a Firebase refresh token for a fresh ID token.
 * Used for server-side session renewal.
 */
export async function exchangeRefreshToken(refreshToken: string): Promise<{ idToken: string; refreshToken: string } | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey) return null;
  try {
    const { data } = await axios.post(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,
      { grant_type: 'refresh_token', refresh_token: refreshToken },
      { timeout: 10_000 },
    );
    return { idToken: data.id_token, refreshToken: data.refresh_token };
  } catch (err: any) {
    console.error('[firebase] Refresh token exchange failed:', err.message);
    return null;
  }
}
