import React, { useEffect, useMemo, useState } from "react";
import { adminApi, api, resolveAdminApiBase } from "../lib/api";
import { getToken } from "../lib/auth";
import { canSeeProfit } from "../auth/permissionMatrix";
import { useToast } from "../components/ToastProvider";

const STATUS_BADGES = {
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  confirmed: "bg-indigo-100 text-indigo-800 border-indigo-300",
  processing: "bg-indigo-100 text-indigo-800 border-indigo-300",
  ready_to_ship: "bg-indigo-100 text-indigo-800 border-indigo-300",
  hold: "bg-orange-100 text-orange-800 border-orange-300",
  shipped: "bg-blue-100 text-blue-800 border-blue-300",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-300",
  cancelled: "bg-rose-100 text-rose-800 border-rose-300",
  returned: "bg-slate-200 text-slate-800 border-slate-300",
};

const STORE_URL = (import.meta.env.VITE_STOREFRONT_URL || "https://bloomingbuy.shop").replace(/\/$/, "");

function bdt(v) {
  return `৳${Math.round(Number(v || 0)).toLocaleString("en-BD")}`;
}

export default function GrowthOpsSuitePage({ initialTab = "orderOps", role = "ADMIN" }) {
  const toast = useToast();
  const showProfit = canSeeProfit(role);
  const isSuper = String(role || "").toUpperCase() === "SUPER_ADMIN";
  const isAdmin = isSuper || String(role || "").toUpperCase() === "ADMIN";

  const tabs = useMemo(() => {
    const all = [
      { id: "orderOps", label: "Order Pipeline & Ops" },
      { id: "incompleteOrders", label: "Incomplete Orders" },
      ...(showProfit ? [{ id: "netPnl", label: "Net P&L & Expenses" }] : []),
      { id: "stockForecast", label: "Predictive Stock" },
      { id: "customers360", label: "Customer 360" },
      { id: "landingPages", label: "Landing Pages (/lp)" },
      { id: "adsPages", label: "Ads Pages (/ads)" },
      { id: "synonyms", label: "Banglish Search" },
      ...(isAdmin ? [{ id: "growthOps", label: "Telegram, SMS & Fraud" }] : []),
      ...(isAdmin ? [{ id: "redirects", label: "Redirects & Backups" }] : []),
      { id: "helpGuide", label: "Help Guide" },
    ];
    return all;
  }, [showProfit, isAdmin]);

  const [tab, setTab] = useState(initialTab);
  useEffect(() => {
    if (tabs.some((t) => t.id === initialTab)) setTab(initialTab);
    else setTab(tabs[0]?.id || "orderOps");
  }, [initialTab, tabs]);

  // ─── Order Ops State ──────────────────────────────────────────────────────
  const [orderStatus, setOrderStatus] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orders, setOrders] = useState([]);
  const [trashedOrders, setTrashedOrders] = useState([]);
  const [showTrash, setShowTrash] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [fraudMap, setFraudMap] = useState({});
  const [profitData, setProfitData] = useState(null);
  const [bookWeight, setBookWeight] = useState("0.5");
  const [internalNoteDraft, setInternalNoteDraft] = useState("");
  const [manualModal, setManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({ customerName: "", phone: "", email: "", address: "", district: "Dhaka", thana: "", shippingFee: 70, productId: "", quantity: 1, notes: "" });
  const [productList, setProductList] = useState([]);
  const [broadcastPreview, setBroadcastPreview] = useState(null);

  // ─── Incomplete Orders State ──────────────────────────────────────────────
  const [incomplete, setIncomplete] = useState([]);

  // ─── Net P&L & Expenses State ─────────────────────────────────────────────
  const [pnlPreset, setPnlPreset] = useState("month");
  const [pnl, setPnl] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [expForm, setExpForm] = useState({ date: new Date().toISOString().slice(0, 10), category: "ads_meta", title: "", amount: "", note: "" });

  // ─── Predictive Stock & Customers 360 ─────────────────────────────────────
  const [stockData, setStockData] = useState({ summary: {}, items: [] });
  const [stockBucket, setStockBucket] = useState("all");
  const [customers360, setCustomers360] = useState([]);
  const [custFilter, setCustFilter] = useState("all");

  // ─── Landing Pages & Ads Pages ────────────────────────────────────────────
  const [landingPages, setLandingPages] = useState([]);
  const [flashSalesList, setFlashSalesList] = useState([]);
  const [lpForm, setLpForm] = useState({
    slug: "",
    productId: "",
    flashSaleId: "",
    titleEn: "",
    titleBn: "",
    subtitleEn: "",
    subtitleBn: "",
    metaPixelId: "",
    palette: "royal_berry",
    status: "published",
    benefitsText: "100% Authentic & Quality Checked\nFast Cash on Delivery across Bangladesh\nEasy Return & Support",
  });
  const [adsPages, setAdsPages] = useState([]);
  const [adsForm, setAdsForm] = useState({
    slug: "",
    titleEn: "",
    titleBn: "",
    subtitleEn: "",
    subtitleBn: "",
    bannerUrl: "",
    metaPixelId: "",
    flashSaleId: "",
    productIdsCsv: "",
  });

  // ─── Banglish Synonyms ────────────────────────────────────────────────────
  const [synonyms, setSynonyms] = useState([]);
  const [synSearch, setSynSearch] = useState("");
  const [synForm, setSynForm] = useState({ term: "", synonyms: "" });

  // ─── Telegram, SMS, Pixels, Fraud, Redirects, Backups ─────────────────────
  const [cfg, setCfg] = useState(null);
  const [blockedPhones, setBlockedPhones] = useState([]);
  const [blockInput, setBlockInput] = useState({ phone: "", reason: "" });
  const [smsTestPhone, setSmsTestPhone] = useState("");
  const [redirects, setRedirects] = useState([]);
  const [redirForm, setRedirForm] = useState({ fromPath: "", toPath: "", statusCode: 301 });
  const [backups, setBackups] = useState({ schedule: "", files: [] });
  const [helpSearch, setHelpSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const loadProductsQuick = async () => {
    try {
      const r = await adminApi.products({ limit: 100 });
      setProductList(r?.products || r?.items || []);
    } catch { /* ignore */ }
  };

  const loadOrders = async () => {
    try {
      const [ordRes, trRes] = await Promise.all([
        adminApi.orders({ status: orderStatus === "all" ? undefined : orderStatus, search: orderSearch || undefined, limit: 50 }),
        adminApi.growthOpsTrashedOrders().catch(() => ({ items: [] })),
      ]);
      setOrders(ordRes?.orders || []);
      setTrashedOrders(trRes?.items || []);
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to load orders");
    }
  };

  const loadIncomplete = async () => {
    try {
      const r = await adminApi.growthOpsIncompleteOrders();
      setIncomplete(r?.items || []);
    } catch { /* ignore */ }
  };

  const loadPnl = async (preset = pnlPreset) => {
    if (!showProfit) return;
    try {
      const [pRes, eRes] = await Promise.all([
        adminApi.growthOpsPnl({ preset }),
        adminApi.growthOpsExpenses(),
      ]);
      setPnl(pRes);
      setExpenses(eRes?.items || []);
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to load P&L");
    }
  };

  const loadStock = async () => {
    try {
      const r = await adminApi.growthOpsStockForecast();
      setStockData(r || { summary: {}, items: [] });
    } catch { /* ignore */ }
  };

  const loadCustomers360 = async (filter = custFilter) => {
    try {
      const r = await adminApi.growthOpsCustomers360({ filter });
      setCustomers360(r?.items || []);
    } catch { /* ignore */ }
  };

  const loadLandingAndAds = async () => {
    try {
      const [lpRes, apRes, fsRes] = await Promise.all([
        adminApi.growthOpsLandingPages(),
        adminApi.growthOpsAdsPages(),
        api.get("/api/flash-sales").then((r) => r.data).catch(() => ({ sales: [] })),
      ]);
      setLandingPages(lpRes?.items || []);
      setAdsPages(apRes?.items || []);
      setFlashSalesList(fsRes?.sales || fsRes?.flashSales || []);
    } catch { /* ignore */ }
  };

  const loadSynonyms = async (q = synSearch) => {
    try {
      const r = await adminApi.growthOpsSynonyms({ search: q || undefined });
      setSynonyms(r?.items || []);
    } catch { /* ignore */ }
  };

  const loadOpsConfig = async () => {
    if (!isAdmin) return;
    try {
      const [cRes, bRes] = await Promise.all([
        adminApi.growthOpsGetConfig(),
        adminApi.growthOpsBlockedPhones(),
      ]);
      setCfg(cRes?.config || null);
      setBlockedPhones(bRes?.items || []);
    } catch { /* ignore */ }
  };

  const loadRedirectsAndBackups = async () => {
    if (!isAdmin) return;
    try {
      const rRes = await adminApi.growthOpsRedirects();
      setRedirects(rRes?.items || []);
      if (isSuper) {
        const bkRes = await adminApi.growthOpsBackups().catch(() => ({ files: [] }));
        setBackups(bkRes || { files: [] });
      }
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (tab === "orderOps") { loadOrders(); loadProductsQuick(); }
    if (tab === "incompleteOrders") loadIncomplete();
    if (tab === "netPnl") loadPnl();
    if (tab === "stockForecast") loadStock();
    if (tab === "customers360") loadCustomers360();
    if (tab === "landingPages" || tab === "adsPages") { loadLandingAndAds(); loadProductsQuick(); }
    if (tab === "synonyms") loadSynonyms();
    if (tab === "growthOps") loadOpsConfig();
    if (tab === "redirects") loadRedirectsAndBackups();
  }, [tab]);

  const inspectOrder = async (ord) => {
    setSelectedOrder(ord);
    setInternalNoteDraft(ord.internalNotes || "");
    setProfitData(null);
    if (ord.user?.phone) {
      adminApi.growthOpsFraudCheck(ord.user.phone).then((r) => {
        if (r?.report) setFraudMap((m) => ({ ...m, [ord.user.phone]: r.report }));
      }).catch(() => {});
    }
    if (showProfit) {
      adminApi.growthOpsOrderProfit(ord.id).then(setProfitData).catch(() => {});
    }
  };

  const openThermalLabel = (orderId) => {
    const base = resolveAdminApiBase();
    const tok = getToken();
    fetch(`${base}/api/admin/growth-ops/orders/${orderId}/thermal-label`, {
      headers: { Authorization: `Bearer ${tok}` },
    })
      .then((r) => r.text())
      .then((html) => {
        const w = window.open("", "_blank", "width=460,height=680");
        if (w) { w.document.write(html); w.document.close(); }
      })
      .catch(() => toast.error("Failed to open thermal label"));
  };

  const GUIDE_SECTIONS = [
    { q: "telegram alerts", title: "1. Setup 100% Free Telegram Alerts (You + 2 Team Members)", body: "Open Telegram → message @BotFather → /newbot → copy Bot Token. Create a private Telegram group with you + your 2 team members, add your bot to the group, paste the Bot Token & Chat ID in Settings → Telegram, SMS & Fraud, and click Send Test Alert." },
    { q: "fraud check fake order block", title: "2. Multi-Courier Fraud Check & Fake Order Protection", body: "Click any order to view the live Steadfast + Blooming Buy delivery success/cancel rate (Safe / Caution / Risky). Click Block Phone to reject future spam orders from that number, or adjust Hourly Phone/IP order caps." },
    { q: "steadfast courier thermal label", title: "3. 1-Click Steadfast Booking & 4×6 Thermal Labels", body: "Open an order → enter parcel weight (kg) → click Book Steadfast. Tracking code saves automatically and status moves to Shipped. Click Print Thermal Label for instant 4×6 barcode + COD sticker." },
    { q: "incomplete order capture convert", title: "4. Recovering Incomplete Orders", body: "Whenever a visitor types an 11-digit BD phone number at checkout or on a Landing Page, it appears in Incomplete Orders. Click Call, Mark Contacted, or 1-Click Convert to Order. Entries auto-clear if they finish on their own." },
    { q: "profit pnl cost price margin expenses", title: "5. Product Cost Price, Per-Order Profit & Net P&L", body: "Enter Cost Price when adding/editing products to see live Margin %. Log daily Meta/Google Ads, Rent & Salary in Net P&L & Expenses to see exact True Net Profit (hidden from Moderators)." },
    { q: "banglish search synonyms", title: "6. Banglish Smart Search & 215+ Synonyms", body: "Customers typing 'ghori', 'nokh', 'lipstik', or misspelled English instantly see matching products with photo & price. Add new mappings anytime under Banglish Search." },
    { q: "landing page ads page pixel", title: "7. Launching Single-Product Landing Pages & Ads Pages", body: "Build /lp/your-offer pages with toggleable modules, per-page Meta Pixel ID, and embedded COD checkout. Use /ads/your-collection for multi-product Facebook/Google ad campaigns." },
    { q: "backup moderator rbac", title: "8. Moderator Permissions & Daily 3:30 AM Backups", body: "Assign role 'Moderator' in Team to allow order/product ops while strictly blocking P&L, Expenses, Cost Price, Settings & Backups. Super Admins can download any of the last 30 daily 3:30 AM BST PostgreSQL backups under Redirects & Backups." },
  ].filter((g) => !helpSearch.trim() || `${g.title} ${g.body} ${g.q}`.toLowerCase().includes(helpSearch.toLowerCase()));

  return (
    <div className="space-y-5">
      {/* Header & Pill Navigation */}
      <div className="crm-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-crm-text-bright">Blooming Buy Growth & Operations Suite</h1>
            <p className="text-xs text-crm-text-dim mt-0.5">
              High-conversion order pipeline, Steadfast fraud & booking, free Telegram alerts, true Net P&L, Banglish search & landing pages
            </p>
          </div>
          {!showProfit && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              Moderator Mode · Profit & Finance Hidden
            </span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-[#4B004B] text-[#FAF8F4] shadow-sm"
                  : "bg-crm-bg-hover text-crm-text-dim hover:text-crm-text-bright"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ─── TAB 1: ORDER PIPELINE & OPS ─── */}
      {tab === "orderOps" && (
        <div className="space-y-4">
          <div className="crm-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {["all", "pending", "ready_to_ship", "hold", "shipped", "delivered", "cancelled", "returned"].map((st) => (
                <button
                  key={st}
                  onClick={() => { setShowTrash(false); setOrderStatus(st); setTimeout(loadOrders, 20); }}
                  className={`rounded-full px-3 py-1 text-xs font-bold capitalize border ${
                    !showTrash && orderStatus === st
                      ? "bg-[#4B004B] text-white border-[#4B004B]"
                      : STATUS_BADGES[st] || "bg-crm-bg-hover text-crm-text-dim border-crm-border"
                  }`}
                >
                  {st.replace(/_/g, " ")}
                </button>
              ))}
              <button
                onClick={() => setShowTrash((v) => !v)}
                className={`rounded-full px-3 py-1 text-xs font-bold border ${
                  showTrash ? "bg-rose-700 text-white border-rose-700" : "bg-rose-50 text-rose-700 border-rose-200"
                }`}
              >
                Trash 30d ({trashedOrders.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadOrders()}
                placeholder="Search ID, phone, name…"
                className="crm-input text-xs w-48"
              />
              <button onClick={loadOrders} className="crm-btn-secondary text-xs">Search</button>
              <button onClick={() => setManualModal(true)} className="rounded-xl bg-[#4B004B] px-3.5 py-2 text-xs font-bold text-white">
                + New Order
              </button>
              {isAdmin && (
                <button
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const prev = await adminApi.growthOpsCatalogBroadcast({ mode: "preview" });
                      setBroadcastPreview(prev);
                    } catch (e) {
                      toast.error(e?.response?.data?.error || "Preview failed");
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-xl border border-[#C9A86A] bg-[#FAF8F4] px-3.5 py-2 text-xs font-bold text-[#4B004B]"
                >
                  Push Catalog Email
                </button>
              )}
            </div>
          </div>

          {broadcastPreview && (
            <div className="crm-card p-5 border-2 border-[#C9A86A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-crm-text-bright">Catalog Email Broadcast Preview</h3>
                  <p className="text-xs text-crm-text-dim">
                    {broadcastPreview.productCount} products · Ready to send to <b>{broadcastPreview.recipientCount}</b> subscribers via Brevo SMTP
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setBroadcastPreview(null)} className="crm-btn-secondary text-xs">Close</button>
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const r = await adminApi.growthOpsCatalogBroadcast({ mode: "send", subject: broadcastPreview.subject });
                        toast.success(`Catalog broadcast sent to ${r.sent} subscribers!`);
                        setBroadcastPreview(null);
                      } catch (e) {
                        toast.error(e?.response?.data?.error || "Broadcast failed");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-bold text-white"
                  >
                    Confirm & Broadcast Now
                  </button>
                </div>
              </div>
            </div>
          )}

          {showTrash ? (
            <div className="crm-card p-4 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">30-Day Recoverable Order Trash</h3>
              {trashedOrders.length === 0 ? (
                <p className="text-xs text-crm-text-dim py-6 text-center">Trash is empty.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-crm-border text-left text-crm-text-dim">
                      <th className="py-2">Order</th><th>Customer</th><th>Total</th><th>Days Left</th><th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trashedOrders.map((o) => (
                      <tr key={o.id} className="border-b border-crm-border/50">
                        <td className="py-2 font-bold">#{o.orderNumber}</td>
                        <td>{o.customerName} · {o.customerPhone}</td>
                        <td className="font-bold">{bdt(o.total)}</td>
                        <td>{o.daysLeft}d</td>
                        <td>
                          <button
                            onClick={async () => {
                              await adminApi.growthOpsRestoreOrder(o.id);
                              toast.success("Order restored!");
                              loadOrders();
                            }}
                            className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"
                          >
                            Restore
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="crm-card p-4 lg:col-span-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-crm-border text-left text-crm-text-dim">
                      <th className="py-2">Order</th><th>Customer</th><th>Status</th><th>Total</th><th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => inspectOrder(o)}
                        className={`border-b border-crm-border/50 cursor-pointer hover:bg-crm-bg-hover ${
                          selectedOrder?.id === o.id ? "bg-[#4B004B]/10" : ""
                        }`}
                      >
                        <td className="py-2.5 font-bold">#{o.orderNumber}</td>
                        <td>
                          <div className="font-semibold">{o.user?.name || "Customer"}</div>
                          <div className="text-[11px] text-crm-text-dim">{o.user?.phone || o.user?.email}</div>
                        </td>
                        <td>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGES[o.onHold ? "hold" : o.status] || ""}`}>
                            {o.onHold ? "HOLD" : o.status}
                          </span>
                        </td>
                        <td className="font-bold">{bdt(o.total)}</td>
                        <td className="text-[11px] text-crm-text-dim">{o.source || "storefront"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Order Operations Inspector */}
              <div className="crm-card p-4 lg:col-span-2 space-y-4">
                {!selectedOrder ? (
                  <p className="text-xs text-crm-text-dim py-12 text-center">Click an order to view Fraud Check, Profit Breakdown, 1-Click Steadfast Booking & Thermal Label.</p>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-crm-text-bright">#{selectedOrder.orderNumber}</h3>
                        <p className="text-xs text-crm-text-dim">
                          {selectedOrder.user?.name} · {selectedOrder.user?.phone}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        {selectedOrder.user?.phone && (
                          <a href={`tel:${selectedOrder.user.phone}`} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white">
                            Call
                          </a>
                        )}
                        <button onClick={() => openThermalLabel(selectedOrder.id)} className="rounded-lg bg-[#4B004B] px-2.5 py-1 text-[11px] font-bold text-white">
                          4×6 Label
                        </button>
                      </div>
                    </div>

                    {/* Multi-Courier Fraud Check Card */}
                    {selectedOrder.user?.phone && (
                      <div className="rounded-xl border border-crm-border p-3 bg-crm-bg-alt">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">Multi-Courier Fraud Check</span>
                          <div className="flex gap-1.5">
                            <button
                              onClick={async () => {
                                const r = await adminApi.growthOpsFraudCheck(selectedOrder.user.phone, true);
                                setFraudMap((m) => ({ ...m, [selectedOrder.user.phone]: r.report }));
                              }}
                              className="text-[11px] text-crm-primary underline"
                            >
                              Refresh
                            </button>
                            <button
                              onClick={async () => {
                                await adminApi.growthOpsBlockPhone({ phone: selectedOrder.user.phone, reason: `Blocked from #${selectedOrder.orderNumber}` });
                                toast.success("Phone blocked for fake order protection");
                              }}
                              className="text-[11px] text-rose-600 font-bold"
                            >
                              Block Phone
                            </button>
                          </div>
                        </div>
                        {fraudMap[selectedOrder.user.phone] ? (
                          <div className="mt-2 flex items-center justify-between text-xs">
                            <span className={`rounded-full px-2.5 py-0.5 font-bold ${
                              fraudMap[selectedOrder.user.phone].combined.verdict === "safe"
                                ? "bg-emerald-100 text-emerald-800"
                                : fraudMap[selectedOrder.user.phone].combined.verdict === "risky"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                            }`}>
                              {fraudMap[selectedOrder.user.phone].combined.label}
                            </span>
                            <span className="text-[11px] text-crm-text-dim">
                              Delivered: {fraudMap[selectedOrder.user.phone].combined.delivered} · Cancel: {fraudMap[selectedOrder.user.phone].combined.cancelled}
                            </span>
                          </div>
                        ) : (
                          <p className="text-[11px] text-crm-text-dim mt-1">Checking Steadfast & internal history…</p>
                        )}
                      </div>
                    )}

                    {/* Per-Order Profit Breakdown (HIDDEN FROM MODERATOR) */}
                    {showProfit && profitData && (
                      <div className="rounded-xl border border-[#C9A86A]/60 bg-[#FAF8F4] dark:bg-crm-bg-alt p-3 space-y-1 text-xs">
                        <div className="flex justify-between font-bold text-[#4B004B] dark:text-crm-text-bright">
                          <span>Per-Order Net Profit</span>
                          <span>{bdt(profitData.netProfit)} ({profitData.marginPct}%)</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 text-[11px] text-crm-text-dim pt-1">
                          <span>Revenue: {bdt(profitData.revenue)}</span>
                          <span>COGS: -{bdt(profitData.cogs)}</span>
                          <span>Courier: -{bdt(profitData.courierCost)}</span>
                          <span>Packaging: -{bdt(profitData.packagingCost)}</span>
                          <span>COD Fee: -{bdt(profitData.codCharge)}</span>
                          <span>Past Orders: {profitData.pastOrdersCount} ({profitData.pastDeliveredCount} deliv.)</span>
                        </div>
                      </div>
                    )}

                    {/* 1-Click Steadfast Booking */}
                    <div className="rounded-xl border border-crm-border p-3 space-y-2">
                      <div className="text-xs font-bold">1-Click Courier Booking (Steadfast Live)</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={bookWeight}
                          onChange={(e) => setBookWeight(e.target.value)}
                          className="crm-input text-xs w-24"
                          placeholder="kg"
                        />
                        <button
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const r = await adminApi.growthOpsBookSteadfast(selectedOrder.id, { weightKg: Number(bookWeight) || 0.5 });
                              toast.success(`Booked Steadfast! Tracking: ${r.trackingCode}`);
                              loadOrders();
                            } catch (e) {
                              toast.error(e?.response?.data?.error || "Steadfast booking failed");
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white"
                        >
                          Book to Steadfast Now
                        </button>
                      </div>
                      <p className="text-[10px] text-crm-text-dim">Future slots ready: Pathao · RedX · Paperfly</p>
                    </div>

                    {/* Staff-Only Internal Notes + Hold / Trash */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold">Internal Staff Notes (hidden from customer)</label>
                      <textarea
                        rows={2}
                        value={internalNoteDraft}
                        onChange={(e) => setInternalNoteDraft(e.target.value)}
                        className="crm-input text-xs w-full"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={async () => {
                            await adminApi.growthOpsEditOrder(selectedOrder.id, { internalNotes: internalNoteDraft });
                            toast.success("Internal note saved");
                            loadOrders();
                          }}
                          className="crm-btn-secondary text-xs"
                        >
                          Save Note
                        </button>
                        <button
                          onClick={async () => {
                            await adminApi.growthOpsEditOrder(selectedOrder.id, { onHold: !selectedOrder.onHold });
                            toast.success(selectedOrder.onHold ? "Removed from Hold" : "Order placed on Hold");
                            loadOrders();
                          }}
                          className="rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-bold text-orange-800"
                        >
                          {selectedOrder.onHold ? "Release Hold" : "Put on Hold"}
                        </button>
                        <button
                          onClick={async () => {
                            await adminApi.growthOpsTrashOrder(selectedOrder.id);
                            toast.success("Moved to 30-day Trash");
                            setSelectedOrder(null);
                            loadOrders();
                          }}
                          className="rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700"
                        >
                          Move to Trash
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Manual Phone Order Modal */}
          {manualModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="crm-card max-w-lg w-full p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold">Create Manual Phone Order</h3>
                  <button onClick={() => setManualModal(false)} className="text-xs">✕</button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className="crm-input text-xs" placeholder="Customer Name *" value={manualForm.customerName} onChange={(e) => setManualForm({ ...manualForm, customerName: e.target.value })} />
                  <input className="crm-input text-xs" placeholder="Phone 01XXXXXXXXX *" value={manualForm.phone} onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })} />
                  <input className="crm-input text-xs col-span-2" placeholder="Email (optional — auto-added to Catalog Newsletter)" value={manualForm.email} onChange={(e) => setManualForm({ ...manualForm, email: e.target.value })} />
                  <input className="crm-input text-xs col-span-2" placeholder="Full Delivery Address *" value={manualForm.address} onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })} />
                  <input className="crm-input text-xs" placeholder="District (e.g. Dhaka)" value={manualForm.district} onChange={(e) => setManualForm({ ...manualForm, district: e.target.value })} />
                  <input className="crm-input text-xs" type="number" placeholder="Delivery Fee ৳" value={manualForm.shippingFee} onChange={(e) => setManualForm({ ...manualForm, shippingFee: Number(e.target.value) })} />
                  <select className="crm-input text-xs col-span-2" value={manualForm.productId} onChange={(e) => setManualForm({ ...manualForm, productId: e.target.value })}>
                    <option value="">Select Product *</option>
                    {productList.map((p) => <option key={p.id} value={p.id}>{p.titleEn}</option>)}
                  </select>
                  <input className="crm-input text-xs" type="number" min="1" placeholder="Qty" value={manualForm.quantity} onChange={(e) => setManualForm({ ...manualForm, quantity: Number(e.target.value) })} />
                  <input className="crm-input text-xs" placeholder="Note" value={manualForm.notes} onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })} />
                </div>
                <button
                  onClick={async () => {
                    try {
                      const r = await adminApi.growthOpsCreateManualOrder({
                        ...manualForm,
                        items: [{ productId: manualForm.productId, quantity: manualForm.quantity }],
                      });
                      toast.success(`Manual Order #${r.order.orderNumber} created!`);
                      setManualModal(false);
                      loadOrders();
                    } catch (e) {
                      toast.error(e?.response?.data?.error || "Failed to create order");
                    }
                  }}
                  className="w-full rounded-xl bg-[#4B004B] py-2.5 text-xs font-bold text-white"
                >
                  Create Order & Send Telegram Alert
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: INCOMPLETE ORDERS ─── */}
      {tab === "incompleteOrders" && (
        <div className="crm-card p-5 space-y-3 overflow-x-auto">
          <div className="flex justify-between items-center">
            <h2 className="font-bold">Incomplete Order Capture (Auto-Clears on Checkout)</h2>
            <button onClick={loadIncomplete} className="crm-btn-secondary text-xs">Refresh</button>
          </div>
          {incomplete.length === 0 ? (
            <p className="text-xs text-crm-text-dim py-8 text-center">No pending incomplete checkouts right now.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-crm-border text-left text-crm-text-dim">
                  <th className="py-2">Phone & Customer</th><th>Items & Subtotal</th><th>Source</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {incomplete.map((inc) => (
                  <tr key={inc.id} className="border-b border-crm-border/50">
                    <td className="py-2.5">
                      <div className="font-bold">{inc.phone}</div>
                      <div className="text-[11px] text-crm-text-dim">{inc.customerName || "Visitor"} · {inc.district || ""}</div>
                    </td>
                    <td>
                      <div className="font-bold">{bdt(inc.subtotal)}</div>
                      <div className="text-[11px] text-crm-text-dim">{Array.isArray(inc.items) ? inc.items.map((i) => `${i.title || i.productId} ×${i.quantity || 1}`).join(", ") : ""}</div>
                    </td>
                    <td className="text-[11px]">{inc.source}</td>
                    <td><span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 uppercase">{inc.status}</span></td>
                    <td className="space-x-1.5 whitespace-nowrap">
                      <a href={`tel:${inc.phone}`} className="inline-block rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Call</a>
                      <button
                        onClick={async () => {
                          await adminApi.growthOpsUpdateIncomplete(inc.id, { status: "contacted" });
                          toast.success("Marked as Contacted");
                          loadIncomplete();
                        }}
                        className="rounded-lg bg-blue-100 px-2.5 py-1 font-bold text-blue-800"
                      >
                        Contacted
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            const r = await adminApi.growthOpsConvertIncomplete(inc.id);
                            toast.success(`Converted to Order #${r.order.orderNumber}!`);
                            loadIncomplete();
                          } catch (e) {
                            toast.error(e?.response?.data?.error || "Conversion failed");
                          }
                        }}
                        className="rounded-lg bg-[#4B004B] px-2.5 py-1 font-bold text-white"
                      >
                        Create Order
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ─── TAB 3: AUTOMATED NET P&L & EXPENSES (HIDDEN FROM MODERATOR) ─── */}
      {tab === "netPnl" && showProfit && (
        <div className="space-y-4">
          <div className="crm-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-base">Automated True Net P&L</h2>
              <div className="flex gap-1.5">
                {[["today", "Today"], ["7d", "Last 7 Days"], ["month", "This Month"], ["30d", "30 Days"]].map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => { setPnlPreset(k); loadPnl(k); }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${pnlPreset === k ? "bg-[#4B004B] text-white" : "bg-crm-bg-hover"}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {pnl && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-crm-border p-3"><div className="text-[11px] text-crm-text-dim">Revenue ({pnl.orderCount} orders)</div><div className="text-lg font-extrabold">{bdt(pnl.revenue)}</div></div>
                  <div className="rounded-xl border border-crm-border p-3"><div className="text-[11px] text-crm-text-dim">COGS + Courier + Pack + COD</div><div className="text-lg font-extrabold text-amber-700">-{bdt(pnl.cogs + pnl.courierFees + pnl.packagingFees + pnl.codPaymentFees)}</div></div>
                  <div className="rounded-xl border border-crm-border p-3"><div className="text-[11px] text-crm-text-dim">Operating Expenses</div><div className="text-lg font-extrabold text-rose-600">-{bdt(pnl.totalExpenses)}</div></div>
                  <div className="rounded-xl border-2 border-[#4B004B] bg-[#FAF8F4] dark:bg-crm-bg-alt p-3"><div className="text-[11px] font-bold text-[#4B004B]">TRUE NET PROFIT ({pnl.netMarginPct}%)</div><div className="text-xl font-extrabold text-emerald-700">{bdt(pnl.netProfit)}</div></div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-crm-border p-3">
                    <h4 className="text-xs font-bold text-emerald-700 mb-2">Most Profitable Products</h4>
                    {(pnl.mostProfitable || []).map((p) => (
                      <div key={p.productId} className="flex justify-between text-xs py-1 border-b border-crm-border/40">
                        <span className="truncate pr-2">{p.title} ({p.units})</span>
                        <span className="font-bold text-emerald-700">{bdt(p.profit)} ({p.marginPct}%)</span>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-crm-border p-3">
                    <h4 className="text-xs font-bold text-rose-600 mb-2">Lowest-Margin / Near-Loss Products</h4>
                    {(pnl.nearLoss || []).map((p) => (
                      <div key={p.productId} className="flex justify-between text-xs py-1 border-b border-crm-border/40">
                        <span className="truncate pr-2">{p.title} ({p.units})</span>
                        <span className="font-bold text-rose-600">{bdt(p.profit)} ({p.marginPct}%)</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Expenses Ledger */}
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold text-sm">Log Business Expense (Meta Ads, Google Ads, Rent, Salaries)</h3>
            <div className="grid sm:grid-cols-5 gap-2">
              <input type="date" className="crm-input text-xs" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} />
              <select className="crm-input text-xs" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                <option value="ads_meta">Facebook / Meta Ads</option>
                <option value="ads_google">Google Ads</option>
                <option value="rent">Office / Warehouse Rent</option>
                <option value="salary">Staff Salaries</option>
                <option value="packaging">Packaging Supplies</option>
                <option value="misc">Miscellaneous</option>
              </select>
              <input className="crm-input text-xs" placeholder="Title *" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} />
              <input type="number" className="crm-input text-xs" placeholder="Amount ৳ *" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
              <button
                onClick={async () => {
                  try {
                    await adminApi.growthOpsCreateExpense({ ...expForm, amount: Number(expForm.amount) });
                    toast.success("Expense logged");
                    setExpForm({ ...expForm, title: "", amount: "" });
                    loadPnl();
                  } catch (e) {
                    toast.error(e?.response?.data?.error || "Failed");
                  }
                }}
                className="rounded-xl bg-[#4B004B] text-xs font-bold text-white"
              >
                + Add Expense
              </button>
            </div>
            <div className="space-y-1 pt-2">
              {expenses.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between text-xs py-1.5 border-b border-crm-border/40">
                  <div>
                    <span className="font-bold">{ex.title}</span>{" "}
                    <span className="text-[11px] text-crm-text-dim">({ex.category} · {String(ex.date).slice(0, 10)})</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-rose-600">-{bdt(ex.amount)}</span>
                    <button onClick={async () => { await adminApi.growthOpsDeleteExpense(ex.id); loadPnl(); }} className="text-rose-500">✕</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: PREDICTIVE STOCK FORECAST ─── */}
      {tab === "stockForecast" && (
        <div className="crm-card p-5 space-y-4 overflow-x-auto">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h2 className="font-bold">Predictive Stock Management (30-Day Velocity & Reorder)</h2>
            <div className="flex gap-1.5">
              {[["all", `All (${stockData.summary?.totalSkus || 0})`], ["out_of_stock", `Out of Stock (${stockData.summary?.outOfStock || 0})`], ["low_stock", `Low Stock (${stockData.summary?.lowStock || 0})`], ["dead_stock", `Dead Stock (${stockData.summary?.deadStock || 0})`]].map(([k, lbl]) => (
                <button key={k} onClick={() => setStockBucket(k)} className={`rounded-full px-3 py-1 text-xs font-bold ${stockBucket === k ? "bg-[#4B004B] text-white" : "bg-crm-bg-hover"}`}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-crm-border text-left text-crm-text-dim">
                <th className="py-2">Product</th><th>Stock</th><th>Sold (30d)</th><th>Velocity/Day</th><th>Days Left</th><th>Suggested Reorder</th>
              </tr>
            </thead>
            <tbody>
              {(stockData.items || []).filter((i) => stockBucket === "all" || i.bucket === stockBucket).map((i) => (
                <tr key={i.id} className="border-b border-crm-border/50">
                  <td className="py-2 font-semibold">{i.titleEn} <span className="text-[10px] text-crm-text-dim">{i.sku || ""}</span></td>
                  <td className="font-bold">{i.stock}</td>
                  <td>{i.sold30d}</td>
                  <td>{i.dailyVelocity}</td>
                  <td className={i.daysRemaining <= 7 ? "text-rose-600 font-bold" : ""}>{i.daysRemaining >= 999 ? "∞" : `${i.daysRemaining}d`}</td>
                  <td className="font-bold text-[#4B004B]">{i.suggestedReorderQty > 0 ? `+${i.suggestedReorderQty} units` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TAB 5: CUSTOMER 360 DIRECTORY ─── */}
      {tab === "customers360" && (
        <div className="crm-card p-5 space-y-4 overflow-x-auto">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-bold">Customer Directory 360 (Repeat Buyers & Lifetime Value)</h2>
            <div className="flex gap-1.5">
              {[["all", "All"], ["repeat", "Repeat Buyers (2+)"], ["high_return", "High Return Risk"]].map(([k, lbl]) => (
                <button key={k} onClick={() => { setCustFilter(k); loadCustomers360(k); }} className={`rounded-full px-3 py-1 text-xs font-bold ${custFilter === k ? "bg-[#4B004B] text-white" : "bg-crm-bg-hover"}`}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-crm-border text-left text-crm-text-dim">
                <th className="py-2">Customer</th><th>Orders</th><th>Delivered / Returned</th><th>Lifetime Spend</th><th>Last Order</th>
              </tr>
            </thead>
            <tbody>
              {customers360.map((c) => (
                <tr key={c.id} className="border-b border-crm-border/50">
                  <td className="py-2">
                    <div className="font-bold">{c.name} {c.isRepeatBuyer && <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-800">Repeat</span>}</div>
                    <div className="text-[11px] text-crm-text-dim">{c.phone || c.email}</div>
                  </td>
                  <td className="font-bold">{c.totalOrders}</td>
                  <td><span className="text-emerald-700 font-bold">{c.deliveredCount}</span> / <span className="text-rose-600 font-bold">{c.returnedCount}</span></td>
                  <td className="font-bold">{bdt(c.lifetimeSpend)}</td>
                  <td className="text-[11px] text-crm-text-dim">{c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TAB 6: LANDING PAGES (/lp/[slug]) ─── */}
      {tab === "landingPages" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="crm-card p-5 space-y-3">
            <h2 className="font-bold">Create No-Code Single-Product Landing Page</h2>
            <select
              className="crm-input text-xs w-full"
              value={lpForm.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const prod = productList.find((p) => p.id === pid);
                const autoSlug = prod?.titleEn
                  ? prod.titleEn.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
                  : "";
                setLpForm((prev) => ({
                  ...prev,
                  productId: pid,
                  slug: prev.slug || autoSlug,
                  titleEn: prod?.titleEn || prev.titleEn,
                  titleBn: prod?.titleBn || prev.titleBn,
                }));
              }}
            >
              <option value="">Select Product *</option>
              {productList.map((p) => <option key={p.id} value={p.id}>{p.titleEn}</option>)}
            </select>
            <select className="crm-input text-xs w-full" value={lpForm.flashSaleId} onChange={(e) => setLpForm({ ...lpForm, flashSaleId: e.target.value })}>
              <option value="">⚡ Link Flash Sale Campaign (Optional — auto-syncs Flash Price &amp; Countdown)</option>
              {flashSalesList.map((fs) => (
                <option key={fs.id} value={fs.id}>
                  ⚡ {fs.name} ({fs.campaign_status || (fs.is_active ? "active" : "draft")})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input className="crm-input text-xs w-full" placeholder="URL Slug (e.g. winter-glow-offer) *" value={lpForm.slug} onChange={(e) => setLpForm({ ...lpForm, slug: e.target.value })} />
              <select className="crm-input text-xs w-full" value={lpForm.palette} onChange={(e) => setLpForm({ ...lpForm, palette: e.target.value })}>
                <option value="royal_berry">🎨 Royal Berry Glow (Plum · Rose · Gold)</option>
                <option value="champagne_rose">🎨 Champagne Blossom (Rose · Peach · Gold)</option>
                <option value="sunset_coral">🎨 Sunset Festive (Coral · Amber · Berry)</option>
                <option value="emerald_luxe">🎨 Emerald Botanical (Mint · Gold · Plum)</option>
              </select>
            </div>
            <input className="crm-input text-xs w-full" placeholder="Headline (English) *" value={lpForm.titleEn} onChange={(e) => setLpForm({ ...lpForm, titleEn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Headline (Bangla)" value={lpForm.titleBn} onChange={(e) => setLpForm({ ...lpForm, titleBn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Subtitle (English)" value={lpForm.subtitleEn} onChange={(e) => setLpForm({ ...lpForm, subtitleEn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Subtitle (Bangla)" value={lpForm.subtitleBn} onChange={(e) => setLpForm({ ...lpForm, subtitleBn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Optional Per-Page Meta Pixel ID" value={lpForm.metaPixelId} onChange={(e) => setLpForm({ ...lpForm, metaPixelId: e.target.value })} />
            <textarea rows={3} className="crm-input text-xs w-full" placeholder="Benefits (one per line)" value={lpForm.benefitsText} onChange={(e) => setLpForm({ ...lpForm, benefitsText: e.target.value })} />
            <button
              onClick={async () => {
                try {
                  await adminApi.growthOpsCreateLandingPage({
                    ...lpForm,
                    flashSaleId: lpForm.flashSaleId || null,
                    themeConfig: { palette: lpForm.palette || "royal_berry" },
                    modulesConfig: {
                      showGallery: true,
                      showBenefits: true,
                      showReviews: true,
                      showTrustBadges: true,
                      showCountdown: true,
                      benefits: lpForm.benefitsText.split("\n").map((s) => s.trim()).filter(Boolean),
                    },
                  });
                  toast.success("Landing page published!");
                  setLpForm({ ...lpForm, slug: "", titleEn: "", titleBn: "", subtitleEn: "", subtitleBn: "", flashSaleId: "" });
                  loadLandingAndAds();
                } catch (e) {
                  toast.error(e?.response?.data?.error || "Failed");
                }
              }}
              className="w-full rounded-xl bg-[#4B004B] py-2.5 text-xs font-bold text-white"
            >
              Publish Landing Page
            </button>
          </div>
          <div className="crm-card p-5 space-y-2">
            <h3 className="font-bold">Live Landing Pages ({landingPages.length})</h3>
            {landingPages.map((lp) => {
              const linkedSale = flashSalesList.find((s) => s.id === lp.flashSaleId);
              return (
                <div key={lp.id} className="rounded-xl border border-crm-border p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold flex flex-wrap items-center gap-1.5">
                      <span>{lp.titleEn}</span>
                      {linkedSale && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          ⚡ {linkedSale.name}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a href={`${STORE_URL}/en/lp/${lp.slug}`} target="_blank" rel="noreferrer" className="text-[#4B004B] underline font-semibold">
                        EN: /en/lp/{lp.slug}
                      </a>
                      <a href={`${STORE_URL}/bn/lp/${lp.slug}`} target="_blank" rel="noreferrer" className="text-[#830283] underline font-semibold">
                        BN: /bn/lp/{lp.slug}
                      </a>
                    </div>
                    <div className="text-[11px] text-crm-text-dim">Views: {lp.views} · Orders: {lp.ordersCount}</div>
                  </div>
                  <button onClick={async () => { await adminApi.growthOpsDeleteLandingPage(lp.id); loadLandingAndAds(); }} className="text-rose-600 font-bold">Delete</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── TAB 7: ADS PAGES (/ads/[slug]) ─── */}
      {tab === "adsPages" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="crm-card p-5 space-y-3">
            <h2 className="font-bold">Create Curated Multi-Product Ads Page</h2>
            <select
              className="crm-input text-xs w-full"
              value={adsForm.flashSaleId}
              onChange={(e) => {
                const sid = e.target.value;
                const matched = flashSalesList.find((s) => s.id === sid);
                setAdsForm((prev) => ({
                  ...prev,
                  flashSaleId: sid,
                  titleEn: prev.titleEn || (matched ? `${matched.name} — Exclusive Deals` : ""),
                  slug: prev.slug || (matched ? matched.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : ""),
                }));
              }}
            >
              <option value="">⚡ Link Flash Sale Campaign (Auto-pulls all Flash Sale products &amp; countdown!)</option>
              {flashSalesList.map((fs) => (
                <option key={fs.id} value={fs.id}>
                  ⚡ {fs.name} ({fs.campaign_status || (fs.is_active ? "active" : "draft")})
                </option>
              ))}
            </select>
            <input className="crm-input text-xs w-full" placeholder="URL Slug (e.g. eid-skincare-deals) *" value={adsForm.slug} onChange={(e) => setAdsForm({ ...adsForm, slug: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Campaign Title (EN) *" value={adsForm.titleEn} onChange={(e) => setAdsForm({ ...adsForm, titleEn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Campaign Title (BN)" value={adsForm.titleBn} onChange={(e) => setAdsForm({ ...adsForm, titleBn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Campaign Subtitle (EN)" value={adsForm.subtitleEn} onChange={(e) => setAdsForm({ ...adsForm, subtitleEn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Campaign Subtitle (BN)" value={adsForm.subtitleBn} onChange={(e) => setAdsForm({ ...adsForm, subtitleBn: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Banner Image URL (optional — inherits Flash Sale banner if linked)" value={adsForm.bannerUrl} onChange={(e) => setAdsForm({ ...adsForm, bannerUrl: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Extra Product IDs (comma-separated; leave blank to pull Flash Sale or active catalog)" value={adsForm.productIdsCsv} onChange={(e) => setAdsForm({ ...adsForm, productIdsCsv: e.target.value })} />
            <input className="crm-input text-xs w-full" placeholder="Optional Per-Page Meta Pixel ID" value={adsForm.metaPixelId} onChange={(e) => setAdsForm({ ...adsForm, metaPixelId: e.target.value })} />
            <button
              onClick={async () => {
                try {
                  await adminApi.growthOpsCreateAdsPage({
                    ...adsForm,
                    flashSaleId: adsForm.flashSaleId || null,
                    productIds: adsForm.productIdsCsv.split(",").map((s) => s.trim()).filter(Boolean),
                  });
                  toast.success("Ads page created!");
                  setAdsForm({ slug: "", titleEn: "", titleBn: "", subtitleEn: "", subtitleBn: "", bannerUrl: "", metaPixelId: "", flashSaleId: "", productIdsCsv: "" });
                  loadLandingAndAds();
                } catch (e) {
                  toast.error(e?.response?.data?.error || "Failed");
                }
              }}
              className="w-full rounded-xl bg-[#4B004B] py-2.5 text-xs font-bold text-white"
            >
              Publish Ads Campaign Page
            </button>
          </div>
          <div className="crm-card p-5 space-y-2">
            <h3 className="font-bold">Live Ads Pages ({adsPages.length})</h3>
            {adsPages.map((ap) => {
              const linkedSale = flashSalesList.find((s) => s.id === ap.flashSaleId);
              return (
                <div key={ap.id} className="rounded-xl border border-crm-border p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold flex flex-wrap items-center gap-1.5">
                      <span>{ap.titleEn}</span>
                      {linkedSale && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          ⚡ {linkedSale.name}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a href={`${STORE_URL}/en/ads/${ap.slug}`} target="_blank" rel="noreferrer" className="text-[#4B004B] underline font-semibold">
                        EN: /en/ads/{ap.slug}
                      </a>
                      <a href={`${STORE_URL}/bn/ads/${ap.slug}`} target="_blank" rel="noreferrer" className="text-[#830283] underline font-semibold">
                        BN: /bn/ads/{ap.slug}
                      </a>
                    </div>
                    <div className="text-[11px] text-crm-text-dim">Views: {ap.views}</div>
                  </div>
                  <button onClick={async () => { await adminApi.growthOpsDeleteAdsPage(ap.id); loadLandingAndAds(); }} className="text-rose-600 font-bold">Delete</button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── TAB 8: BANGLISH SEARCH SYNONYMS ─── */}
      {tab === "synonyms" && (
        <div className="crm-card p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-bold">Banglish & Typo-Friendly Smart Search Synonyms ({synonyms.length})</h2>
            <button
              onClick={async () => {
                const r = await adminApi.growthOpsSeedSynonyms();
                toast.success(`Synced ${r.seeded} default Banglish synonyms!`);
                loadSynonyms();
              }}
              className="crm-btn-secondary text-xs"
            >
              Re-Seed 215+ BD Synonyms
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            <input className="crm-input text-xs" placeholder="Search term (e.g. ghori)" value={synForm.term} onChange={(e) => setSynForm({ ...synForm, term: e.target.value })} />
            <input className="crm-input text-xs" placeholder="Maps to (comma separated: watch, clock, alarm clock)" value={synForm.synonyms} onChange={(e) => setSynForm({ ...synForm, synonyms: e.target.value })} />
            <button
              onClick={async () => {
                await adminApi.growthOpsSaveSynonym(synForm);
                toast.success("Synonym saved!");
                setSynForm({ term: "", synonyms: "" });
                loadSynonyms();
              }}
              className="rounded-xl bg-[#4B004B] text-xs font-bold text-white"
            >
              + Save Synonym
            </button>
          </div>
          <input className="crm-input text-xs w-64" placeholder="Filter synonyms…" value={synSearch} onChange={(e) => { setSynSearch(e.target.value); loadSynonyms(e.target.value); }} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-96 overflow-y-auto">
            {synonyms.map((s) => (
              <div key={s.id} className="rounded-xl border border-crm-border p-2.5 flex justify-between items-start text-xs">
                <div>
                  <div className="font-bold text-[#4B004B]">{s.term}</div>
                  <div className="text-[11px] text-crm-text-dim">{(s.synonyms || []).join(", ")}</div>
                </div>
                <button onClick={async () => { await adminApi.growthOpsDeleteSynonym(s.id); loadSynonyms(); }} className="text-rose-500">✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── TAB 9: FREE TELEGRAM, BD SMS, PIXELS & FAKE ORDER PROTECTION ─── */}
      {tab === "growthOps" && isAdmin && cfg && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Free Telegram Alerts */}
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">100% Free Real-Time Telegram Admin Alerts</h3>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={cfg.telegram.enabled} onChange={(e) => setCfg({ ...cfg, telegram: { ...cfg.telegram, enabled: e.target.checked } })} />
              Enable Telegram Alerts (New Order, Payment, Cancelled)
            </label>
            <input className="crm-input text-xs w-full" placeholder="Telegram Bot Token (from @BotFather)" value={cfg.telegram.botToken} onChange={(e) => setCfg({ ...cfg, telegram: { ...cfg.telegram, botToken: e.target.value } })} />
            <input className="crm-input text-xs w-full" placeholder="Group or Admin Chat IDs (comma-separated, e.g. -1001234567890)" value={(cfg.telegram.chatIds || []).join(", ")} onChange={(e) => setCfg({ ...cfg, telegram: { ...cfg.telegram, chatIds: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } })} />
            <div className="flex gap-2">
              <button onClick={async () => { await adminApi.growthOpsSaveConfig(cfg); toast.success("Telegram settings saved!"); }} className="rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-bold text-white">Save Config</button>
              <button onClick={async () => { const r = await adminApi.growthOpsTestTelegram(cfg.telegram); r.ok ? toast.success("Test Telegram alert sent!") : toast.error(r.errors?.[0] || "Failed"); }} className="crm-btn-secondary text-xs">Send Test Alert</button>
            </div>
          </div>

          {/* BD SMS Gateway */}
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">Customer Order SMS Gateway (BD Providers)</h3>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={cfg.sms.enabled} onChange={(e) => setCfg({ ...cfg, sms: { ...cfg.sms, enabled: e.target.checked } })} />
              Enable Automated Customer SMS (Received / Shipped / Delivered)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select className="crm-input text-xs" value={cfg.sms.provider} onChange={(e) => setCfg({ ...cfg, sms: { ...cfg.sms, provider: e.target.value } })}>
                <option value="bulksmsbd">BulkSMSBD</option>
                <option value="alphasms">Alpha SMS (sms.net.bd)</option>
                <option value="sslwireless">SSL Wireless</option>
                <option value="custom_http">Custom HTTP URL</option>
                <option value="twilio">Twilio</option>
              </select>
              <input className="crm-input text-xs" placeholder="Sender ID" value={cfg.sms.senderId} onChange={(e) => setCfg({ ...cfg, sms: { ...cfg.sms, senderId: e.target.value } })} />
              <input className="crm-input text-xs col-span-2" placeholder="SMS API Key / Token" value={cfg.sms.apiKey} onChange={(e) => setCfg({ ...cfg, sms: { ...cfg.sms, apiKey: e.target.value } })} />
            </div>
            <div className="flex gap-2">
              <input className="crm-input text-xs flex-1" placeholder="Test phone 01XXXXXXXXX" value={smsTestPhone} onChange={(e) => setSmsTestPhone(e.target.value)} />
              <button onClick={async () => { await adminApi.growthOpsSaveConfig(cfg); const r = await adminApi.growthOpsTestSms({ phone: smsTestPhone }); r.ok ? toast.success("Test SMS sent!") : toast.error(r.error || "Failed"); }} className="crm-btn-secondary text-xs">Test SMS</button>
            </div>
          </div>

          {/* No-Code Pixels & Default P&L Costs */}
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">No-Code Meta Pixel, GA4 & Default Order Costs</h3>
            <div className="grid grid-cols-2 gap-2">
              <input className="crm-input text-xs" placeholder="Facebook Pixel ID" value={cfg.pixels.metaPixelId} onChange={(e) => setCfg({ ...cfg, pixels: { ...cfg.pixels, metaPixelId: e.target.value } })} />
              <input className="crm-input text-xs" placeholder="GA4 Measurement ID" value={cfg.pixels.ga4MeasurementId} onChange={(e) => setCfg({ ...cfg, pixels: { ...cfg.pixels, ga4MeasurementId: e.target.value } })} />
              <input type="number" className="crm-input text-xs" placeholder="Default Packaging Cost ৳" value={cfg.defaultCosts.packagingCost} onChange={(e) => setCfg({ ...cfg, defaultCosts: { ...cfg.defaultCosts, packagingCost: Number(e.target.value) } })} />
              <input type="number" className="crm-input text-xs" placeholder="Default COD Fee %" value={cfg.defaultCosts.codFeePercent} onChange={(e) => setCfg({ ...cfg, defaultCosts: { ...cfg.defaultCosts, codFeePercent: Number(e.target.value) } })} />
              <input type="number" className="crm-input text-xs" placeholder="Max Orders / Phone / Hr" value={cfg.fraud.hourlyPhoneCap} onChange={(e) => setCfg({ ...cfg, fraud: { ...cfg.fraud, hourlyPhoneCap: Number(e.target.value) } })} />
              <input type="number" className="crm-input text-xs" placeholder="Max Orders / IP / Hr" value={cfg.fraud.hourlyIpCap} onChange={(e) => setCfg({ ...cfg, fraud: { ...cfg.fraud, hourlyIpCap: Number(e.target.value) } })} />
            </div>
            <button onClick={async () => { await adminApi.growthOpsSaveConfig(cfg); toast.success("All settings saved live!"); }} className="rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-bold text-white">Save Pixels, Costs & Fraud Caps</button>
          </div>

          {/* Fake Order Protection — Blocked Phones */}
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">Fake Order Protection — Blocked Numbers ({blockedPhones.length})</h3>
            <div className="flex gap-2">
              <input className="crm-input text-xs w-36" placeholder="01XXXXXXXXX" value={blockInput.phone} onChange={(e) => setBlockInput({ ...blockInput, phone: e.target.value })} />
              <input className="crm-input text-xs flex-1" placeholder="Reason" value={blockInput.reason} onChange={(e) => setBlockInput({ ...blockInput, reason: e.target.value })} />
              <button onClick={async () => { await adminApi.growthOpsBlockPhone(blockInput); toast.success("Phone blocked"); setBlockInput({ phone: "", reason: "" }); loadOpsConfig(); }} className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white">Block</button>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {blockedPhones.map((b) => (
                <div key={b.id} className="flex justify-between text-xs py-1 border-b border-crm-border/40">
                  <span><b>{b.phone}</b> · {b.reason}</span>
                  <button onClick={async () => { await adminApi.growthOpsUnblockPhone(b.id); loadOpsConfig(); }} className="text-emerald-700 font-bold">Unblock</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 10: URL REDIRECTS & 3:30 AM AUTO BACKUPS ─── */}
      {tab === "redirects" && isAdmin && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">SEO URL Redirects (301 / 302)</h3>
            <div className="grid grid-cols-3 gap-2">
              <input className="crm-input text-xs" placeholder="Old path (/old-slug)" value={redirForm.fromPath} onChange={(e) => setRedirForm({ ...redirForm, fromPath: e.target.value })} />
              <input className="crm-input text-xs" placeholder="New path (/bn/products)" value={redirForm.toPath} onChange={(e) => setRedirForm({ ...redirForm, toPath: e.target.value })} />
              <button onClick={async () => { await adminApi.growthOpsSaveRedirect(redirForm); toast.success("Redirect saved"); setRedirForm({ fromPath: "", toPath: "", statusCode: 301 }); loadRedirectsAndBackups(); }} className="rounded-xl bg-[#4B004B] text-xs font-bold text-white">+ Add 301</button>
            </div>
            {redirects.map((r) => (
              <div key={r.id} className="flex justify-between text-xs py-1.5 border-b border-crm-border/40">
                <span><b>{r.fromPath}</b> → {r.toPath} ({r.statusCode} · {r.hits} hits)</span>
                <button onClick={async () => { await adminApi.growthOpsDeleteRedirect(r.id); loadRedirectsAndBackups(); }} className="text-rose-500">✕</button>
              </div>
            ))}
          </div>

          <div className="crm-card p-5 space-y-3">
            <h3 className="font-bold">Automated Daily 3:30 AM BST Backups (30-Day History)</h3>
            <p className="text-xs text-crm-text-dim">{backups.schedule || "Super Admin access required to download backups."}</p>
            {(backups.files || []).length === 0 ? (
              <p className="text-xs text-crm-text-dim py-4">Backups will appear here nightly after Contabo cron runs at 3:30 AM BST.</p>
            ) : (
              (backups.files || []).map((f) => (
                <div key={f.filename} className="flex justify-between items-center text-xs py-1.5 border-b border-crm-border/40">
                  <span><b>{f.filename}</b> · {f.sizeMb} MB</span>
                  <a
                    href={`${resolveAdminApiBase()}/api/admin/growth-ops/backups/${encodeURIComponent(f.filename)}/download`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-[#4B004B] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Download
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 11: BUILT-IN OPERATIONS HELP GUIDE ─── */}
      {tab === "helpGuide" && (
        <div className="crm-card p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="font-bold">Built-in Blooming Buy Operations Guide</h2>
            <input className="crm-input text-xs w-64" placeholder="Search guide (e.g. telegram, steadfast, pnl)…" value={helpSearch} onChange={(e) => setHelpSearch(e.target.value)} />
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {GUIDE_SECTIONS.map((g, idx) => (
              <div key={idx} className="rounded-xl border border-crm-border p-4 bg-crm-bg-alt">
                <h4 className="font-bold text-sm text-[#4B004B] dark:text-crm-text-bright">{g.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-crm-text-dim">{g.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
