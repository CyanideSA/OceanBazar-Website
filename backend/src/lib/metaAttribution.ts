import type { Request } from 'express';

export type MetaAttribution = {
  fbp?: string;
  fbc?: string;
  eventSourceUrl?: string;
};

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie || '';
  const match = raw.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

export function extractMetaAttributionFromRequest(req: Request): MetaAttribution {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const fbp = typeof body.fbp === 'string' ? body.fbp : readCookie(req, '_fbp');
  const fbc = typeof body.fbc === 'string' ? body.fbc : readCookie(req, '_fbc');
  return {
    fbp,
    fbc,
    eventSourceUrl: typeof body.eventSourceUrl === 'string' ? body.eventSourceUrl : undefined,
  };
}

export async function storeMetaAttributionForOrder(_orderId: string, _attr: MetaAttribution): Promise<void> {
  return;
}

export async function mergeCapiUserData(
  _orderId: string,
  user: { email?: string | null; phone?: string | null },
  req?: Request,
): Promise<{ em?: string; ph?: string; fbp?: string; fbc?: string }> {
  const fromReq = req ? extractMetaAttributionFromRequest(req) : {};
  return {
    em: user.email || undefined,
    ph: user.phone || undefined,
    fbp: fromReq.fbp,
    fbc: fromReq.fbc,
  };
}
