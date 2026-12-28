'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Printer, ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import { ordersApi, storefrontApi } from '@/lib/api';
import { format } from 'date-fns';
import { getMediaUrl } from '@/lib/mediaUrl';

interface OrderItem {
  id: string;
  productId: string;
  productTitle: string;
  variantLabel?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface OrderAddress {
  label?: string;
  name?: string;
  phone?: string;
  line1?: string;
  line2?: string;
  addressLine1?: string;
  city?: string;
  district?: string;
  postalCode?: string;
  country?: string;
}

interface OrderCustomer {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

interface OrderDetail {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotal: number;
  discount: number;
  gst: number;
  shippingFee: number;
  serviceFee: number;
  obDiscount?: number;
  paymentProcessingFee?: number;
  payment_processing_fee_amount?: number;
  total: number;
  items: OrderItem[];
  shippingAddress?: OrderAddress | null;
  customer?: OrderCustomer | null;
  user?: OrderCustomer | null;
}

type BizSettings = {
  legalName?: string;
  registeredAddress?: string;
  contactAddress?: string;
  supportEmail?: string;
  supportPhone?: string;
  tradeLicenseNo?: string;
  tinNumber?: string;
  logoLightUrl?: string;
  logoDarkUrl?: string;
};

/** Full A4 portrait at 96dpi (210mm x 297mm) */
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1122;

function formatPaymentMethod(method?: string): string {
  const m = String(method || '').toLowerCase();
  if (m === 'cod' || m === 'cash_on_delivery') return 'Cash on Delivery (COD)';
  if (!m) return 'Cash on Delivery';
  return m.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatStatus(status?: string): string {
  const s = String(status || 'pending').toLowerCase();
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildInvoicePdfFilenameBase(order: OrderDetail): string {
  const cleanNum = String(order.orderNumber || order.id || '')
    .replace(/^#/, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim();
  let datePart = '';
  try {
    datePart = format(new Date(order.createdAt), 'yyyy-MM-dd');
  } catch {
    datePart = format(new Date(), 'yyyy-MM-dd');
  }
  return `blooming_buy_#${cleanNum}_${datePart}`;
}

function InvoiceContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const orderId = params.id as string;
  const guestFlag = searchParams.get('guest') === '1';
  const guestToken = (searchParams.get('token') || '').trim();
  const isGuestMode = guestFlag && Boolean(guestToken);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [biz, setBiz] = useState<BizSettings>({});
  const [loading, setLoading] = useState(true);
  const sheetRef = useRef<HTMLDivElement>(null);

  const fitToOnePage = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    const prevWidth = el.style.width;
    const prevHeight = el.style.height;
    el.style.setProperty('--print-scale', '1');
    el.style.width = `${A4_WIDTH_PX}px`;
    el.style.height = 'auto';
    const contentHeight = el.scrollHeight;
    el.style.width = prevWidth;
    el.style.height = prevHeight;
    const scale = contentHeight > A4_HEIGHT_PX ? A4_HEIGHT_PX / contentHeight : 1;
    el.style.setProperty('--print-scale', String(Math.max(0.55, Math.min(1, scale))));
  }, []);

  useEffect(() => {
    const orderPromise = isGuestMode
      ? ordersApi.getGuest(orderId, guestToken).then((r) => r.data?.order || null).catch(() => null)
      : ordersApi.get(orderId).then((r) => r.data?.order || null).catch(() => null);

    Promise.all([
      orderPromise,
      storefrontApi
        .settings()
        .then((r) => (r.data?.settings || r.data || {}) as BizSettings)
        .catch(() => ({}) as BizSettings),
    ])
      .then(([o, s]) => {
        setOrder(o);
        setBiz(s || {});
      })
      .finally(() => setLoading(false));
  }, [orderId, isGuestMode, guestToken]);

  // Set exact PDF filename (`blooming_buy_#<OrderNumber>_<OrderDate>.pdf`) via document.title
  useEffect(() => {
    if (loading || !order) return;
    const prevTitle = document.title;
    const pdfBase = buildInvoicePdfFilenameBase(order);
    document.title = pdfBase;
    fitToOnePage();

    const onBeforePrint = () => {
      document.title = pdfBase;
      fitToOnePage();
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('resize', fitToOnePage);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('resize', fitToOnePage);
      document.title = prevTitle;
    };
  }, [loading, order, fitToOnePage]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#4B004B] border-t-transparent" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#FAF8F4] px-4 text-center">
        <p className="text-base font-semibold text-[#4B004B]">Invoice not found</p>
        <p className="max-w-sm text-sm text-neutral-600">
          We couldn&apos;t load this order invoice. Please sign in or open the link from your order confirmation.
        </p>
        <Link
          href={`/${locale}/account/orders`}
          className="inline-flex items-center gap-2 rounded-full bg-[#4B004B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3A003A]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Link>
      </div>
    );
  }

  const logo = biz.logoLightUrl || biz.logoDarkUrl || '/brand/logo-light.png';
  const address = biz.registeredAddress || biz.contactAddress || '';
  const rawEmail = biz.supportEmail || '';
  const supportEmail =
    rawEmail && !rawEmail.toLowerCase().includes('oceanbazar')
      ? rawEmail
      : 'contact@bloomingbuy.shop';

  const customer = order.customer || order.user || null;
  const addr = order.shippingAddress || null;
  const customerName = customer?.name || addr?.name || addr?.label || 'Valued Customer';
  const customerPhone = customer?.phone || addr?.phone || '';
  const customerEmail = customer?.email || '';
  const streetLine = [addr?.line1 || addr?.addressLine1, addr?.line2].filter(Boolean).join(', ');
  const cityLine = [addr?.city, addr?.district, addr?.postalCode].filter(Boolean).join(', ');
  const countryLine = addr?.country || 'Bangladesh';

  const gross = Number(order.subtotal) || 0;
  const discount = Number(order.discount) || 0;
  const obDiscount = Number(order.obDiscount) || 0;
  const shipping = Number(order.shippingFee) || 0;
  const payFee = Number(order.paymentProcessingFee ?? order.payment_processing_fee_amount ?? 0);
  const total = Number(order.total) || 0;

  // Transparently account for any legacy service/COD fee on older orders so totals always sum exactly
  const baseSum = Math.max(0, gross - discount - obDiscount) + shipping + payFee;
  const explicitServiceFee = Number(order.serviceFee) || 0;
  const otherFee = explicitServiceFee > 0 ? explicitServiceFee : Math.max(0, Math.round(total - baseSum));

  const isPaid = String(order.paymentStatus || '').toLowerCase() === 'paid';
  const backHref = isGuestMode
    ? `/${locale}/account/orders/${orderId}?guest=1&token=${encodeURIComponent(guestToken)}`
    : `/${locale}/account/orders/${orderId}`;
  const pdfFilenameBase = buildInvoicePdfFilenameBase(order);

  return (
    <div className="invoice-page-root min-h-screen bg-[#F5F1EA] pb-12 print:min-h-0 print:bg-white print:pb-0">
      <style>{`
        @page {
          size: A4 portrait;
          margin: 0;
        }
        @media print {
          html, body {
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            overflow: hidden !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print,
          header,
          footer,
          nav,
          aside,
          [data-ob-header],
          [data-ob-footer],
          [data-ob-mobile-bottom-nav],
          [data-ob-menu-drawer],
          [data-ob-floating],
          .bb-cart-jump,
          .floating-cart,
          .chat-widget {
            display: none !important;
          }
          .invoice-page-root {
            min-height: 0 !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            overflow: hidden !important;
          }
          .invoice-stage {
            max-width: none !important;
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #ffffff !important;
            overflow: hidden !important;
          }
          .invoice-sheet {
            width: 210mm !important;
            max-width: 210mm !important;
            min-height: 297mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
            transform: scale(var(--print-scale, 1));
            transform-origin: top left;
            page-break-before: avoid !important;
            page-break-after: avoid !important;
            break-before: avoid !important;
            break-after: avoid !important;
          }
          .invoice-sheet, .invoice-sheet * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .avoid-break {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Action Bar (screen only — never printed) */}
      <div className="no-print sticky top-0 z-20 border-b border-[#E5DDD0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href={backHref}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#E2D6C3] bg-[#FAF8F4] px-4 py-2 text-xs font-semibold text-[#4B004B] transition-colors hover:border-[#4B004B] hover:bg-white sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Order
          </Link>
          <button
            type="button"
            onClick={() => {
              document.title = pdfFilenameBase;
              fitToOnePage();
              window.print();
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-extrabold text-white shadow-[0_10px_22px_-8px_rgba(131,2,131,0.55)] transition-all hover:brightness-110 active:scale-95 sm:text-sm"
            style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #C2185B 100%)' }}
          >
            <Printer className="h-4 w-4 text-[#FDE047]" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Single-Page A4 Invoice Sheet — spotless on screen AND in 1-page PDF */}
      <div className="invoice-stage mx-auto max-w-4xl px-3 pt-6 sm:px-6 print:px-0 print:pt-0">
        <div
          ref={sheetRef}
          className="invoice-sheet mx-auto flex max-w-[794px] flex-col overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white font-sans text-[#2D1F36] shadow-[0_14px_40px_rgba(75,0,75,0.08)]"
        >
          {/* Top Luxury Brand Bar */}
          <div
            className="h-2.5 w-full shrink-0"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 50%, #C2185B 78%, #C9A86A 100%)' }}
          />

          <div className="flex flex-1 flex-col p-6 sm:p-10 print:p-[12mm]">
            {/* Header: Logo (Left) + Invoice Meta (Right) */}
            <div className="avoid-break flex items-start justify-between gap-6 border-b border-[#EFE8DC] pb-5">
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getMediaUrl(logo)}
                  alt="Blooming Buy"
                  className="h-14 w-auto max-w-[220px] object-contain"
                />
                <div className="space-y-0.5 text-xs leading-relaxed text-[#6B5B73]">
                  {address ? <p className="max-w-xs">{address}</p> : null}
                  <p>
                    <span className="font-semibold text-[#4B004B]">bloomingbuy.shop</span>
                    <span className="mx-1.5 text-[#C9A86A]">·</span>
                    <span>{supportEmail}</span>
                  </p>
                  {(biz.tradeLicenseNo || biz.tinNumber) && (
                    <p className="text-[11px] text-[#8B7D92]">
                      {biz.tradeLicenseNo ? `Trade License: ${biz.tradeLicenseNo}` : ''}
                      {biz.tradeLicenseNo && biz.tinNumber ? ' · ' : ''}
                      {biz.tinNumber ? `TIN: ${biz.tinNumber}` : ''}
                    </p>
                  )}
                </div>
              </div>

              <div className="text-right">
                <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C9A86A]">
                  Tax Invoice
                </p>
                <p className="mt-1 text-xl font-extrabold tracking-tight text-[#4B004B]">
                  #{order.orderNumber}
                </p>
                <p className="mt-1 text-xs text-[#6B5B73]">
                  Issued {format(new Date(order.createdAt), 'MMM dd, yyyy')}
                </p>
                <div className="mt-2.5 flex justify-end">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                      isPaid
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border border-[#C9A86A]/55 bg-[#FAF8F4] text-[#4B004B]'
                    }`}
                  >
                    {isPaid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5 text-[#C9A86A]" />}
                    {isPaid ? 'Paid' : 'Pay on Delivery'}
                  </span>
                </div>
              </div>
            </div>

            {/* Bill To & Order Details Cards */}
            <div className="avoid-break mt-5 grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#EFE8DC] bg-[#FAF8F4] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A7A42]">
                  Bill To
                </p>
                <p className="mt-1.5 text-sm font-bold text-[#2D1F36]">{customerName}</p>
                {streetLine ? (
                  <p className="mt-1 text-xs leading-relaxed text-[#574960]">{streetLine}</p>
                ) : null}
                {cityLine ? (
                  <p className="text-xs leading-relaxed text-[#574960]">
                    {cityLine}
                    {countryLine ? `, ${countryLine}` : ''}
                  </p>
                ) : null}
                <div className="mt-2 space-y-0.5 text-xs text-[#574960]">
                  {customerPhone ? (
                    <p>
                      <span className="font-semibold text-[#4B004B]">Phone:</span> {customerPhone}
                    </p>
                  ) : null}
                  {customerEmail ? (
                    <p>
                      <span className="font-semibold text-[#4B004B]">Email:</span> {customerEmail}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="rounded-xl border border-[#EFE8DC] bg-[#FAF8F4] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A7A42]">
                  Order Summary
                </p>
                <dl className="mt-2 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B5B73]">Payment Method</dt>
                    <dd className="font-semibold text-[#2D1F36]">{formatPaymentMethod(order.paymentMethod)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B5B73]">Order Status</dt>
                    <dd className="font-semibold text-[#4B004B]">{formatStatus(order.status)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#6B5B73]">Items</dt>
                    <dd className="font-semibold text-[#2D1F36]">
                      {order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} unit(s)
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#E8DFD1] pt-1.5">
                    <dt className="font-semibold text-[#4B004B]">{isPaid ? 'Amount Paid' : 'Amount Due'}</dt>
                    <dd className="text-sm font-extrabold text-[#4B004B]">
                      ৳{total.toLocaleString()}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="mt-5 overflow-hidden rounded-xl border border-[#EFE8DC]">
              <table className="w-full border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#4B004B] text-white">
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider">
                      Product
                    </th>
                    <th className="w-16 px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider">
                      Qty
                    </th>
                    <th className="w-28 px-3 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">
                      Unit Price
                    </th>
                    <th className="w-28 px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE8DC]">
                  {order.items.map((item, i) => (
                    <tr key={item.id} className={i % 2 === 1 ? 'bg-[#FAF8F4]/70' : 'bg-white'}>
                      <td className="px-4 py-2.5 text-[#2D1F36]">
                        <p className="font-medium leading-snug">{item.productTitle}</p>
                        {item.variantLabel ? (
                          <p className="mt-0.5 text-[11px] text-[#7A6B82]">{item.variantLabel}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-center font-medium text-[#574960]">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#574960]">
                        ৳{Number(item.unitPrice).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#2D1F36]">
                        ৳{Number(item.lineTotal).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="avoid-break mt-5 flex justify-end">
              <div className="w-full max-w-[320px] rounded-xl border border-[#EFE8DC] bg-[#FAF8F4] p-4 text-xs sm:text-sm">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[#574960]">
                    <span>Product Subtotal</span>
                    <span className="font-medium text-[#2D1F36]">৳{gross.toLocaleString()}</span>
                  </div>

                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-medium">−৳{discount.toLocaleString()}</span>
                    </div>
                  )}

                  {obDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Bloom Points</span>
                      <span className="font-medium">−৳{obDiscount.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-[#574960]">
                    <span>Delivery</span>
                    <span>
                      {shipping === 0 ? (
                        <span className="font-semibold text-emerald-700">Free</span>
                      ) : (
                        <span className="font-medium text-[#2D1F36]">৳{shipping.toLocaleString()}</span>
                      )}
                    </span>
                  </div>

                  {otherFee > 0 && (
                    <div className="flex justify-between text-[#574960]">
                      <span>Handling / Service Fee</span>
                      <span className="font-medium text-[#2D1F36]">৳{otherFee.toLocaleString()}</span>
                    </div>
                  )}

                  {payFee > 0 && (
                    <div className="flex justify-between text-[#574960]">
                      <span>Payment Processing Fee</span>
                      <span className="font-medium text-[#2D1F36]">৳{payFee.toLocaleString()}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#574960]">
                    <span>Tax / VAT</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                      Included
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-baseline justify-between border-t border-[#E2D6C3] pt-3">
                  <span className="text-sm font-bold text-[#4B004B]">
                    {isPaid ? 'Total Paid' : 'Total Amount'}
                  </span>
                  <span className="text-lg font-extrabold text-[#4B004B]">
                    ৳{total.toLocaleString()}
                  </span>
                </div>

                <p className="mt-2 text-[10px] leading-snug text-[#8B7D92]">
                  All listed prices include applicable VAT.
                  {biz.tinNumber ? ` · TIN: ${biz.tinNumber}` : ''}
                </p>
              </div>
            </div>

            {/* Footer — pinned cleanly to bottom of single A4 page */}
            <div className="avoid-break mt-auto pt-8">
              <div className="border-t border-[#EFE8DC] pt-4 text-center">
                <p className="text-xs font-bold text-[#4B004B]">
                  Thank you for shopping with Blooming Buy
                </p>
                <p className="mt-1 text-[11px] text-[#7A6B82]">
                  Need assistance? Reach us at{' '}
                  <span className="font-semibold text-[#4B004B]">{supportEmail}</span> ·{' '}
                  <span className="font-semibold text-[#4B004B]">bloomingbuy.shop</span>
                </p>
                <p className="mt-1 text-[10px] text-[#9A8EA1]">
                  This is a computer-generated invoice and does not require a physical signature.
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Luxury Hairline */}
          <div
            className="h-1.5 w-full shrink-0"
            style={{ background: 'linear-gradient(90deg, #C9A86A 0%, #830283 50%, #4B004B 100%)' }}
          />
        </div>
      </div>
    </div>
  );
}

export default function AccountOrderInvoicePageClient() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAF8F4]">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#4B004B] border-t-transparent" />
        </div>
      }
    >
      <InvoiceContent />
    </Suspense>
  );
}
