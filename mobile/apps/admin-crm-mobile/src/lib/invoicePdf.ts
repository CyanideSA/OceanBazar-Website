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
 * Generates & shares a clean 1-page Blooming Buy PDF invoice matching our web invoice rules:
 * - Logo-only header (no text title beside logo, no store phone number, zero OceanBazar branding)
 * - Customer Bill To (name, phone, address)
 * - Cash on Delivery status + dynamic VAT breakdown
 * - Native OS Share Sheet (zero WhatsApp links)
 */
export async function printOrShareOrderInvoice(order: Record<string, any>) {
  const orderNumber = order.orderNumber || order.order_number || order.id || 'BB-ORDER';
  const items: Array<Record<string, any>> = Array.isArray(order.items) ? order.items : [];
  const addr = order.shippingAddress || order.shipping_address || {};
  const customerName = addr.fullName || order.customerName || order.user?.name || 'Customer';
  const customerPhone = addr.phone || order.customerPhone || order.user?.phone || '';
  const customerAddress = [addr.street || addr.address, addr.area, addr.city, addr.district]
    .filter(Boolean)
    .join(', ');

  const subtotal = Number(order.subtotal ?? order.total ?? 0);
  const deliveryFee = Number(order.shippingFee ?? order.deliveryFee ?? 0);
  const discount = Number(order.discountAmount ?? order.discount ?? 0);
  const vatAmount = Number(order.taxAmount ?? order.vatAmount ?? 0);
  const total = Number(order.totalAmount ?? order.total ?? subtotal + deliveryFee - discount);
  const created = order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');

  const rowsHtml = items
    .map((item, idx) => {
      const qty = Number(item.quantity ?? 1);
      const unit = Number(item.unitPrice ?? item.price ?? 0);
      const lineTotal = Number(item.totalPrice ?? unit * qty);
      return `<tr>
        <td style="padding:8px 6px;border-bottom:1px solid #EAE2EC;">${idx + 1}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #EAE2EC;font-weight:600;color:#1F1621;">${esc(item.productTitle || item.title || item.name || 'Item')}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #EAE2EC;text-align:center;">${qty}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #EAE2EC;text-align:right;">৳${Math.round(unit).toLocaleString()}</td>
        <td style="padding:8px 6px;border-bottom:1px solid #EAE2EC;text-align:right;font-weight:700;">৳${Math.round(lineTotal).toLocaleString()}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1F1621; background: #FFFFFF; margin: 0; font-size: 12px; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #4B004B; padding-bottom: 12px; margin-bottom: 16px; }
  .logo { height: 44px; object-fit: contain; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #F2E4C6; color: #4B004B; font-weight: 700; font-size: 11px; }
  .grid { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
  .box { flex: 1; background: #FAF8F4; border: 1px solid #E8DFEB; border-radius: 10px; padding: 12px; }
  .label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #830283; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th { background: #4B004B; color: #FFFFFF; text-align: left; padding: 8px 6px; font-size: 11px; }
  .totals { margin-top: 16px; margin-left: auto; width: 260px; }
  .totals-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 12px; }
  .totals-grand { border-top: 2px solid #4B004B; margin-top: 6px; padding-top: 8px; font-size: 15px; font-weight: 800; color: #4B004B; }
  .footer { margin-top: 28px; text-align: center; font-size: 10px; color: #6E5D73; border-top: 1px solid #EAE2EC; padding-top: 10px; }
</style>
</head>
<body>
  <div class="header">
    <img class="logo" src="https://bloomingbuy.shop/brand/bloomingbuy-logo.png" alt="Blooming Buy" />
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:800;color:#4B004B;">INVOICE</div>
      <div style="font-size:12px;color:#524457;">#${esc(orderNumber)} · ${esc(created)}</div>
      <div style="margin-top:4px;"><span class="badge">Cash on Delivery</span></div>
    </div>
  </div>
  <div class="grid">
    <div class="box">
      <div class="label">Bill To</div>
      <div style="font-size:13px;font-weight:700;">${esc(customerName)}</div>
      ${customerPhone ? `<div style="margin-top:2px;">${esc(customerPhone)}</div>` : ''}
      ${customerAddress ? `<div style="margin-top:2px;color:#524457;">${esc(customerAddress)}</div>` : ''}
    </div>
    <div class="box">
      <div class="label">Order Summary</div>
      <div><strong>Status:</strong> ${esc(order.status || 'pending')}</div>
      <div style="margin-top:2px;"><strong>Payment:</strong> Cash on Delivery (COD)</div>
      <div style="margin-top:2px;"><strong>Website:</strong> https://bloomingbuy.shop</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">#</th>
        <th>Product</th>
        <th style="text-align:center;width:54px;">Qty</th>
        <th style="text-align:right;width:90px;">Unit</th>
        <th style="text-align:right;width:96px;">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="5" style="padding:12px;text-align:center;">Order items</td></tr>'}</tbody>
  </table>
  <div class="totals">
    <div class="totals-row"><span>Subtotal</span><span>৳${Math.round(subtotal).toLocaleString()}</span></div>
    ${discount > 0 ? `<div class="totals-row"><span>Discount</span><span>-৳${Math.round(discount).toLocaleString()}</span></div>` : ''}
    <div class="totals-row"><span>Delivery</span><span>৳${Math.round(deliveryFee).toLocaleString()}</span></div>
    ${vatAmount > 0 ? `<div class="totals-row"><span>VAT</span><span>৳${Math.round(vatAmount).toLocaleString()}</span></div>` : ''}
    <div class="totals-row totals-grand"><span>Total Payable</span><span>৳${Math.round(total).toLocaleString()}</span></div>
  </div>
  <div class="footer">Thank you for shopping with Blooming Buy · https://bloomingbuy.shop · contact@bloomingbuy.shop</div>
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
