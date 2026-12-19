import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates & shares a modern 1-page Blooming Buy PDF invoice matching our Web Invoice 1-for-1:
 * - ONLY Blooming Buy logo in header (no duplicate text name, no store phone number, zero OceanBazar)
 * - Modern Warm Ivory + Deep Plum + Champagne Gold high-conversion layout
 * - Bill To section (customer name, phone, email, address)
 * - Cash on Delivery + dynamic VAT breakdown + Courier delivery fee
 */
export async function printOrShareOrderInvoice(order: Record<string, any>) {
  const orderNumber = order.orderNumber || order.order_number || order.id || 'BB-ORDER';
  const items: Array<Record<string, any>> = Array.isArray(order.items) ? order.items : [];
  const addr = order.shippingAddress || order.shipping_address || {};
  const customer = order.customer || order.user || {};
  const customerName = addr.fullName || addr.name || order.customerName || customer.name || 'Customer';
  const customerPhone = addr.phone || order.customerPhone || customer.phone || '';
  const customerEmail = addr.email || order.customerEmail || customer.email || '';
  const customerAddress = [
    addr.line1 || addr.addressLine1 || addr.street || addr.address,
    addr.line2,
    addr.area || addr.pathaoAreaName,
    addr.district || addr.pathaoZoneName,
    addr.city || addr.pathaoCityName,
    addr.postalCode,
  ]
    .filter(Boolean)
    .join(', ');

  const subtotal = Number(order.subtotal ?? 0);
  const deliveryFee = Number(order.shippingFee ?? order.deliveryFee ?? 0);
  const discount = Number(order.discount ?? order.discountAmount ?? 0) + Number(order.obDiscount ?? 0);
  const vatAmount = Number(order.gst ?? order.taxAmount ?? order.vatAmount ?? 0);
  const total = Number(order.total ?? order.totalAmount ?? Math.max(0, subtotal + deliveryFee - discount));
  const created = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const statusLabel = String(order.status || 'pending')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const rowsHtml = items
    .map((item, idx) => {
      const qty = Number(item.quantity ?? 1);
      const unit = Number(item.unitPrice ?? item.price ?? 0);
      const lineTotal = Number(item.lineTotal ?? item.totalPrice ?? unit * qty);
      const variant = item.variantLabel ? `<div style="font-size:10px;color:#6E5D73;margin-top:2px;">${esc(item.variantLabel)}</div>` : '';
      return `<tr>
        <td style="padding:9px 8px;border-bottom:1px solid #EFE7F2;color:#6E5D73;">${idx + 1}</td>
        <td style="padding:9px 8px;border-bottom:1px solid #EFE7F2;font-weight:600;color:#1F1621;">${esc(item.productTitle || item.title || item.name || 'Item')}${variant}</td>
        <td style="padding:9px 8px;border-bottom:1px solid #EFE7F2;text-align:center;">${qty}</td>
        <td style="padding:9px 8px;border-bottom:1px solid #EFE7F2;text-align:right;">৳${Math.round(unit).toLocaleString()}</td>
        <td style="padding:9px 8px;border-bottom:1px solid #EFE7F2;text-align:right;font-weight:700;color:#4B004B;">৳${Math.round(lineTotal).toLocaleString()}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1F1621; background: #FFFFFF; margin: 0; font-size: 12px; line-height: 1.45; }
  .sheet { border: 1px solid #EAE0ED; border-radius: 14px; overflow: hidden; }
  .topbar { height: 6px; background: linear-gradient(90deg, #4B004B 0%, #830283 60%, #C9A86A 100%); }
  .inner { padding: 20px 22px; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #EFE7F2; padding-bottom: 14px; margin-bottom: 16px; }
  .logo { height: 48px; max-width: 190px; object-fit: contain; }
  .inv-tag { font-size: 20px; font-weight: 800; letter-spacing: 1px; color: #4B004B; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; background: #F2E4C6; color: #4B004B; font-weight: 700; font-size: 10px; margin-top: 4px; }
  .grid { display: flex; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
  .box { flex: 1; background: #FAF8F4; border: 1px solid #EAE0ED; border-radius: 10px; padding: 12px 14px; }
  .label { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.9px; color: #830283; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #4B004B; color: #FFFFFF; text-align: left; padding: 9px 8px; font-size: 11px; font-weight: 700; }
  th:first-child { border-top-left-radius: 8px; }
  th:last-child { border-top-right-radius: 8px; }
  .summary-wrap { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 16px; gap: 16px; }
  .guarantee { flex: 1; background: #FAF8F4; border: 1px solid #E5D4B3; border-radius: 10px; padding: 10px 12px; font-size: 11px; color: #524457; }
  .totals { width: 255px; background: #FAF8F4; border: 1px solid #EAE0ED; border-radius: 10px; padding: 12px 14px; }
  .totals-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
  .totals-grand { border-top: 2px solid #4B004B; margin-top: 6px; padding-top: 8px; font-size: 15px; font-weight: 800; color: #4B004B; }
  .footer { margin-top: 18px; text-align: center; font-size: 10.5px; color: #6E5D73; border-top: 1px solid #EFE7F2; padding-top: 10px; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="topbar"></div>
    <div class="inner">
      <div class="header">
        <img class="logo" src="https://bloomingbuy.shop/brand/blooming-buy-logo-960.png" alt="Blooming Buy" />
        <div style="text-align:right;">
          <div class="inv-tag">INVOICE</div>
          <div style="font-size:12px;font-weight:600;color:#524457;">#${esc(orderNumber)} · ${esc(created)}</div>
          <span class="badge">Cash on Delivery (COD)</span>
        </div>
      </div>

      <div class="grid">
        <div class="box">
          <div class="label">Bill To</div>
          <div style="font-size:13.5px;font-weight:700;color:#1F1621;">${esc(customerName)}</div>
          ${customerPhone ? `<div style="margin-top:3px;color:#3E3242;">${esc(customerPhone)}</div>` : ''}
          ${customerEmail ? `<div style="margin-top:2px;color:#524457;">${esc(customerEmail)}</div>` : ''}
          ${customerAddress ? `<div style="margin-top:4px;color:#524457;">${esc(customerAddress)}</div>` : ''}
        </div>
        <div class="box">
          <div class="label">Order Details</div>
          <div><strong>Order Status:</strong> ${esc(statusLabel)}</div>
          <div style="margin-top:3px;"><strong>Payment Method:</strong> Cash on Delivery</div>
          <div style="margin-top:3px;"><strong>Storefront:</strong> https://bloomingbuy.shop</div>
          <div style="margin-top:3px;"><strong>Support:</strong> contact@bloomingbuy.shop</div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:30px;">#</th>
            <th>Product</th>
            <th style="text-align:center;width:54px;">Qty</th>
            <th style="text-align:right;width:92px;">Unit Price</th>
            <th style="text-align:right;width:100px;">Line Total</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="5" style="padding:12px;text-align:center;">Order items</td></tr>'}</tbody>
      </table>

      <div class="summary-wrap">
        <div class="guarantee">
          <div style="font-weight:700;color:#4B004B;margin-bottom:3px;">100% Authentic Guarantee</div>
          Thank you for shopping with us! Inspect your parcel upon delivery. Need help? Reach us anytime via Live Chat on bloomingbuy.shop.
        </div>
        <div class="totals">
          <div class="totals-row"><span>Subtotal</span><span>৳${Math.round(subtotal).toLocaleString()}</span></div>
          ${discount > 0 ? `<div class="totals-row" style="color:#047857;"><span>Discount</span><span>-৳${Math.round(discount).toLocaleString()}</span></div>` : ''}
          <div class="totals-row"><span>Courier Delivery</span><span>৳${Math.round(deliveryFee).toLocaleString()}</span></div>
          ${vatAmount > 0 ? `<div class="totals-row"><span>VAT (Included)</span><span>৳${Math.round(vatAmount).toLocaleString()}</span></div>` : ''}
          <div class="totals-row totals-grand"><span>Total Payable</span><span>৳${Math.round(total).toLocaleString()}</span></div>
        </div>
      </div>

      <div class="footer">https://bloomingbuy.shop · contact@bloomingbuy.shop · Computer-generated invoice, no signature required.</div>
    </div>
  </div>
</body>
</html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Invoice #${orderNumber}`,
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}
