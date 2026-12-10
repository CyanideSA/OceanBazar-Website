import React, { useCallback, useEffect, useState } from "react";
import {
  FiRefreshCw, FiPlus, FiPause, FiPlay, FiTrash2, FiBarChart2, FiTarget,
} from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";

const TEMPLATES = [
  { id: "always_on", label: "Always-on catalog" },
  { id: "flash_sale", label: "Flash collection" },
  { id: "retargeting", label: "Retargeting" },
];

function money(n) {
  if (n == null || Number.isNaN(Number(n))) return "—";
  return `৳${Number(n).toLocaleString("en-BD", { maximumFractionDigits: 0 })}`;
}

function Stat({ label, value }) {
  return (
    <div className="crm-card p-4">
      <p className="text-xs uppercase tracking-wide text-crm-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-crm-text">{value}</p>
    </div>
  );
}

export default function AdvertisingPage() {
  const toast = useToast();
  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [ads, setAds] = useState([]);
  const [selected, setSelected] = useState(null);
  const [report, setReport] = useState(null);
  const [adReport, setAdReport] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(false);
  const [create, setCreate] = useState({
    name: "",
    platform: "meta",
    template: "always_on",
    budget: "500",
    flashSaleId: "",
  });

  const loadOverview = useCallback(async () => {
    try {
      const [ov, cat, tr, list] = await Promise.all([
        adminApi.adsOverview(),
        adminApi.adsCatalog(),
        adminApi.adsTracking(),
        adminApi.adsCampaigns(),
      ]);
      setOverview(ov);
      setCatalog(cat);
      setTracking(tr);
      setCampaigns(list?.campaigns || []);
    } catch {
      toast.error("Could not load advertising");
    }
  }, [toast]);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  const openCampaign = async (row) => {
    setSelected(row);
    setTab("ads");
    try {
      const [a, r] = await Promise.all([
        adminApi.adsCampaignAds(row.id || row.externalId),
        adminApi.adsCampaignReport(row.id || row.externalId),
      ]);
      setAds(a?.ads || []);
      setReport(r);
    } catch {
      toast.error("Could not load campaign ads");
    }
  };

  const createCampaign = async () => {
    setLoading(true);
    try {
      const r = await adminApi.adsCreateCampaign({
        name: create.name || undefined,
        platform: create.platform,
        template: create.template,
        budget: Number(create.budget) || undefined,
        flashSaleId: create.flashSaleId || undefined,
      });
      if (r?.platformError) toast.error(r.platformError);
      else toast.success("Campaign saved (paused until you enable it)");
      setTab("campaigns");
      loadOverview();
    } catch {
      toast.error("Create failed");
    } finally {
      setLoading(false);
    }
  };

  const setStatus = async (id, status) => {
    setLoading(true);
    try {
      await adminApi.adsPatchCampaign(id, { status });
      toast.success(status === "active" ? "Enabled" : "Paused");
      loadOverview();
    } catch {
      toast.error("Status update failed");
    } finally {
      setLoading(false);
    }
  };

  const removeCampaign = async (id) => {
    if (!window.confirm("Remove this campaign from Meta/Google and archive locally?")) return;
    setLoading(true);
    try {
      await adminApi.adsDeleteCampaign(id);
      toast.success("Removed");
      setSelected(null);
      loadOverview();
    } catch {
      toast.error("Remove failed");
    } finally {
      setLoading(false);
    }
  };

  const patchAd = async (id, status) => {
    try {
      await adminApi.adsPatchAd(id, { status });
      toast.success("Ad updated");
      if (selected) openCampaign(selected);
    } catch {
      toast.error("Ad update failed");
    }
  };

  const syncCatalog = async () => {
    setLoading(true);
    try {
      const r = await adminApi.adsCatalogSync();
      toast.success(`Synced ${r.synced}/${r.total}`);
      loadOverview();
    } catch {
      toast.error("Catalog sync failed");
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "campaigns", label: "Campaigns" },
    { id: "ads", label: "Ads" },
    { id: "report", label: "Report" },
    { id: "catalog", label: "Catalog" },
    { id: "tracking", label: "Tracking" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-crm-text">Advertising</h1>
          <p className="text-sm text-crm-muted">List, add, pause, and report Meta & Google campaigns from BloomingBuy.</p>
        </div>
        <button type="button" className="crm-btn" onClick={loadOverview} disabled={loading}>
          <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === t.id ? "bg-crm-primary text-white" : "bg-crm-card text-crm-text"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && overview && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Spend (Meta 30d)" value={money(overview.spend)} />
          <Stat label="Revenue (30d)" value={money(overview.revenue)} />
          <Stat label="Attributed revenue" value={money(overview.attributedRevenue)} />
          <Stat label="ROAS" value={overview.roas != null ? Number(overview.roas).toFixed(2) : "—"} />
          <Stat label="Orders" value={overview.orders ?? 0} />
          <Stat label="CPA" value={money(overview.cpa)} />
          <Stat label="AOV" value={money(overview.aov)} />
          <Stat label="Campaigns / active" value={`${overview.counts?.campaigns || 0} / ${overview.counts?.activeCampaigns || 0}`} />
        </div>
      )}

      {tab === "campaigns" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="crm-card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-crm-border text-left text-crm-muted">
                  <th className="p-3">Name</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Budget</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={String(c.id)} className="border-b border-crm-border/60">
                    <td className="p-3 font-semibold">{c.name}</td>
                    <td className="p-3 uppercase">{c.platform}</td>
                    <td className="p-3">{c.status}</td>
                    <td className="p-3">{money(c.budget)}</td>
                    <td className="p-3 flex flex-wrap gap-2">
                      <button type="button" className="crm-btn-ghost" onClick={() => openCampaign(c)}><FiBarChart2 /> Ads</button>
                      <button type="button" className="crm-btn-ghost" onClick={() => { setSelected(c); setTab("report"); adminApi.adsCampaignReport(c.id || c.externalId).then(setReport); }}><FiTarget /></button>
                      <button type="button" className="crm-btn-ghost" onClick={() => setStatus(c.id, "paused")}><FiPause /></button>
                      <button type="button" className="crm-btn-ghost" onClick={() => setStatus(c.id, "active")}><FiPlay /></button>
                      <button type="button" className="crm-btn-ghost text-crm-danger" onClick={() => removeCampaign(c.id)}><FiTrash2 /></button>
                    </td>
                  </tr>
                ))}
                {!campaigns.length && (
                  <tr><td className="p-6 text-crm-muted" colSpan={5}>No campaigns yet. Create one from a template.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="crm-card space-y-3 p-4">
            <h2 className="font-bold flex items-center gap-2"><FiPlus /> Add campaign</h2>
            <input className="crm-input" placeholder="Name" value={create.name} onChange={(e) => setCreate({ ...create, name: e.target.value })} />
            <select className="crm-input" value={create.platform} onChange={(e) => setCreate({ ...create, platform: e.target.value })}>
              <option value="meta">Meta</option>
              <option value="google">Google</option>
            </select>
            <select className="crm-input" value={create.template} onChange={(e) => setCreate({ ...create, template: e.target.value })}>
              {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            {create.template === "flash_sale" && (
              <input className="crm-input" placeholder="Flash sale UUID" value={create.flashSaleId} onChange={(e) => setCreate({ ...create, flashSaleId: e.target.value })} />
            )}
            <input className="crm-input" placeholder="Daily budget ৳" value={create.budget} onChange={(e) => setCreate({ ...create, budget: e.target.value })} />
            <button type="button" className="crm-btn w-full" disabled={loading} onClick={createCampaign}>Create paused campaign</button>
            <p className="text-xs text-crm-muted">Creates a paused Meta campaign when the ad account is connected. Google rows stay local until Ads API credentials exist.</p>
          </div>
        </div>
      )}

      {tab === "ads" && (
        <div className="crm-card overflow-x-auto p-0">
          <div className="p-4 font-semibold">{selected?.name || "Select a campaign"} · {ads.length} ads</div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-crm-border text-left text-crm-muted">
                <th className="p-3">Ad</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {ads.map((a) => (
                <tr key={String(a.id)} className="border-b border-crm-border/60">
                  <td className="p-3">{a.name || a.id}</td>
                  <td className="p-3">{a.status}</td>
                  <td className="p-3 flex gap-2">
                    <button type="button" className="crm-btn-ghost" onClick={() => patchAd(a.externalId || a.id, "paused")}>Pause</button>
                    <button type="button" className="crm-btn-ghost" onClick={() => patchAd(a.externalId || a.id, "active")}>Enable</button>
                    <button type="button" className="crm-btn-ghost" onClick={() => { setTab("report"); adminApi.adsAdReport(a.externalId || a.id).then(setAdReport); }}>Report</button>
                    <button type="button" className="crm-btn-ghost text-crm-danger" onClick={() => adminApi.adsDeleteAd(a.externalId || a.id).then(() => openCampaign(selected))}>Remove</button>
                  </td>
                </tr>
              ))}
              {!ads.length && (
                <tr><td className="p-6 text-crm-muted" colSpan={3}>Open a campaign from the Campaigns tab to list its ads.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "report" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="crm-card p-4 space-y-2">
            <h2 className="font-bold">Campaign report</h2>
            <pre className="whitespace-pre-wrap text-xs text-crm-muted">{JSON.stringify(report, null, 2)}</pre>
          </div>
          <div className="crm-card p-4 space-y-2">
            <h2 className="font-bold">Ad report</h2>
            <pre className="whitespace-pre-wrap text-xs text-crm-muted">{JSON.stringify(adReport || report?.insights, null, 2)}</pre>
          </div>
        </div>
      )}

      {tab === "catalog" && (
        <div className="crm-card space-y-4 p-4">
          <div className="flex flex-wrap gap-4">
            <Stat label="Active products" value={catalog?.activeProducts ?? "—"} />
            <Stat label="Flash labelled" value={catalog?.flashLabeled ?? "—"} />
            <Stat label="Regular" value={catalog?.regular ?? "—"} />
          </div>
          <button type="button" className="crm-btn" onClick={syncCatalog} disabled={loading}>Sync Meta + Google catalogs</button>
          <p className="text-sm text-crm-muted">Flash products advertise the latest flash price; all others use regular retail. Sync runs immediately when a sale starts, an item changes, or the sale ends.</p>
        </div>
      )}

      {tab === "tracking" && (
        <div className="crm-card space-y-3 p-4">
          <p><strong>GTM:</strong> {tracking?.gtm?.idSet ? "container ID set" : "not set yet"} — {tracking?.gtm?.phase}</p>
          <p className="text-sm text-crm-muted">{tracking?.gtm?.note}</p>
          <p><strong>GA4:</strong> {tracking?.ga4 || "—"}</p>
          <p><strong>Pixel:</strong> {tracking?.pixel || "—"}</p>
          <p><strong>CAPI:</strong> {tracking?.capi ? "live" : "not configured"}</p>
          <p><strong>Merchant Center:</strong> {tracking?.googleMerchant ? "live" : "not configured"}</p>
          <p><strong>Google Ads API:</strong> {tracking?.googleAds ? "credentials present" : "connect later"}</p>
          <pre className="whitespace-pre-wrap text-xs text-crm-muted">{JSON.stringify(tracking?.eventCounts || {}, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
