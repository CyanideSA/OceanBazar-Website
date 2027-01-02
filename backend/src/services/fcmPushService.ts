import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = prisma as any;

export interface MobilePushPayload {
  title: string;
  body: string;
  url?: string;
  screen?: string;
  entityId?: string;
  channelId?: 'orders' | 'chat' | 'deals' | 'general';
  priority?: 'high' | 'normal';
}

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function readServiceAccount(): ServiceAccountCreds | null {
  try {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as Partial<ServiceAccountCreds>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    }
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
    if (projectId && clientEmail && privateKey) {
      return {
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, '\n'),
      };
    }
  } catch (err) {
    console.warn('[fcm] invalid service account JSON:', (err as Error)?.message);
  }
  return null;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getFcmAccessToken(creds: ServiceAccountCreds): Promise<string | null> {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }
  try {
    const now = Math.floor(Date.now() / 1000);
    const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = base64Url(
      JSON.stringify({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3500,
      })
    );
    const unsigned = `${header}.${claim}`;
    const signature = crypto
      .createSign('RSA-SHA256')
      .update(unsigned)
      .sign(creds.private_key);
    const assertion = `${unsigned}.${base64Url(signature)}`;

    const { data } = await axios.post(
      'https://oauth2.googleapis.com/token',
      new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10_000,
      }
    );
    if (data?.access_token) {
      cachedAccessToken = {
        token: data.access_token,
        expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000,
      };
      return cachedAccessToken.token;
    }
  } catch (err) {
    console.warn('[fcm] OAuth token exchange failed:', (err as Error)?.message);
  }
  return null;
}

export function isFcmConfigured(): boolean {
  return readServiceAccount() !== null;
}

async function dispatchToTokens(
  tokens: Array<{ id: string; fcmToken: string }>,
  payload: MobilePushPayload
): Promise<{ sent: number; failed: number }> {
  if (!tokens.length) return { sent: 0, failed: 0 };
  const creds = readServiceAccount();
  if (!creds) return { sent: 0, failed: 0 };

  const accessToken = await getFcmAccessToken(creds);
  if (!accessToken) return { sent: 0, failed: tokens.length };

  const endpoint = `https://fcm.googleapis.com/v1/projects/${creds.project_id}/messages:send`;
  const staleIds: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.allSettled(
    tokens.map(async (row) => {
      try {
        await axios.post(
          endpoint,
          {
            message: {
              token: row.fcmToken,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: {
                url: payload.url || '',
                screen: payload.screen || '',
                entityId: payload.entityId || '',
                channelId: payload.channelId || 'general',
              },
              android: {
                priority: payload.priority === 'normal' ? 'NORMAL' : 'HIGH',
                notification: {
                  channel_id: payload.channelId || 'general',
                  sound: 'default',
                },
              },
              apns: {
                payload: {
                  aps: {
                    sound: 'default',
                  },
                },
              },
            },
          },
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 10_000,
          }
        );
        sent++;
      } catch (err: any) {
        failed++;
        const errCode = err?.response?.data?.error?.details?.[0]?.errorCode || err?.response?.data?.error?.status;
        if (errCode === 'UNREGISTERED' || err?.response?.status === 404) {
          staleIds.push(row.id);
        }
      }
    })
  );

  if (staleIds.length > 0) {
    await db.mobileDeviceToken.deleteMany({ where: { id: { in: staleIds } } }).catch(() => {});
  }

  return { sent, failed };
}

export async function sendMobilePushToUser(userId: string, payload: MobilePushPayload): Promise<{ sent: number; failed: number }> {
  try {
    const tokens = await db.mobileDeviceToken.findMany({
      where: { userId, app: 'store' },
      select: { id: true, fcmToken: true },
    });
    return await dispatchToTokens(tokens, payload);
  } catch {
    return { sent: 0, failed: 0 };
  }
}

export async function sendMobilePushToAdmins(
  payload: MobilePushPayload,
  adminId?: number
): Promise<{ sent: number; failed: number }> {
  try {
    const tokens = await db.mobileDeviceToken.findMany({
      where: { app: 'admin', ...(adminId ? { adminId } : { adminId: { not: null } }) },
      select: { id: true, fcmToken: true },
    });
    return await dispatchToTokens(tokens, { ...payload, priority: 'high' });
  } catch {
    return { sent: 0, failed: 0 };
  }
}

export async function broadcastMobilePush(
  app: 'store' | 'admin',
  payload: MobilePushPayload,
  limit = 500
): Promise<{ sent: number; failed: number }> {
  try {
    const tokens = await db.mobileDeviceToken.findMany({
      where: { app },
      select: { id: true, fcmToken: true },
      take: limit,
    });
    return await dispatchToTokens(tokens, payload);
  } catch {
    return { sent: 0, failed: 0 };
  }
}
