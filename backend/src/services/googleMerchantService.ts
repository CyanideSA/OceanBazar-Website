import { google } from 'googleapis';

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const credentials = JSON.parse(raw);
    return new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/content'],
    });
  } catch {
    return null;
  }
}

export function isGoogleMerchantConfigured(): boolean {
  return Boolean(getAuth() && process.env.GMC_MERCHANT_ID);
}

export async function syncProductToMerchantCenter(product: {
  id: string;
  title: string;
  description?: string;
  link: string;
  imageLink?: string;
  price: number;
  salePrice?: number | null;
  salePriceEffectiveDate?: string | null;
  availability: 'in stock' | 'out of stock';
  brand?: string;
  sku?: string | null;
  customLabel0?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = getAuth();
  const merchantId = process.env.GMC_MERCHANT_ID;
  if (!auth || !merchantId) return { ok: false, error: 'not_configured' };

  try {
    const content = google.content({ version: 'v2.1', auth });
    const body: Record<string, unknown> = {
      offerId: product.id,
      title: product.title,
      description: product.description || product.title,
      link: product.link,
      imageLink: product.imageLink,
      contentLanguage: 'en',
      targetCountry: 'BD',
      channel: 'online',
      availability: product.availability,
      condition: 'new',
      brand: product.brand || 'BloomingBuy',
      price: { value: String(product.price), currency: 'BDT' },
      identifierExists: false,
    };
    if (product.sku) body.mpn = String(product.sku).slice(0, 70);
    if (product.customLabel0) body.customLabel0 = product.customLabel0;
    if (product.salePrice != null && product.salePrice > 0 && product.salePrice < product.price) {
      body.salePrice = { value: String(product.salePrice), currency: 'BDT' };
      if (product.salePriceEffectiveDate) body.salePriceEffectiveDate = product.salePriceEffectiveDate;
    }
    await content.products.insert({
      merchantId,
      requestBody: body,
    });
    return { ok: true };
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message || 'sync_failed';
    return { ok: false, error: msg };
  }
}

/** Delete product from Merchant Center (channel:language:country:offerId). */
export async function deleteProductFromMerchantCenter(
  productId: string,
): Promise<{ ok: boolean; error?: string }> {
  const auth = getAuth();
  const merchantId = process.env.GMC_MERCHANT_ID;
  if (!auth || !merchantId) return { ok: false, error: 'not_configured' };

  try {
    const content = google.content({ version: 'v2.1', auth });
    const productName = `online:en:BD:${productId}`;
    await content.products.delete({
      merchantId,
      productId: productName,
    });
    return { ok: true };
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message || 'delete_failed';
    // Treat already-missing as success
    if (/notFound|404|was not found/i.test(msg)) return { ok: true };
    return { ok: false, error: msg };
  }
}
