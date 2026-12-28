import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiSearch,
  FiTruck,
  FiDownload,
  FiRefreshCw,
  FiPackage,
  FiDollarSign,
  FiClock,
  FiX,
  FiBox,
  FiCheckSquare,
  FiPrinter,
  FiPauseCircle,
  FiPlayCircle,
  FiEdit2,
  FiSave,
  FiSliders,
  FiCheckCircle,
  FiAlertTriangle,
  FiTag,
} from "react-icons/fi";
import { adminApi } from "../lib/api";
import { consumeDeepLink, DEEP_LINK } from "../lib/deepLink";
import { useToast } from "../components/ToastProvider";
import OrderSnapshot from "../components/OrderSnapshot";
import CourierBookingModal from "../components/CourierBookingModal";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";

/** Lowercase — matches BFF / Prisma order.status */
const STATUS_CONFIG = {
  pending:          { label: "Pending",          cls: "text-amber-400 bg-amber-500/15 border-amber-500/30" },
  confirmed:        { label: "Confirmed",        cls: "text-sky-400 bg-sky-500/15 border-sky-500/30" },
  processing:       { label: "Processing",       cls: "text-indigo-400 bg-indigo-500/15 border-indigo-500/30" },
  shipped:          { label: "Shipped",          cls: "text-purple-300 bg-purple-500/15 border-purple-500/30" },
  out_for_delivery: { label: "Out for Delivery", cls: "text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-500/30" },
  delivered:        { label: "Delivered",        cls: "text-emerald-400 bg-emerald-500/15 border-emerald-500/30" },
  cancelled:        { label: "Cancelled",        cls: "text-rose-400 bg-rose-500/15 border-rose-500/30" },
  returned:         { label: "Returned",         cls: "text-orange-400 bg-orange-500/15 border-orange-500/30" },
};

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
];

const PIPELINE_STEPS = [
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

const FULFILLMENT_STAGES = [
  { value: "unreleased", label: "Unreleased" },
  { value: "ready", label: "Ready to Pick" },
  { value: "released", label: "Released to Warehouse" },
  { value: "picking", label: "Picking Items" },
  { value: "picked", label: "Picked" },
  { value: "packing", label: "Packing Parcel" },
  { value: "packed", label: "Packed & Ready for Courier" },
  { value: "suspended", label: "Suspended" },
];

const PAYMENT_STATUSES = [
  { value: "unpaid", label: "Unpaid (COD Due)" },
  { value: "paid", label: "Paid / Collected" },
  { value: "partial", label: "Partially Paid" },
  { value: "refunded", label: "Refunded" },
];

function normalizePaymentStatus(raw) {
  const s = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  return s || "unpaid";
}

function paymentIsPaid(raw) {
  const n = normalizePaymentStatus(raw);
  return n === "paid" || n === "completed" || n === "captured";
}

function paymentStatusLabel(raw) {
  const n = normalizePaymentStatus(raw);
  const labels = {
    unpaid: "Unpaid",
    paid: "Paid",
    partial: "Partial",
    pending: "Pending",
    under_verification: "Under Verification",
    pending_verification: "Under Verification",
    failed: "Failed",
    refunded: "Refunded",
    partially_refunded: "Partially Refunded",
    authorized: "Authorized",
    processing: "Processing",
  };
  return labels[n] || (raw ? String(raw) : "Unpaid");
}

function isRealEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  return Boolean(e && e.includes("@") && !e.endsWith("@guest.bloomingbuy.shop") && !e.endsWith("@noemail.bloomingbuy.internal"));
}

export default function OrdersPage({ initialSearch = "", liveTick = 0, onOpenCustomer, onOpenProduct }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [detailOrder, setDetailOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState("overview"); // "overview" | "fulfillment"
  const [showCourierModal, setShowCourierModal] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Fulfillment control center state
  const [fulfillmentForm, setFulfillmentForm] = useState({
    fulfillmentStatus: "unreleased",
    onHold: false,
    isBackorder: false,
    shipByDate: "",
    internalNotes: "",
  });
  const [trackingForm, setTrackingForm] = useState({
    carrier: "Steadfast",
    trackingNumber: "",
    markShipped: true,
  });
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState({
    line1: "",
    city: "",
    district: "",
    postalCode: "",
    notes: "",
  });

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const apiStatus =
        statusFilter === "ALL" ? undefined : statusFilter === "HOLD" ? "hold" : statusFilter;
      const res = await adminApi.orders({ status: apiStatus, limit: 100 });
      setRows(res?.orders || []);
    } catch {
      toast.error("Failed to fetch orders");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders, liveTick]);

  useEffect(() => {
    if (initialSearch) setSearchTerm(initialSearch);
  }, [initialSearch]);

  const hydrateDrawerForms = (o) => {
    if (!o) return;
    setFulfillmentForm({
      fulfillmentStatus: String(o.fulfillmentStatus || "unreleased").toLowerCase(),
      onHold: Boolean(o.onHold),
      isBackorder: Boolean(o.isBackorder),
      shipByDate: o.shipByDate ? String(o.shipByDate).slice(0, 10) : "",
      internalNotes: o.internalNotes || "",
    });
    setTrackingForm({
      carrier: o.courierShipments?.[0]?.courier_provider || o.shipments?.[0]?.carrier || "Steadfast",
      trackingNumber: (o.trackingNumber || "").trim(),
      markShipped: ["pending", "confirmed", "processing"].includes(String(o.status || "").toLowerCase()),
    });
    const a = o.shippingAddress || {};
    setAddressForm({
      line1: a.line1 || "",
      city: a.city || "",
      district: a.district || "",
      postalCode: a.postalCode || "",
      notes: o.notes || "",
    });
    setEditingAddress(false);
  };

  const openDetail = async (orderId) => {
    setDetailLoading(true);
    try {
      const res = await adminApi.orderDetail(orderId);
      setDetailOrder(res);
      hydrateDrawerForms(res?.order || res);
    } catch {
      toast.error("Failed to load order details");
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    let id = initialSearch;
    const fromSs = consumeDeepLink(DEEP_LINK.order);
    if (fromSs) {
      id = fromSs;
      setSearchTerm(fromSs);
    }
    if (id && String(id).length >= 6) {
      openDetail(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearch]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      pending: rows.filter((o) => o.status === "pending").length,
      inTransit: rows.filter((o) => ["confirmed", "processing", "shipped", "out_for_delivery"].includes(o.status)).length,
      delivered: rows.filter((o) => o.status === "delivered").length,
      onHold: rows.filter((o) => o.onHold).length,
      revenue: rows
        .filter((o) => !["cancelled", "returned"].includes(o.status))
        .reduce((s, o) => s + (Number(o.total) || 0), 0),
    }),
    [rows]
  );

  const filteredOrders = useMemo(() => {
    if (!searchTerm) return rows;
    const q = searchTerm.toLowerCase().trim();
    return rows.filter((o) => {
      const custName = o.customer?.name || o.user?.name || "";
      const custEmail = o.customer?.email || o.user?.email || "";
      const custPhone = o.customer?.phone || o.user?.phone || "";
      const addrText = [o.shippingAddress?.line1, o.shippingAddress?.city, o.shippingAddress?.district]
        .filter(Boolean)
        .join(" ");
      return (
        o.id?.toLowerCase().includes(q) ||
        o.orderNumber?.toLowerCase().includes(q) ||
        custName.toLowerCase().includes(q) ||
        custEmail.toLowerCase().includes(q) ||
        custPhone.toLowerCase().includes(q) ||
        addrText.toLowerCase().includes(q) ||
        o.trackingNumber?.toLowerCase().includes(q)
      );
    });
  }, [rows, searchTerm]);

  const downloadCSV = (filename, headers, dataRows) => {
    const csv = [headers, ...dataRows]
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename}-${format(new Date(), "yyyy-MM-dd")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportOrders = () => {
    downloadCSV(
      "bloomingbuy-orders",
      ["Order #", "Customer", "Phone", "Email", "Address", "District", "City", "Status", "Fulfillment", "Payment", "Coupon", "Tracking", "Total (BDT)", "Date"],
      filteredOrders.map((o) => [
        o.orderNumber || o.id,
        o.user?.name || o.customer?.name || "Guest",
        o.user?.phone || o.customer?.phone || "",
        isRealEmail(o.user?.email || o.customer?.email) ? (o.user?.email || o.customer?.email) : "",
        o.shippingAddress?.line1 || "",
        o.shippingAddress?.district || "",
        o.shippingAddress?.city || "",
        o.status,
        o.fulfillmentStatus || "unreleased",
        paymentStatusLabel(o.paymentStatus),
        o.couponCode || o.coupon?.code || "",
        (o.trackingNumber || "").trim(),
        Number(o.total || 0).toFixed(2),
        o.createdAt ? format(new Date(o.createdAt), "yyyy-MM-dd HH:mm") : "",
      ])
    );
    toast.success(`Exported ${filteredOrders.length} orders`);
  };

  const currentOrder = detailOrder?.order || null;

  const handleStatusChange = async (orderId, newStatus, customNote) => {
    setActionBusy(true);
    try {
      await adminApi.updateOrderStatus(orderId, {
        status: newStatus,
        ...(customNote ? { note: customNote } : {}),
      });
      toast.success(`Order updated to ${STATUS_CONFIG[newStatus]?.label || newStatus} & synced to customer`);
      fetchOrders();
      if (detailOrder?.order?.id === orderId) openDetail(orderId);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Status update failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveFulfillment = async () => {
    if (!currentOrder) return;
    setActionBusy(true);
    try {
      await adminApi.updateOrderFulfillment(currentOrder.id, {
        fulfillmentStatus: fulfillmentForm.fulfillmentStatus,
        onHold: fulfillmentForm.onHold,
        isBackorder: fulfillmentForm.isBackorder,
        shipByDate: fulfillmentForm.shipByDate || null,
        internalNotes: fulfillmentForm.internalNotes,
      });
      toast.success("Fulfillment settings saved & synced");
      openDetail(currentOrder.id);
      fetchOrders();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Could not save fulfillment settings");
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleHold = async () => {
    if (!currentOrder) return;
    const nextHold = !currentOrder.onHold;
    setActionBusy(true);
    try {
      await adminApi.updateOrderFulfillment(currentOrder.id, { onHold: nextHold });
      toast.success(nextHold ? "Order placed on hold" : "Order hold released");
      openDetail(currentOrder.id);
      fetchOrders();
    } catch {
      toast.error("Failed to toggle hold");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveTracking = async () => {
    if (!currentOrder || !trackingForm.trackingNumber.trim()) {
      toast.error("Enter a tracking number first");
      return;
    }
    setActionBusy(true);
    try {
      await adminApi.updateOrderTracking(currentOrder.id, {
        carrier: trackingForm.carrier.trim() || "Steadfast",
        trackingNumber: trackingForm.trackingNumber.trim(),
        markShipped: trackingForm.markShipped,
      });
      toast.success("Tracking saved & synced to customer order page");
      openDetail(currentOrder.id);
      fetchOrders();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save tracking");
    } finally {
      setActionBusy(false);
    }
  };

  const handlePaymentStatusChange = async (nextPaymentStatus) => {
    if (!currentOrder) return;
    setActionBusy(true);
    try {
      await adminApi.updatePaymentStatus(currentOrder.id, { paymentStatus: nextPaymentStatus });
      toast.success(`Payment status updated to ${paymentStatusLabel(nextPaymentStatus)}`);
      openDetail(currentOrder.id);
      fetchOrders();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Payment update failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSyncSteadfast = async (clearManualOverride = false) => {
    if (!currentOrder) return;
    setActionBusy(true);
    try {
      const res = await adminApi.syncOrderSteadfast(currentOrder.id, { clearManualOverride });
      toast.success(
        clearManualOverride
          ? "Steadfast auto-sync resumed & status refreshed"
          : res?.courierStatus
            ? `Synced with Steadfast (${res.courierStatus})`
            : "Checked Steadfast live status"
      );
      openDetail(currentOrder.id);
      fetchOrders();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Steadfast sync failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveAddress = async () => {
    if (!currentOrder) return;
    setActionBusy(true);
    try {
      await adminApi.updateOrderShippingAddress(currentOrder.id, addressForm);
      toast.success("Delivery address & notes updated & synced");
      setEditingAddress(false);
      openDetail(currentOrder.id);
      fetchOrders();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Could not update address");
    } finally {
      setActionBusy(false);
    }
  };

  const openThermalLabel = async (orderId) => {
    try {
      const html = await adminApi.orderThermalLabelHtml(orderId);
      const win = window.open("", "_blank", "width=460,height=680");
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
      }
    } catch {
      toast.error("Could not generate thermal parcel label");
    }
  };

  const printAdminInvoice = (o) => {
    if (!o) return;
    const cleanNum = String(o.orderNumber || o.id || "").replace(/^#/, "").replace(/[\\/:*?"<>|]/g, "").trim();
    const orderDateStr = o.createdAt ? format(new Date(o.createdAt), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");
    const pdfTitle = `blooming_buy_#${cleanNum}_${orderDateStr}`;
    const addr = o.shippingAddress
      ? [o.shippingAddress.line1, o.shippingAddress.city, o.shippingAddress.district, o.shippingAddress.postalCode].filter(Boolean).join(", ")
      : "—";
    const itemsHtml = (o.items || [])
      .map(
        (it, i) =>
          `<tr style="background:${i % 2 === 1 ? "#FAF8F4" : "#fff"}"><td style="padding:10px 12px;border-bottom:1px solid #EFE8DC">${it.productTitle}${it.variantLabel ? `<br><small style="color:#7A6B82">${it.variantLabel}</small>` : ""}</td><td style="padding:10px 12px;border-bottom:1px solid #EFE8DC;text-align:center">${it.quantity}</td><td style="padding:10px 12px;border-bottom:1px solid #EFE8DC;text-align:right">৳${Number(it.unitPrice || 0).toLocaleString()}</td><td style="padding:10px 12px;border-bottom:1px solid #EFE8DC;text-align:right;font-weight:700">৳${Number(it.lineTotal || 0).toLocaleString()}</td></tr>`
      )
      .join("");
    const win = window.open("", "_blank", "width=840,height=960");
    if (!win) return;
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${pdfTitle}</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Poppins,system-ui,-apple-system,sans-serif;color:#2D1F36;background:#F5F1EA;-webkit-print-color-adjust:exact;print-color-adjust:exact}.wrap{padding:24px 16px}.sheet{width:100%;max-width:794px;min-height:1050px;margin:0 auto;background:#fff;border:1px solid #E5DDD0;border-radius:16px;overflow:hidden;display:flex;flex-direction:column}.bar-top{height:10px;background:linear-gradient(90deg,#4B004B 0%,#830283 50%,#C2185B 78%,#C9A86A 100%)}.bar-bot{height:6px;background:linear-gradient(90deg,#C9A86A 0%,#830283 50%,#4B004B 100%)}.inner{padding:36px 40px;flex:1;display:flex;flex-direction:column}table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;background:#4B004B;color:#fff;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.06em}.no-print{text-align:center;margin-bottom:16px}@media print{html,body{width:210mm;height:297mm;overflow:hidden;background:#fff}.wrap{padding:0}.no-print{display:none!important}.sheet{max-width:210mm;width:210mm;height:297mm;min-height:297mm;border:none;border-radius:0;box-shadow:none}.inner{padding:12mm}}</style></head><body><div class="wrap"><div class="no-print"><button onclick="window.print()" style="background:linear-gradient(100deg,#4B004B,#830283,#C2185B);color:#fff;border:none;padding:10px 26px;border-radius:999px;font-weight:700;cursor:pointer;font-size:13px">Print / Save PDF (${pdfTitle}.pdf)</button></div><div class="sheet"><div class="bar-top"></div><div class="inner"><div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #EFE8DC;padding-bottom:18px"><div><img src="https://bloomingbuy.shop/brand/logo-light.png" alt="Blooming Buy" style="height:52px;width:auto;object-fit:contain;margin-bottom:6px"><div style="font-size:12px;color:#6B5B73"><strong style="color:#4B004B">bloomingbuy.shop</strong> · contact@bloomingbuy.shop</div></div><div style="text-align:right"><div style="font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#C9A86A">Tax Invoice</div><div style="font-size:20px;font-weight:800;color:#4B004B;margin-top:2px">#${cleanNum}</div><div style="font-size:12px;color:#6B5B73;margin-top:2px">Issued ${o.createdAt ? format(new Date(o.createdAt), "MMM dd, yyyy") : ""}</div></div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:18px;font-size:12px"><div style="background:#FAF8F4;border:1px solid #EFE8DC;border-radius:12px;padding:14px"><div style="font-size:10px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9A7A42;margin-bottom:6px">Bill To</div><div style="font-size:14px;font-weight:700;color:#2D1F36">${o.user?.name || "Guest"}</div><div style="margin-top:4px;color:#574960;line-height:1.5">${addr}</div><div style="margin-top:6px;color:#574960">${o.user?.phone ? `<div><strong style="color:#4B004B">Phone:</strong> ${o.user.phone}</div>` : ""}${isRealEmail(o.user?.email) ? `<div><strong style="color:#4B004B">Email:</strong> ${o.user.email}</div>` : ""}</div></div><div style="background:#FAF8F4;border:1px solid #EFE8DC;border-radius:12px;padding:14px"><div style="font-size:10px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#9A7A42;margin-bottom:6px">Order Summary</div><div style="display:flex;justify-content:space-between;padding:3px 0"><span>Payment</span><strong>${String(o.paymentMethod || "COD").toUpperCase()} (${paymentStatusLabel(o.paymentStatus)})</strong></div><div style="display:flex;justify-content:space-between;padding:3px 0"><span>Status</span><strong style="color:#4B004B">${String(o.status || "").toUpperCase()}</strong></div>${o.trackingNumber ? `<div style="display:flex;justify-content:space-between;padding:3px 0"><span>Tracking</span><strong>${String(o.trackingNumber).trim()}</strong></div>` : ""}<div style="display:flex;justify-content:space-between;padding:6px 0 0;margin-top:6px;border-top:1px solid #E8DFD1;font-weight:800;color:#4B004B;font-size:14px"><span>Total Amount</span><span>৳${Number(o.total || 0).toLocaleString()}</span></div></div></div><div style="margin-top:18px;border:1px solid #EFE8DC;border-radius:12px;overflow:hidden"><table><thead><tr><th>Product</th><th style="text-align:center;width:64px">Qty</th><th style="text-align:right;width:110px">Unit Price</th><th style="text-align:right;width:110px">Amount</th></tr></thead><tbody>${itemsHtml}</tbody></table></div><div style="margin-top:18px;margin-left:auto;width:300px;background:#FAF8F4;border:1px solid #EFE8DC;border-radius:12px;padding:14px;font-size:13px"><div style="display:flex;justify-content:space-between;padding:3px 0"><span>Product Subtotal</span><strong>৳${Number(o.subtotal || 0).toLocaleString()}</strong></div>${Number(o.discount) > 0 ? `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#059669"><span>Coupon${o.couponCode ? ` (${o.couponCode})` : ""}</span><span>-৳${Number(o.discount).toLocaleString()}</span></div>` : ""}${Number(o.obDiscount) > 0 ? `<div style="display:flex;justify-content:space-between;padding:3px 0;color:#059669"><span>Bloom Points</span><span>-৳${Number(o.obDiscount).toLocaleString()}</span></div>` : ""}<div style="display:flex;justify-content:space-between;padding:3px 0"><span>Delivery</span><strong>${Number(o.shippingFee || 0) === 0 ? "Free" : `৳${Number(o.shippingFee).toLocaleString()}`}</strong></div><div style="display:flex;justify-content:space-between;padding:3px 0"><span>Tax / VAT</span><span style="background:#D1FAE5;color:#065F46;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700">Included</span></div><div style="display:flex;justify-content:space-between;padding:10px 0 0;margin-top:8px;border-top:1px solid #E2D6C3;font-size:16px;font-weight:800;color:#4B004B"><span>Total Amount</span><span>৳${Number(o.total || 0).toLocaleString()}</span></div></div>${o.notes ? `<p style="margin-top:14px;font-size:12px;color:#574960"><strong>Customer Note:</strong> ${o.notes}</p>` : ""}<div style="margin-top:auto;padding-top:24px"><div style="border-top:1px solid #EFE8DC;padding-top:14px;text-align:center"><div style="font-size:12px;font-weight:700;color:#4B004B">Thank you for shopping with Blooming Buy</div><div style="font-size:11px;color:#7A6B82;margin-top:4px">Need assistance? Reach us at <strong style="color:#4B004B">contact@bloomingbuy.shop</strong> · <strong style="color:#4B004B">bloomingbuy.shop</strong></div><div style="font-size:10px;color:#9A8EA1;margin-top:3px">This is a computer-generated invoice and does not require a physical signature.</div></div></div></div><div class="bar-bot"></div></div></div></body></html>`);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-600/25 text-crm-primary border border-crm-primary/30">
            <FiPackage size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright tracking-tight">Order Management &amp; Fulfillment</h2>
            <p className="text-crm-text-dim text-sm">Real-time synced pipeline · customer credentials, courier dispatch &amp; live tracking</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="crm-btn" onClick={fetchOrders}><FiRefreshCw /> Refresh</button>
          <button type="button" className="crm-btn crm-btn-primary" onClick={exportOrders} aria-label="Export orders as CSV">
            <FiDownload /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Total Orders", value: stats.total, icon: FiPackage, color: "text-crm-primary" },
          { label: "Pending Review", value: stats.pending, icon: FiClock, color: "text-amber-400" },
          { label: "In Fulfillment", value: stats.inTransit, icon: FiTruck, color: "text-purple-400" },
          { label: "Delivered", value: stats.delivered, icon: FiCheckCircle, color: "text-emerald-400" },
          { label: "Active Order Value", value: `৳${stats.revenue.toLocaleString()}`, icon: FiDollarSign, color: "text-emerald-400" },
        ].map((s, i) => (
          <div key={i} className="crm-card flex items-center gap-3">
            <div className={`p-2.5 rounded-xl bg-crm-bg-hover ${s.color}`}><s.icon size={18} /></div>
            <div className="min-w-0">
              <p className="text-[10px] text-crm-text-dim uppercase font-bold tracking-wider truncate">{s.label}</p>
              <p className="text-lg font-extrabold text-crm-text-bright tabular-nums">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Color-Coded Pipeline Tabs + Search */}
      <div className="crm-card space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "ALL", label: "All Orders" },
            ...ORDER_STATUSES.map((s) => ({ key: s, label: STATUS_CONFIG[s].label })),
            { key: "HOLD", label: `On Hold${stats.onHold ? ` (${stats.onHold})` : ""}` },
          ].map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  active
                    ? "bg-crm-primary text-white border-crm-primary shadow-sm"
                    : "bg-crm-bg text-crm-text-dim border-crm-border hover:text-crm-text-bright hover:border-crm-primary/40"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
          <input
            type="text"
            placeholder="Search by Order #, Customer Name, Phone, Email, District/City, or Tracking #..."
            className="crm-input pl-10"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="crm-table-container overflow-x-auto">
        {loading ? (
          <div className="p-20 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-primary" /></div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-crm-text-dim">
            <FiPackage size={40} className="mx-auto mb-4 opacity-20" />
            <p>No orders match your filter</p>
          </div>
        ) : (
          <table className="crm-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer &amp; Phone</th>
                <th>Destination</th>
                <th>Status &amp; Fulfillment</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Date</th>
                <th className="text-right">Quick Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const cfg = STATUS_CONFIG[order.status] || {};
                const phone = order.customer?.phone || order.user?.phone || "";
                const name = order.customer?.name || order.user?.name || "Guest";
                const distCity = [order.shippingAddress?.city, order.shippingAddress?.district].filter(Boolean).join(", ");
                return (
                  <tr key={order.id} className="group cursor-pointer" onClick={() => openDetail(order.id)}>
                    <td>
                      <div className="flex flex-col gap-1">
                        <span className="font-mono text-xs font-bold text-crm-primary bg-crm-primary-dim px-2 py-1 rounded w-fit">
                          #{(order.orderNumber || order.id.slice(-8)).toUpperCase()}
                        </span>
                        <div className="flex items-center gap-1">
                          {order.onHold && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400">
                              HOLD
                            </span>
                          )}
                          {order.couponCode && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 inline-flex items-center gap-0.5">
                              <FiTag size={9} /> {order.couponCode}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <p className="font-semibold text-crm-text-bright text-sm">{name}</p>
                      <p className="text-[11px] font-mono text-crm-primary">{phone || "—"}</p>
                    </td>
                    <td>
                      <p className="text-xs text-crm-text-bright truncate max-w-[170px]">{distCity || "—"}</p>
                      {order.trackingNumber && (
                        <p className="text-[10px] font-mono text-crm-text-dim truncate max-w-[170px]">
                          TRK: {String(order.trackingNumber).trim()}
                        </p>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-col gap-1">
                        <span className={`crm-badge border w-fit ${cfg.cls}`}>{cfg.label || order.status}</span>
                        <span className="text-[10px] text-crm-text-dim capitalize">
                          Stage: {String(order.fulfillmentStatus || "unreleased").replace(/_/g, " ")}
                        </span>
                      </div>
                    </td>
                    <td>
                      <p className="text-[11px] font-bold uppercase text-crm-text-bright">
                        {String(order.paymentMethod || "cod").toUpperCase()}
                      </p>
                      <span className={`text-[10px] font-bold uppercase ${paymentIsPaid(order.paymentStatus) ? "text-emerald-400" : "text-amber-400"}`}>
                        {paymentStatusLabel(order.paymentStatus)}
                      </span>
                    </td>
                    <td className="font-extrabold tabular-nums text-crm-text-bright">৳{Number(order.total).toLocaleString()}</td>
                    <td className="text-xs text-crm-text-dim whitespace-nowrap">{format(new Date(order.createdAt), "MMM dd, HH:mm")}</td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <select
                        className="crm-input w-auto text-xs py-1 px-2 h-8"
                        aria-label={`Order status for ${order.orderNumber || order.id}`}
                        value={order.status}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>{STATUS_CONFIG[s]?.label}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Order Detail & Fulfillment Control Drawer */}
      <AnimatePresence>
        {(detailOrder || detailLoading) && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50"
              onClick={() => setDetailOrder(null)}
            />
            <motion.div
              data-section="order-detail"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="order-detail fixed right-0 top-0 bottom-0 w-full max-w-2xl bg-crm-bg-card border-l border-crm-border z-50 flex flex-col overflow-hidden shadow-2xl"
            >
              {detailLoading ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-primary" />
                </div>
              ) : currentOrder ? (
                <>
                  {/* Drawer Header */}
                  <div className="p-4 sm:p-5 border-b border-crm-border flex flex-wrap items-center justify-between gap-3 bg-crm-bg-alt/60">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-base sm:text-lg text-crm-text-bright">
                          Order #{(currentOrder.orderNumber || currentOrder.id).toUpperCase()}
                        </h3>
                        {currentOrder.onHold && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            <FiAlertTriangle size={10} /> ON HOLD
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-crm-text-dim">
                        {currentOrder.createdAt ? format(new Date(currentOrder.createdAt), "MMMM dd, yyyy · HH:mm") : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => printAdminInvoice(currentOrder)}
                        className="crm-btn text-xs py-1.5 px-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white border-0 hover:brightness-110"
                      >
                        <FiPrinter size={13} /> Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => openThermalLabel(currentOrder.id)}
                        className="crm-btn text-xs py-1.5 px-3"
                      >
                        <FiBox size={13} /> Label
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailOrder(null)}
                        className="p-2 hover:bg-crm-bg-hover rounded-lg text-crm-text-dim"
                      >
                        <FiX size={20} />
                      </button>
                    </div>
                  </div>

                  {/* Drawer Tabs */}
                  <div className="px-5 pt-3 pb-2 border-b border-crm-border flex items-center gap-2 bg-crm-bg/40">
                    <button
                      type="button"
                      onClick={() => setDrawerTab("overview")}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        drawerTab === "overview"
                          ? "bg-crm-primary text-white"
                          : "text-crm-text-dim hover:text-crm-text-bright hover:bg-crm-bg-hover"
                      }`}
                    >
                      <FiPackage className="inline mr-1.5" /> Order Summary &amp; Credentials
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerTab("fulfillment")}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        drawerTab === "fulfillment"
                          ? "bg-crm-primary text-white"
                          : "text-crm-text-dim hover:text-crm-text-bright hover:bg-crm-bg-hover"
                      }`}
                    >
                      <FiSliders className="inline mr-1.5" /> Fulfillment &amp; Dispatch Settings
                    </button>
                  </div>

                  {/* Drawer Body */}
                  <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
                    {/* Steadfast Auto-Pilot Delivery Status Banner */}
                    {currentOrder.steadfastAutoSync?.hasSteadfast && (
                      <div
                        className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
                          currentOrder.steadfastAutoSync.manualOverride
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold flex items-center gap-1.5">
                            <FiTruck size={13} />
                            {currentOrder.steadfastAutoSync.manualOverride
                              ? "Manual Admin Override Active (Steadfast auto-sync paused)"
                              : "Steadfast Auto-Pilot Active — delivery status updates automatically"}
                          </p>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Tracking: <span className="font-mono font-bold">{currentOrder.steadfastAutoSync.trackingCode}</span>
                            {currentOrder.steadfastAutoSync.courierStatus
                              ? ` · Steadfast status: ${currentOrder.steadfastAutoSync.courierStatus}`
                              : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {currentOrder.steadfastAutoSync.manualOverride ? (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleSyncSteadfast(true)}
                              className="crm-btn text-[11px] py-1 px-2.5 bg-emerald-600 text-white border-0"
                            >
                              Resume Auto-Sync
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleSyncSteadfast(false)}
                              className="crm-btn text-[11px] py-1 px-2.5"
                            >
                              <FiRefreshCw size={11} /> Sync Now
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 1-Click Live Stage Progression Bar (always visible) */}
                    <div className="rounded-xl border border-crm-border bg-crm-bg/60 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-crm-text-dim">
                          Live Customer Delivery Stage (Auto-syncs 3D Boat Timeline)
                        </p>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleToggleHold}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            currentOrder.onHold
                              ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25"
                              : "bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25"
                          }`}
                        >
                          {currentOrder.onHold ? <><FiPlayCircle size={12} /> Release Hold</> : <><FiPauseCircle size={12} /> Put On Hold</>}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {PIPELINE_STEPS.map((st, idx) => {
                          const currentIdx = PIPELINE_STEPS.findIndex((s) => s.key === currentOrder.status);
                          const isCurrent = currentOrder.status === st.key;
                          const isDone = currentIdx > idx;
                          return (
                            <button
                              key={st.key}
                              type="button"
                              disabled={actionBusy || isCurrent}
                              onClick={() => handleStatusChange(currentOrder.id, st.key)}
                              className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition-all text-center ${
                                isCurrent
                                  ? "bg-crm-primary text-white border-crm-primary shadow-md"
                                  : isDone
                                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25"
                                    : "bg-crm-bg-card text-crm-text-dim border-crm-border hover:border-crm-primary/50 hover:text-crm-text-bright"
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {drawerTab === "overview" ? (
                      <>
                        <OrderSnapshot
                          order={currentOrder}
                          onOpenCustomer={onOpenCustomer}
                          onOpenProduct={onOpenProduct}
                        />

                        {/* Inline Edit Delivery Address & Notes */}
                        <div className="crm-card p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-crm-text-dim">
                              Edit Delivery Address / Customer Notes
                            </h4>
                            <button
                              type="button"
                              onClick={() => setEditingAddress((v) => !v)}
                              className="text-xs font-semibold text-crm-primary hover:underline flex items-center gap-1"
                            >
                              <FiEdit2 size={12} /> {editingAddress ? "Cancel" : "Edit"}
                            </button>
                          </div>
                          {editingAddress && (
                            <div className="space-y-2.5 pt-1">
                              <input
                                className="crm-input text-xs"
                                placeholder="Full Address"
                                value={addressForm.line1}
                                onChange={(e) => setAddressForm((f) => ({ ...f, line1: e.target.value }))}
                              />
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  className="crm-input text-xs"
                                  placeholder="District"
                                  value={addressForm.district}
                                  onChange={(e) => setAddressForm((f) => ({ ...f, district: e.target.value }))}
                                />
                                <input
                                  className="crm-input text-xs"
                                  placeholder="City / Thana"
                                  value={addressForm.city}
                                  onChange={(e) => setAddressForm((f) => ({ ...f, city: e.target.value }))}
                                />
                                <input
                                  className="crm-input text-xs"
                                  placeholder="Postal Code"
                                  value={addressForm.postalCode}
                                  onChange={(e) => setAddressForm((f) => ({ ...f, postalCode: e.target.value }))}
                                />
                              </div>
                              <textarea
                                rows={2}
                                className="crm-input text-xs"
                                placeholder="Customer Delivery Note"
                                value={addressForm.notes}
                                onChange={(e) => setAddressForm((f) => ({ ...f, notes: e.target.value }))}
                              />
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={handleSaveAddress}
                                className="crm-btn crm-btn-primary text-xs"
                              >
                                <FiSave size={13} /> Save &amp; Sync to Customer Order
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-4">
                        {/* Fulfillment Operations Settings */}
                        <div className="crm-card p-4 space-y-3">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-crm-text-bright flex items-center gap-1.5">
                            <FiSliders size={14} className="text-crm-primary" /> Warehouse &amp; Fulfillment Settings
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] font-semibold text-crm-text-dim block mb-1">Fulfillment Stage</label>
                              <select
                                className="crm-input text-xs"
                                value={fulfillmentForm.fulfillmentStatus}
                                onChange={(e) => setFulfillmentForm((f) => ({ ...f, fulfillmentStatus: e.target.value }))}
                              >
                                {FULFILLMENT_STAGES.map((st) => (
                                  <option key={st.value} value={st.value}>{st.label}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="text-[11px] font-semibold text-crm-text-dim block mb-1">Target Ship-By Date</label>
                              <input
                                type="date"
                                className="crm-input text-xs"
                                value={fulfillmentForm.shipByDate}
                                onChange={(e) => setFulfillmentForm((f) => ({ ...f, shipByDate: e.target.value }))}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-4 pt-1">
                            <label className="inline-flex items-center gap-2 text-xs text-crm-text-bright cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fulfillmentForm.onHold}
                                onChange={(e) => setFulfillmentForm((f) => ({ ...f, onHold: e.target.checked }))}
                              />
                              Place Order On Hold
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs text-crm-text-bright cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fulfillmentForm.isBackorder}
                                onChange={(e) => setFulfillmentForm((f) => ({ ...f, isBackorder: e.target.checked }))}
                              />
                              Mark as Backorder
                            </label>
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-crm-text-dim block mb-1">
                              Internal Staff Notes (Never shown to customer)
                            </label>
                            <textarea
                              rows={3}
                              className="crm-input text-xs"
                              placeholder="Packing instructions, call verification outcome, fragile warning..."
                              value={fulfillmentForm.internalNotes}
                              onChange={(e) => setFulfillmentForm((f) => ({ ...f, internalNotes: e.target.value }))}
                            />
                          </div>

                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={handleSaveFulfillment}
                            className="crm-btn crm-btn-primary text-xs w-full sm:w-auto"
                          >
                            <FiSave size={13} /> Save Fulfillment Settings
                          </button>
                        </div>

                        {/* Courier & Tracking Quick Dispatch */}
                        <div className="crm-card p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-crm-text-bright flex items-center gap-1.5">
                              <FiTruck size={14} className="text-crm-primary" /> Courier Dispatch &amp; Tracking
                            </h4>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => setShowCourierModal(true)}
                              className="crm-btn crm-btn-primary text-xs py-1.5 px-3"
                            >
                              <FiTruck size={13} /> 1-Click Live Steadfast Booking
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] font-semibold text-crm-text-dim block mb-1">Courier / Carrier</label>
                              <select
                                className="crm-input text-xs"
                                value={trackingForm.carrier}
                                onChange={(e) => setTrackingForm((f) => ({ ...f, carrier: e.target.value }))}
                              >
                                <option value="Steadfast">Steadfast Courier</option>
                                <option value="Pathao">Pathao Courier</option>
                                <option value="RedX">RedX</option>
                                <option value="Paperfly">Paperfly</option>
                                <option value="Sundarban">Sundarban Courier</option>
                                <option value="Blooming Buy Rider">Blooming Buy Own Rider</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[11px] font-semibold text-crm-text-dim block mb-1">Tracking / Consignment Code</label>
                              <input
                                className="crm-input text-xs font-mono"
                                placeholder="e.g. SF-123456789"
                                value={trackingForm.trackingNumber}
                                onChange={(e) => setTrackingForm((f) => ({ ...f, trackingNumber: e.target.value }))}
                              />
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs text-crm-text-dim cursor-pointer">
                            <input
                              type="checkbox"
                              checked={trackingForm.markShipped}
                              onChange={(e) => setTrackingForm((f) => ({ ...f, markShipped: e.target.checked }))}
                            />
                            Automatically advance order status to <strong className="text-crm-text-bright">Shipped</strong>
                          </label>

                          <div>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={handleSaveTracking}
                              className="crm-btn text-xs"
                            >
                              <FiCheckSquare size={13} /> Save Tracking &amp; Sync Customer
                            </button>
                          </div>
                        </div>

                        {/* Payment Collection Control */}
                        <div className="crm-card p-4 space-y-2.5">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-crm-text-bright flex items-center gap-1.5">
                            <FiDollarSign size={14} className="text-emerald-400" /> Payment Collection Status
                          </h4>
                          <div className="flex flex-wrap gap-2">
                            {PAYMENT_STATUSES.map((p) => (
                              <button
                                key={p.value}
                                type="button"
                                disabled={actionBusy || normalizePaymentStatus(currentOrder.paymentStatus) === p.value}
                                onClick={() => handlePaymentStatusChange(p.value)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                                  normalizePaymentStatus(currentOrder.paymentStatus) === p.value
                                    ? "bg-emerald-500 text-white border-emerald-500"
                                    : "bg-crm-bg text-crm-text-dim border-crm-border hover:text-crm-text-bright"
                                }`}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Drawer Footer */}
                  <div className="p-4 border-t border-crm-border flex flex-wrap items-center gap-2 bg-crm-bg-alt/60">
                    <button
                      type="button"
                      className="crm-btn crm-btn-primary text-xs"
                      disabled={actionBusy}
                      onClick={() => setShowCourierModal(true)}
                    >
                      <FiTruck /> Book Courier
                    </button>
                    <select
                      className="crm-input flex-1 min-w-[160px] text-xs"
                      aria-label="Order status in detail panel"
                      data-testid="order-detail-status-select"
                      value={currentOrder.status || "pending"}
                      onChange={(e) => handleStatusChange(currentOrder.id, e.target.value)}
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>{STATUS_CONFIG[s]?.label}</option>
                      ))}
                    </select>
                    <button type="button" onClick={() => setDetailOrder(null)} className="crm-btn text-xs">
                      Close
                    </button>
                  </div>
                </>
              ) : null}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {showCourierModal && currentOrder && (
        <CourierBookingModal
          order={currentOrder}
          onClose={() => setShowCourierModal(false)}
          onBooked={() => {
            openDetail(currentOrder.id);
            fetchOrders();
          }}
        />
      )}
    </div>
  );
}
