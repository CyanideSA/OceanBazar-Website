import { useEffect, useMemo, useState } from "react";
import {
  FiDollarSign,
  FiPercent,
  FiShield,
  FiCreditCard,
  FiTruck,
  FiCheckCircle,
  FiInfo,
  FiTrendingUp,
  FiShoppingBag,
  FiSliders,
} from "react-icons/fi";
import { useToast } from "../components/ToastProvider";
import { api } from "../lib/api";
import { hasPermission } from "../auth/permissionMatrix";
import { getAdminUser } from "../lib/auth";

function formatBdt(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
}

export default function FinanceVatPage() {
  const toast = useToast();
  const canEdit = hasPermission(getAdminUser()?.role, "financeVat", "edit");
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState(null);
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [samplePrice, setSamplePrice] = useState(1000);
  const [form, setForm] = useState({
    vatRatePercent: 7.5,
    priceInclusive: true,
    showVatOnCheckout: false,
    gatewayProvider: "Online Gateway",
    gatewayFeeRatePercent: 2.5,
    passThroughToCustomer: false,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    reason: "",
  });

  const load = async () => {
    setLoading(true);
    try {
      const [s, p] = await Promise.all([
        api.get("/api/admin/finance/vat-summary", { params: { days } }).then((r) => r.data),
        api.get("/api/admin/finance/tax-policy").then((r) => r.data),
      ]);
      setSummary(s);
      setPolicy(p);
      setForm((f) => ({
        ...f,
        vatRatePercent: Number(p?.tax?.vatRatePercent ?? 7.5),
        priceInclusive: Boolean(p?.tax?.priceInclusive ?? true),
        showVatOnCheckout: Boolean(p?.tax?.showVatOnCheckout ?? false),
        gatewayProvider:
          p?.gateway?.provider && String(p.gateway.provider).toLowerCase() !== "sslcommerz"
            ? p.gateway.provider
            : "Online Gateway",
        gatewayFeeRatePercent: Number(p?.gateway?.feeRatePercent ?? 2.5),
        passThroughToCustomer: Boolean(p?.gateway?.passThroughToCustomer ?? false),
      }));
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load Finance & VAT data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const savePolicy = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      const updated = await api
        .put("/api/admin/finance/tax-policy", {
          vatRatePercent: Number(form.vatRatePercent),
          priceInclusive: Boolean(form.priceInclusive),
          showVatOnCheckout: Boolean(form.showVatOnCheckout),
          gatewayProvider: String(form.gatewayProvider || "Online Gateway").trim(),
          gatewayFeeRatePercent: Number(form.gatewayFeeRatePercent),
          passThroughToCustomer: Boolean(form.passThroughToCustomer),
          effectiveFrom: form.effectiveFrom,
          reason: form.reason || "Admin CRM Finance & VAT update",
        })
        .then((r) => r.data);
      setPolicy(updated);
      setForm((f) => ({ ...f, reason: "" }));
      toast.success(
        "Finance & VAT policy updated! Storefront checkout & new orders now reflect these settings immediately."
      );
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save VAT policy");
    } finally {
      setSaving(false);
    }
  };

  // Live customer checkout preview based on form state
  const preview = useMemo(() => {
    const gross = Math.max(0, Number(samplePrice) || 0);
    const rate = Math.max(0, Number(form.vatRatePercent) || 0) / 100;
    const inclusive = Boolean(form.priceInclusive);
    const shipping = 25;
    let vatAmount = 0;
    let taxableBase = gross;
    let merchandiseTotal = gross;

    if (rate > 0) {
      if (inclusive) {
        taxableBase = Math.round((gross / (1 + rate)) * 100) / 100;
        vatAmount = Math.round((gross - taxableBase) * 100) / 100;
        merchandiseTotal = gross;
      } else {
        vatAmount = Math.round(gross * rate * 100) / 100;
        taxableBase = gross;
        merchandiseTotal = Math.round((gross + vatAmount) * 100) / 100;
      }
    }

    const codTotal = Math.round((merchandiseTotal + shipping) * 100) / 100;
    const gwRate = Math.max(0, Number(form.gatewayFeeRatePercent) || 0) / 100;
    const gwFee = Math.round(codTotal * gwRate * 100) / 100;
    const onlineTotal = form.passThroughToCustomer
      ? Math.round((codTotal + gwFee) * 100) / 100
      : codTotal;

    return {
      gross,
      taxableBase,
      vatAmount,
      shipping,
      codTotal,
      gwFee,
      onlineTotal,
      inclusive,
    };
  }, [samplePrice, form.vatRatePercent, form.priceInclusive, form.gatewayFeeRatePercent, form.passThroughToCustomer]);

  const kpis = summary
    ? [
        {
          label: "Gross Sales",
          sub: `${summary.orderCount || 0} active orders`,
          value: formatBdt(summary.grossSales),
          icon: FiTrendingUp,
          accent: "text-crm-primary bg-crm-primary/10 border-crm-primary/20",
        },
        {
          label: "Output VAT (Est.)",
          sub: `${policy?.tax?.vatRatePercent ?? form.vatRatePercent}% · ${
            policy?.tax?.priceInclusive ? "Inclusive" : "Exclusive"
          }`,
          value: formatBdt(summary.outputVat),
          icon: FiPercent,
          accent: "text-amber-400 bg-amber-500/10 border-amber-500/20",
        },
        {
          label: "COD Pending Collection",
          sub: `${summary.codOrderCount || 0} COD orders`,
          value: formatBdt(summary.codPendingSales),
          icon: FiTruck,
          accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        },
        {
          label: "Settled / Paid Sales",
          sub: `${summary.paidOrderCount || 0} paid orders`,
          value: formatBdt(summary.paidSales),
          icon: FiDollarSign,
          accent: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
        },
        {
          label: "Gateway Fees (Online)",
          sub: "Future online gateway",
          value: formatBdt(summary.gatewayFees ?? summary.sslCommerzFees),
          icon: FiCreditCard,
          accent: "text-violet-400 bg-violet-500/10 border-violet-500/20",
        },
      ]
    : [];

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1440px] mx-auto">
      {/* Executive Header */}
      <div className="rounded-2xl border border-crm-border bg-gradient-to-br from-crm-bg-card via-crm-bg-card to-crm-primary/10 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                <FiTruck size={12} /> Cash on Delivery Active
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-crm-border bg-crm-bg-hover px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-crm-text-dim">
                <FiCreditCard size={12} /> Online Payment Gateway: Standby
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-crm-text-bright">
              Finance, VAT &amp; Payment Policy
            </h1>
            <p className="text-sm text-crm-text-dim leading-relaxed">
              Manage Bangladesh VAT pricing mode (Inclusive vs Exclusive), tax rate, and future online payment
              gateway fee rules. Changes sync immediately to storefront checkout, invoices, and new orders while
              preserving historical order snapshots.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-crm-border bg-crm-bg/80 p-1.5">
            {[7, 30, 90, 180, 365].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  days === d
                    ? "bg-crm-primary text-white shadow-sm"
                    : "text-crm-text-dim hover:text-crm-text-bright hover:bg-crm-bg-hover"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-2xl border border-crm-border bg-crm-bg-card animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl border border-crm-border bg-crm-bg-card p-4 transition-all hover:border-crm-primary/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-crm-text-dim">
                    {k.label}
                  </p>
                  <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${k.accent}`}>
                    <Icon size={15} />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold tabular-nums text-crm-text-bright">
                  {k.value}
                </p>
                <p className="mt-1 text-[11px] text-crm-text-muted">{k.sub}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Controls Form */}
        <form
          onSubmit={savePolicy}
          className="lg:col-span-7 rounded-2xl border border-crm-border bg-crm-bg-card p-5 md:p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-crm-border pb-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-crm-primary/15 text-crm-primary">
                <FiSliders size={17} />
              </span>
              <div>
                <h2 className="text-base font-bold text-crm-text-bright">Tax &amp; Pricing Model</h2>
                <p className="text-xs text-crm-text-dim">
                  Controls how VAT is calculated and displayed across checkout &amp; invoices
                </p>
              </div>
            </div>
          </div>

          {/* VAT Inclusive vs Exclusive Cards */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
              Product Price VAT Mode
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setForm((f) => ({ ...f, priceInclusive: true }))}
                className={`text-left rounded-xl border p-4 transition-all ${
                  form.priceInclusive
                    ? "border-crm-primary bg-crm-primary/10 ring-1 ring-crm-primary/40"
                    : "border-crm-border bg-crm-bg hover:border-crm-primary/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-crm-text-bright">VAT-Inclusive Prices</span>
                  {form.priceInclusive && <FiCheckCircle className="text-crm-primary" size={16} />}
                </div>
                <p className="mt-1.5 text-xs text-crm-text-dim leading-relaxed">
                  Catalog prices already include VAT. Checkout shows the listed product price and displays the
                  included VAT portion underneath without adding extra tax.
                </p>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setForm((f) => ({ ...f, priceInclusive: false }))}
                className={`text-left rounded-xl border p-4 transition-all ${
                  !form.priceInclusive
                    ? "border-crm-primary bg-crm-primary/10 ring-1 ring-crm-primary/40"
                    : "border-crm-border bg-crm-bg hover:border-crm-primary/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-crm-text-bright">VAT-Exclusive Prices</span>
                  {!form.priceInclusive && <FiCheckCircle className="text-crm-primary" size={16} />}
                </div>
                <p className="mt-1.5 text-xs text-crm-text-dim leading-relaxed">
                  Catalog prices exclude VAT. Checkout calculates VAT on top of the product subtotal and adds it
                  to the customer&apos;s payable total.
                </p>
              </button>
            </div>
          </div>

          {/* VAT Rate & Effective Date */}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
                Standard VAT Rate (%)
              </span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                className="crm-input w-full text-base font-semibold"
                value={form.vatRatePercent}
                disabled={!canEdit}
                onChange={(e) => setForm((f) => ({ ...f, vatRatePercent: e.target.value }))}
              />
              <span className="block text-[11px] text-crm-text-muted">
                Set 0 for VAT-exempt periods or standard NBR rate (e.g. 5%, 7.5%, 15%).
              </span>
            </label>

            <label className="space-y-1.5 text-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
                Effective From Date
              </span>
              <input
                type="date"
                className="crm-input w-full"
                value={form.effectiveFrom}
                disabled={!canEdit}
                onChange={(e) => setForm((f) => ({ ...f, effectiveFrom: e.target.value }))}
              />
              <span className="block text-[11px] text-crm-text-muted">
                Past orders retain their original tax snapshot.
              </span>
            </label>
          </div>

          {/* Storefront Checkout VAT Visibility Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-crm-border bg-crm-bg/60 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-crm-text-bright">
                Show &ldquo;Includes VAT&rdquo; on Storefront Checkout
              </p>
              <p className="text-xs text-crm-text-dim leading-relaxed">
                When OFF, the &ldquo;Includes VAT&rdquo; line is hidden from the storefront checkout price
                breakdown (web &amp; mobile app), while VAT still calculates automatically in the backend and
                appears on customer invoices &amp; accounting reports.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(form.showVatOnCheckout)}
              disabled={!canEdit}
              onClick={() => setForm((f) => ({ ...f, showVatOnCheckout: !f.showVatOnCheckout }))}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 ${
                form.showVatOnCheckout ? "bg-crm-primary" : "bg-crm-border"
              }`}
              title={form.showVatOnCheckout ? "Visible on storefront checkout" : "Hidden on storefront checkout"}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  form.showVatOnCheckout ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {/* Future Payment Gateway Section */}
          <div className="rounded-xl border border-crm-border bg-crm-bg/60 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FiCreditCard className="text-crm-primary" size={16} />
                <h3 className="text-sm font-bold text-crm-text-bright">
                  Future Online Payment Gateway Configuration
                </h3>
              </div>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Ready when enabled
              </span>
            </div>
            <p className="text-xs text-crm-text-dim">
              Blooming Buy currently operates on <strong>Cash on Delivery (COD)</strong>. Pre-configure your
              future payment gateway fee here — it will apply automatically once online payments are activated
              (COD orders are never charged a gateway fee).
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
                  Gateway Label
                </span>
                <input
                  type="text"
                  className="crm-input w-full"
                  placeholder="e.g. bKash / ShurjoPay / PortPos"
                  value={form.gatewayProvider}
                  disabled={!canEdit}
                  onChange={(e) => setForm((f) => ({ ...f, gatewayProvider: e.target.value }))}
                />
              </label>

              <label className="space-y-1.5 text-sm">
                <span className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
                  Gateway Processing Fee (%)
                </span>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  className="crm-input w-full"
                  value={form.gatewayFeeRatePercent}
                  disabled={!canEdit}
                  onChange={(e) => setForm((f) => ({ ...f, gatewayFeeRatePercent: e.target.value }))}
                />
              </label>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-crm-border bg-crm-bg-card p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.passThroughToCustomer)}
                disabled={!canEdit}
                onChange={(e) => setForm((f) => ({ ...f, passThroughToCustomer: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded accent-crm-primary"
              />
              <div>
                <p className="text-xs font-bold text-crm-text-bright">
                  Pass gateway fee to customer on online checkout
                </p>
                <p className="text-[11px] text-crm-text-dim mt-0.5">
                  When OFF (recommended for higher conversion), Blooming Buy absorbs the{" "}
                  {form.gatewayFeeRatePercent || 0}% fee as an operating expense.
                </p>
              </div>
            </label>
          </div>

          {/* Audit Note & Save */}
          <div className="space-y-3">
            <label className="block space-y-1.5 text-sm">
              <span className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">
                Audit Reason (Optional)
              </span>
              <input
                className="crm-input w-full"
                placeholder="e.g. Adjusted VAT mode for retail campaign / NBR update"
                value={form.reason}
                disabled={!canEdit}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-crm-text-muted">
                Legal name, TIN, Trade License &amp; Invoice logo are managed in{" "}
                <strong className="text-crm-text">Settings → Brand &amp; Legal</strong>.
              </p>
              {canEdit ? (
                <button
                  type="submit"
                  className="crm-btn crm-btn-primary px-6 py-2.5 text-sm font-bold disabled:opacity-50"
                  disabled={saving || loading}
                >
                  {saving ? "Saving Policy…" : "Save Finance & VAT Policy"}
                </button>
              ) : null}
            </div>
          </div>
        </form>

        {/* Right: Live Checkout Breakdown Preview + Active Status */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-crm-border bg-crm-bg-card p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FiShoppingBag className="text-crm-primary" size={16} />
                <h2 className="text-sm font-bold text-crm-text-bright">
                  Live Storefront Checkout Preview
                </h2>
              </div>
              <span className="rounded-full bg-crm-primary/15 px-2.5 py-0.5 text-[11px] font-bold text-crm-primary">
                {preview.inclusive ? "VAT-Inclusive" : "VAT-Exclusive"}
              </span>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-crm-border bg-crm-bg px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-crm-text-dim">Sample Product Price (৳)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={samplePrice}
                onChange={(e) => setSamplePrice(e.target.value)}
                className="w-28 rounded-lg border border-crm-border bg-crm-bg-card px-2.5 py-1 text-right font-bold text-crm-text-bright focus:outline-none focus:ring-1 focus:ring-crm-primary"
              />
            </label>

            <div className="rounded-xl border border-crm-border bg-crm-bg p-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-crm-text-dim">
                <span>Product Subtotal</span>
                <span className="font-semibold text-crm-text-bright">{formatBdt(preview.gross)}</span>
              </div>

              {preview.inclusive ? (
                form.showVatOnCheckout ? (
                  <div className="flex justify-between text-xs text-crm-text-muted pl-2 border-l-2 border-crm-primary/40">
                    <span>Includes VAT ({form.vatRatePercent || 0}%)</span>
                    <span>{formatBdt(preview.vatAmount)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-[11px] text-crm-text-muted italic pl-2 border-l-2 border-dashed border-crm-border">
                    <span>Includes VAT ({form.vatRatePercent || 0}%) — hidden on checkout, shown on invoice</span>
                    <span>{formatBdt(preview.vatAmount)}</span>
                  </div>
                )
              ) : (
                <div className="flex justify-between text-crm-text-dim">
                  <span>VAT ({form.vatRatePercent || 0}%)</span>
                  <span className="font-semibold text-amber-400">+{formatBdt(preview.vatAmount)}</span>
                </div>
              )}

              <div className="flex justify-between text-crm-text-dim">
                <span>Delivery (Standard)</span>
                <span className="font-semibold text-crm-text-bright">{formatBdt(preview.shipping)}</span>
              </div>

              <div className="flex justify-between border-t border-crm-border pt-3 text-base font-extrabold text-crm-text-bright">
                <span>Customer Total (COD)</span>
                <span className="text-crm-primary">{formatBdt(preview.codTotal)}</span>
              </div>

              <div className="pt-2 border-t border-crm-border/60 space-y-1 text-[11px] text-crm-text-muted">
                <div className="flex justify-between">
                  <span>Net Revenue (excl. VAT &amp; shipping)</span>
                  <span className="font-semibold text-crm-text">{formatBdt(preview.taxableBase)}</span>
                </div>
                <div className="flex justify-between">
                  <span>
                    Future Online Fee ({form.gatewayFeeRatePercent || 0}%{" "}
                    {form.passThroughToCustomer ? "paid by customer" : "absorbed by merchant"})
                  </span>
                  <span className="font-semibold text-crm-text">{formatBdt(preview.gwFee)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Active Saved Policy Summary */}
          <div className="rounded-2xl border border-crm-border bg-crm-bg-card p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-sm font-bold text-crm-text-bright">
              <FiShield className="text-emerald-400" size={16} />
              Currently Active on Storefront
            </div>
            <dl className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-crm-border bg-crm-bg p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-crm-text-muted">
                  Active VAT
                </dt>
                <dd className="mt-1 text-base font-extrabold text-crm-text-bright">
                  {policy?.tax?.vatRatePercent ?? "—"}%
                </dd>
                <dd className="text-[11px] text-crm-text-dim">
                  {policy?.tax?.priceInclusive ? "Inclusive in price" : "Added at checkout"}
                  {" · "}
                  {policy?.tax?.showVatOnCheckout ? "Shown on checkout" : "Hidden on checkout (invoice only)"}
                </dd>
              </div>
              <div className="rounded-xl border border-crm-border bg-crm-bg p-3">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-crm-text-muted">
                  Payment Mode
                </dt>
                <dd className="mt-1 text-base font-extrabold text-emerald-400">COD Only</dd>
                <dd className="text-[11px] text-crm-text-dim">
                  Gateway {policy?.gateway?.feeRatePercent ?? 2.5}% standby
                </dd>
              </div>
            </dl>
          </div>

          {summary?.disclaimer ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
              <FiInfo className="mt-0.5 shrink-0 text-amber-400" size={15} />
              <p>{summary.disclaimer}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
