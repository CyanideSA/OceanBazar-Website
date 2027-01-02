import React, { useState } from "react";
import {
  FiExternalLink,
  FiUser,
  FiPackage,
  FiTruck,
  FiCreditCard,
  FiPhone,
  FiMail,
  FiMapPin,
  FiCopy,
  FiCheck,
  FiTag,
  FiAlertTriangle,
  FiMessageSquare,
  FiLock,
} from "react-icons/fi";
import { format } from "date-fns";

function money(n) {
  return `৳${Number(n || 0).toLocaleString()}`;
}

function isRealEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!e || !e.includes("@")) return false;
  if (e.endsWith("@guest.bloomingbuy.shop") || e.endsWith("@noemail.bloomingbuy.internal")) return false;
  return true;
}

function formatWaPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("880")) return digits;
  if (digits.startsWith("0")) return `88${digits}`;
  return `880${digits}`;
}

function addrLines(a) {
  if (!a) return null;
  const line = [a.line1, a.line2].filter(Boolean).join(", ");
  const region = [a.city, a.district].filter(Boolean).join(", ");
  const postal = a.postalCode ? `Postal: ${a.postalCode}` : "";
  return { line, region, postal };
}

const STATUS_PILL = {
  pending: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  confirmed: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  processing: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  shipped: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  out_for_delivery: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
  delivered: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  cancelled: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  returned: "bg-orange-500/15 text-orange-400 border-orange-500/30",
};

const FULFILLMENT_PILL = {
  unreleased: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  ready: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  released: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  picking: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  picked: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  packing: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  packed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  suspended: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

/**
 * Full order snapshot — reused by Orders, Delivery, Returns, Payments.
 * Displays 100% of checkout credentials, line items, fulfillment state, courier shipments & timeline.
 */
export default function OrderSnapshot({
  order,
  onOpenCustomer,
  onOpenProduct,
  onOpenOrder,
  showTimeline = true,
  showPayments = true,
  showShipments = true,
  actions = null,
  compact = false,
}) {
  const [copiedCode, setCopiedCode] = useState(null);
  if (!order) return null;

  const o = order.order || order;
  const items = o.items || [];
  const user = o.user || o.customer || null;
  const shipping = o.shippingAddress || o.shipping_address || null;
  const timeline = o.timeline || [];
  const payments = o.paymentTxs || o.payment_txs || o.payments || [];
  const shipments = o.shipments || [];
  const courierShipments = o.courierShipments || o.courier_shipments || [];
  const addressInfo = addrLines(shipping);
  const realEmail = isRealEmail(user?.email) ? user.email : null;
  const phone = user?.phone || "";
  const waPhone = formatWaPhone(phone);
  const statusKey = String(o.status || "pending").toLowerCase();
  const fulfillmentKey = String(o.fulfillmentStatus || o.fulfillment_status || "unreleased").toLowerCase();
  const couponCode = o.couponCode || o.coupon?.code || null;

  const copyValue = (val) => {
    if (!val) return;
    navigator.clipboard?.writeText(String(val)).then(() => {
      setCopiedCode(String(val));
      setTimeout(() => setCopiedCode(null), 1800);
    }).catch(() => {});
  };

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-crm-bg/60 border border-crm-border p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-crm-text-dim">Order</p>
            {o.source && (
              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-crm-bg-hover text-crm-text-dim border border-crm-border">
                {String(o.source).replace(/_/g, " ")}
              </span>
            )}
            {user?.userType === "guest" && (
              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                Guest Checkout
              </span>
            )}
          </div>
          <button
            type="button"
            className="text-lg font-extrabold text-crm-primary hover:underline mt-0.5"
            onClick={() => onOpenOrder?.(o.id)}
          >
            #{o.orderNumber || String(o.id || "").slice(-8).toUpperCase()}
          </button>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span className={`crm-badge border capitalize ${STATUS_PILL[statusKey] || ""}`}>
              {statusKey.replace(/_/g, " ")}
            </span>
            <span className={`crm-badge border capitalize ${FULFILLMENT_PILL[fulfillmentKey] || ""}`}>
              Fulfillment: {fulfillmentKey.replace(/_/g, " ")}
            </span>
            <span className="crm-badge border border-crm-border capitalize">
              {String(o.paymentMethod || "cod").toUpperCase()} · {String(o.paymentStatus || o.payment_status || "unpaid").replace(/_/g, " ")}
            </span>
            {o.onHold && (
              <span className="crm-badge border bg-rose-500/20 text-rose-300 border-rose-500/40 flex items-center gap-1">
                <FiAlertTriangle size={11} /> On Hold
              </span>
            )}
            {o.isBackorder && (
              <span className="crm-badge border bg-amber-500/20 text-amber-300 border-amber-500/40">
                Backorder
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-wider text-crm-text-dim">Total Amount</p>
          <p className="text-xl font-extrabold text-crm-text-bright tabular-nums">{money(o.total)}</p>
          {o.createdAt && (
            <p className="text-[10px] text-crm-text-dim mt-1">
              {format(new Date(o.createdAt), "MMM dd, yyyy · HH:mm")}
            </p>
          )}
          {o.shipByDate && (
            <p className="text-[10px] text-amber-400 font-semibold mt-0.5">
              Ship by: {format(new Date(o.shipByDate), "MMM dd, yyyy")}
            </p>
          )}
        </div>
      </div>

      {/* Customer & Synced Checkout Credentials */}
      <div className="crm-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[10px] font-bold text-crm-text-dim uppercase tracking-widest flex items-center gap-1.5">
            <FiUser size={12} /> Customer &amp; Checkout Credentials
          </h4>
          {user?.id && onOpenCustomer && (
            <button
              type="button"
              className="text-xs text-crm-primary hover:underline flex items-center gap-1 font-semibold"
              onClick={() => onOpenCustomer(user.id)}
            >
              Open profile <FiExternalLink size={12} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <p className="text-sm font-bold text-crm-text-bright">{user?.name || "Guest Customer"}</p>
            {phone ? (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  href={`tel:${phone}`}
                  className="inline-flex items-center gap-1 font-mono font-semibold text-crm-primary hover:underline"
                >
                  <FiPhone size={12} /> {phone}
                </a>
                {waPhone && (
                  <a
                    href={`https://wa.me/${waPhone}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold hover:bg-emerald-500/25"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            ) : (
              <p className="text-crm-text-dim">No phone number</p>
            )}
            <p className="text-crm-text-dim flex items-center gap-1.5">
              <FiMail size={12} />
              {realEmail ? realEmail : <span className="italic opacity-70">No email provided</span>}
            </p>
            {user?.id && <p className="text-[10px] font-mono text-crm-text-muted">Customer ID: {user.id}</p>}
          </div>

          <div className="space-y-1 sm:border-l sm:border-crm-border sm:pl-3">
            <p className="text-[10px] font-bold uppercase text-crm-text-dim flex items-center gap-1">
              <FiMapPin size={11} /> Delivery Address
            </p>
            {addressInfo ? (
              <>
                {shipping?.label && (
                  <p className="text-[11px] font-semibold text-crm-primary">{shipping.label}</p>
                )}
                {addressInfo.line && <p className="text-xs font-medium text-crm-text-bright">{addressInfo.line}</p>}
                {addressInfo.region && <p className="text-xs text-crm-text-dim">{addressInfo.region}</p>}
                {addressInfo.postal && <p className="text-[11px] text-crm-text-dim">{addressInfo.postal}</p>}
                {(shipping?.pathaoCityName || shipping?.pathao_city_name) && (
                  <p className="text-[10px] text-crm-text-dim mt-1">
                    Courier Zone: {shipping.pathaoCityName || shipping.pathao_city_name}
                    {(shipping.pathaoZoneName || shipping.pathao_zone_name) ? ` / ${shipping.pathaoZoneName || shipping.pathao_zone_name}` : ""}
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-crm-text-dim italic">No delivery address recorded</p>
            )}
          </div>
        </div>

        {o.notes && (
          <div className="pt-2.5 border-t border-crm-border flex items-start gap-2 text-xs">
            <FiMessageSquare size={14} className="text-crm-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-crm-text-dim">Customer Order Note</p>
              <p className="text-crm-text-bright whitespace-pre-wrap mt-0.5">{o.notes}</p>
            </div>
          </div>
        )}

        {o.internalNotes && (
          <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5 flex items-start gap-2 text-xs">
            <FiLock size={13} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Internal Staff Note (Hidden from Customer)</p>
              <p className="text-crm-text-bright whitespace-pre-wrap mt-0.5">{o.internalNotes}</p>
            </div>
          </div>
        )}
      </div>

      {/* Line items */}
      <div className="space-y-2">
        <h4 className="text-[10px] font-bold text-crm-text-dim uppercase tracking-widest flex items-center gap-1.5">
          <FiPackage size={12} /> Order Items ({items.length})
        </h4>
        {items.length === 0 && (
          <p className="text-xs text-crm-text-dim">No line items</p>
        )}
        {items.map((item, i) => {
          const title = item.productTitle || item.title || item.productId;
          const price = item.unitPrice ?? item.price ?? 0;
          const img = item.productImage || item.image || item.product?.assets?.[0]?.url;
          return (
            <div key={item.id || i} className="flex gap-3 items-center p-2.5 rounded-xl bg-crm-bg border border-crm-border">
              <div className="w-12 h-12 rounded-lg bg-crm-bg-hover overflow-hidden flex-shrink-0 flex items-center justify-center border border-crm-border">
                {img ? (
                  <img src={img} alt={title} className="w-full h-full object-cover" />
                ) : (
                  <FiPackage className="text-crm-text-dim" size={18} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                {onOpenProduct && item.productId ? (
                  <button
                    type="button"
                    className="text-sm font-semibold text-crm-primary hover:underline truncate block text-left"
                    onClick={() => onOpenProduct(item.productId)}
                  >
                    {title}
                  </button>
                ) : (
                  <p className="text-sm font-semibold text-crm-text-bright truncate">{title}</p>
                )}
                {(item.variantLabel || item.variant_label) && (
                  <p className="text-[11px] text-crm-primary font-medium truncate">
                    {item.variantLabel || item.variant_label}
                  </p>
                )}
                <p className="text-[11px] text-crm-text-dim">
                  Qty: <span className="font-semibold text-crm-text-bright">{item.quantity}</span> × {money(price)}
                </p>
              </div>
              <p className="text-sm font-bold text-crm-text-bright flex-shrink-0 tabular-nums">
                {money(item.lineTotal ?? Number(price) * Number(item.quantity || 0))}
              </p>
            </div>
          );
        })}
      </div>

      {/* Synced Order Summary */}
      <div className="crm-card p-4 space-y-2 text-sm">
        <div className="flex justify-between text-crm-text-dim">
          <span>Product Subtotal</span>
          <span className="tabular-nums font-medium text-crm-text-bright">{money(o.subtotal)}</span>
        </div>
        {Number(o.discount) > 0 && (
          <div className="flex justify-between text-emerald-400">
            <span className="flex items-center gap-1.5">
              Coupon Discount
              {couponCode && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 font-mono text-[10px] font-bold">
                  <FiTag size={10} /> {couponCode}
                </span>
              )}
            </span>
            <span className="tabular-nums font-semibold">-{money(o.discount)}</span>
          </div>
        )}
        {Number(o.obDiscount || o.ob_discount) > 0 && (
          <div className="flex justify-between text-emerald-400">
            <span>Bloom Points ({o.obPointsUsed || 0} pts)</span>
            <span className="tabular-nums font-semibold">-{money(o.obDiscount || o.ob_discount)}</span>
          </div>
        )}
        <div className="flex justify-between text-crm-text-dim">
          <span>Shipping</span>
          {Number(o.shippingFee ?? o.shipping_fee ?? o.shippingCost ?? 0) === 0 ? (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              Free
            </span>
          ) : (
            <span className="tabular-nums font-medium text-crm-text-bright">
              {money(o.shippingFee ?? o.shipping_fee ?? o.shippingCost)}
            </span>
          )}
        </div>
        <div className="flex justify-between items-center text-crm-text-dim">
          <span>Tax / VAT</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            Included
          </span>
        </div>
        {Number(o.serviceFee || o.service_fee) > 0 && (
          <div className="flex justify-between text-crm-text-dim">
            <span>Service Fee</span>
            <span className="tabular-nums">{money(o.serviceFee || o.service_fee)}</span>
          </div>
        )}
        {Number(o.codFee) > 0 && (
          <div className="flex justify-between text-crm-text-dim">
            <span>COD Fee</span>
            <span className="tabular-nums">{money(o.codFee)}</span>
          </div>
        )}
        <div className="flex justify-between font-extrabold text-base text-crm-text-bright border-t border-crm-border pt-2.5 mt-1">
          <span>Total Amount</span>
          <span className="tabular-nums">{money(o.total)}</span>
        </div>
        {o.trackingNumber && (
          <div className="flex items-center justify-between pt-2 border-t border-crm-border/60 text-xs">
            <span className="text-crm-text-dim">Primary Tracking:</span>
            <button
              type="button"
              onClick={() => copyValue(String(o.trackingNumber).trim())}
              className="inline-flex items-center gap-1.5 font-mono font-bold text-crm-primary hover:underline"
            >
              {String(o.trackingNumber).trim()}
              {copiedCode === String(o.trackingNumber).trim() ? <FiCheck size={12} /> : <FiCopy size={12} />}
            </button>
          </div>
        )}
      </div>

      {/* Payments */}
      {showPayments && payments.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold text-crm-text-dim uppercase tracking-widest flex items-center gap-1.5">
            <FiCreditCard size={12} /> Payment Transactions
          </h4>
          {payments.map((tx) => (
            <div key={tx.id} className="flex justify-between text-xs p-2.5 rounded-lg border border-crm-border bg-crm-bg">
              <span className="text-crm-text-bright capitalize">{tx.method} · {tx.status}</span>
              <span className="font-bold tabular-nums">{money(tx.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Shipments */}
      {showShipments && (shipments.length > 0 || courierShipments.length > 0) && (
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold text-crm-text-dim uppercase tracking-widest flex items-center gap-1.5">
            <FiTruck size={12} /> Courier &amp; Shipments
          </h4>
          {courierShipments.map((cs) => {
            const code = String(cs.tracking_code || cs.trackingCode || cs.consignment_id || "").trim();
            return (
              <div key={cs.id} className="text-xs p-3 rounded-lg border border-crm-border bg-crm-bg flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-crm-text-bright capitalize">
                    {cs.courier_provider || cs.courierProvider || "Courier"} ·{" "}
                    <span className="text-crm-primary">
                      {String(cs.internal_status || cs.internalStatus || cs.courier_status || "pending").replace(/_/g, " ")}
                    </span>
                  </p>
                  {code && <p className="font-mono text-crm-text-dim mt-0.5 truncate">{code}</p>}
                  {cs.consignment_id && cs.consignment_id !== code && (
                    <p className="text-[10px] text-crm-text-muted">Consignment: {cs.consignment_id}</p>
                  )}
                </div>
                {code && (
                  <button
                    type="button"
                    onClick={() => copyValue(code)}
                    className="crm-btn text-[11px] py-1 px-2 shrink-0"
                  >
                    {copiedCode === code ? <FiCheck size={12} /> : <FiCopy size={12} />} Copy
                  </button>
                )}
              </div>
            );
          })}
          {shipments.map((s) => {
            const code = String(s.trackingNumber || "").trim();
            return (
              <div key={s.id} className="text-xs p-3 rounded-lg border border-crm-border bg-crm-bg flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-crm-text-bright capitalize">{s.carrier} · {String(s.status || "").replace(/_/g, " ")}</p>
                  {code && <p className="font-mono text-crm-text-dim mt-0.5">{code}</p>}
                </div>
                {code && (
                  <button type="button" onClick={() => copyValue(code)} className="crm-btn text-[11px] py-1 px-2">
                    {copiedCode === code ? <FiCheck size={12} /> : <FiCopy size={12} />} Copy
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Timeline */}
      {showTimeline && timeline.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold text-crm-text-dim uppercase tracking-widest">Order Timeline</h4>
          <ol className="space-y-2.5 border-l-2 border-crm-primary/30 pl-4">
            {[...timeline].reverse().map((t) => (
              <li key={t.id} className="relative text-xs">
                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-crm-primary ring-2 ring-crm-bg-card" />
                <p className="font-semibold text-crm-text-bright capitalize">{String(t.status || "").replace(/_/g, " ")}</p>
                {t.note && <p className="text-crm-text-dim mt-0.5">{t.note}</p>}
                <p className="text-[10px] text-crm-text-muted mt-0.5">
                  {t.createdAt ? format(new Date(t.createdAt), "MMM dd, yyyy · HH:mm") : ""} · {t.actorType || t.actor_type || "system"}
                </p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {actions}
    </div>
  );
}
