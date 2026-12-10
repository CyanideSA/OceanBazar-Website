export type InvoiceAddressSource = {
  name?: string | null;
  phone?: string | null;
  line1?: string | null;
  line2?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  district?: string | null;
  postalCode?: string | null;
  country?: string | null;
  pathaoCityName?: string | null;
  pathaoZoneName?: string | null;
  pathaoAreaName?: string | null;
};

export function formatInvoiceBillTo(
  addr?: InvoiceAddressSource | null,
  customer?: { name?: string | null; phone?: string | null } | null,
) {
  const name = String(customer?.name || addr?.name || '').trim();
  const phone = String(customer?.phone || addr?.phone || '').trim();
  const line1 = String(addr?.line1 || addr?.addressLine1 || '').trim();
  const line2 = String(addr?.line2 || addr?.addressLine2 || '').trim();
  const area = String(addr?.pathaoAreaName || '').trim();
  const zone = String(addr?.pathaoZoneName || addr?.district || '').trim();
  const city = String(addr?.pathaoCityName || addr?.city || '').trim();
  const postal = String(addr?.postalCode || '').trim();
  const country = String(addr?.country || '').trim() || 'Bangladesh';
  const locality = [area, zone, city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);
  const lines = [line1, line2, ...locality, postal, country].filter(Boolean);
  return { name, phone, lines };
}
