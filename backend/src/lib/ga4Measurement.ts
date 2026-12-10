/**
 * Optional GA4 Measurement Protocol (refunds / server-only events).
 * Requires GA4_MEASUREMENT_ID (or NEXT_PUBLIC_GA_MEASUREMENT_ID) + GA4_API_SECRET.
 */
export async function sendGa4MeasurementEvent(opts: {
  name: string;
  params: Record<string, unknown>;
  clientId?: string;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const measurementId = (
    process.env.GA4_MEASUREMENT_ID ||
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
    ''
  ).trim();
  const apiSecret = (process.env.GA4_API_SECRET || '').trim();
  if (!measurementId || !apiSecret) return { ok: true, skipped: true };

  try {
    const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: opts.clientId || 'bloomingbuy.server',
        events: [{ name: opts.name, params: { currency: 'BDT', ...opts.params } }],
      }),
    });
    if (!res.ok) return { ok: false, error: `ga4_mp_${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error)?.message || 'ga4_mp_failed' };
  }
}
