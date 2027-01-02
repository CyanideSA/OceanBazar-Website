import React, { useCallback, useEffect, useState } from "react";
import { FiTarget, FiZap, FiRefreshCw, FiGlobe, FiLayers, FiCheckCircle, FiCopy, FiExternalLink, FiSave, FiSend } from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";
import { format } from "date-fns";

const TYPES = ["product", "category", "brand", "page"];

function ScoreBadge({ score }) {
  const s = Number(score ?? 0);
  const color = s >= 80 ? "text-crm-success" : s >= 60 ? "text-crm-warning" : "text-crm-danger";
  return <span className={`font-bold tabular-nums ${color}`}>{s}</span>;
}

export default function SeoCenterPage() {
  const toast = useToast();
  const [overview, setOverview] = useState(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [filterType, setFilterType] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [genType, setGenType] = useState("product");
  const [genId, setGenId] = useState("");
  const [bulkType, setBulkType] = useState("product");
  const [bulkLimit, setBulkLimit] = useState(25);
  const [discovery, setDiscovery] = useState({
    googleSiteVerification: "",
    bingSiteVerification: "",
    indexNowKey: "bb8f4e2a9c1d7e6f3a0b5c8d2e1f4a7b",
    indexNowEnabled: true,
  });
  const [endpoints, setEndpoints] = useState({
    sitemapUrl: "https://bloomingbuy.shop/sitemap.xml",
    robotsUrl: "https://bloomingbuy.shop/robots.txt",
    llmsTxtUrl: "https://bloomingbuy.shop/llms.txt",
    llmsFullTxtUrl: "https://bloomingbuy.shop/llms-full.txt",
    indexNowKeyUrl: "https://bloomingbuy.shop/indexnow-key.txt",
    googleMerchantFeedUrl: "https://bloomingbuy.shop/google-merchant.xml",
  });
  const [savingDiscovery, setSavingDiscovery] = useState(false);
  const [indexNowResult, setIndexNowResult] = useState(null);

  const loadDiscovery = useCallback(async () => {
    try {
      const r = await adminApi.seoDiscoveryConfig();
      if (r?.seo) setDiscovery((prev) => ({ ...prev, ...r.seo }));
      if (r?.endpoints) setEndpoints((prev) => ({ ...prev, ...r.endpoints }));
    } catch { /* non-fatal */ }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      setOverview(await adminApi.seoOverview());
    } catch (err) {
    }
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.seoList({ entityType: filterType || undefined, limit: 100 });
      setItems(r?.items || []);
      setTotal(r?.total || 0);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to load SEO metadata");
    } finally {
      setLoading(false);
    }
  }, [filterType, toast]);

  useEffect(() => { loadOverview(); loadDiscovery(); }, [loadOverview, loadDiscovery]);
  useEffect(() => { loadList(); }, [loadList]);

  const saveDiscovery = async () => {
    setSavingDiscovery(true);
    try {
      const r = await adminApi.seoSaveDiscoveryConfig(discovery);
      if (r?.seo) setDiscovery(r.seo);
      toast.success("Search Console, Bing & IndexNow settings saved");
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to save discovery settings");
    } finally {
      setSavingDiscovery(false);
    }
  };

  const pingIndexNow = async () => {
    setBusy(true);
    try {
      const r = await adminApi.seoIndexNowPing();
      setIndexNowResult(r);
      if (r?.ok) {
        toast.success(`IndexNow accepted ${r.submitted} URLs (HTTP ${r.status})`);
      } else {
        toast.error(r?.message || "IndexNow returned an error");
      }
    } catch (e) {
      toast.error(e?.response?.data?.error || "IndexNow ping failed");
    } finally {
      setBusy(false);
    }
  };

  const copyText = (val, label) => {
    navigator.clipboard?.writeText(val);
    toast.success(`Copied ${label}`);
  };

  const generateOne = async () => {
    if (!genId.trim()) { toast.error("Enter an entity ID"); return; }
    setBusy(true);
    try {
      await adminApi.seoGenerate({ entityType: genType, entityId: genId.trim() });
      toast.success("SEO metadata generated");
      setGenId("");
      loadList(); loadOverview();
    } catch (e) {
      toast.error(e?.response?.data?.error || "Generation failed");
    } finally {
      setBusy(false);
    }
  };

  const bulkGenerate = async () => {
    setBusy(true);
    try {
      const r = await adminApi.seoBulkGenerate({ entityType: bulkType, limit: Number(bulkLimit) });
      toast.success(`Generated ${r.generated}/${r.requested} (${r.failed} failed)`);
      loadList(); loadOverview();
    } catch {
      toast.error("Bulk generation failed");
    } finally {
      setBusy(false);
    }
  };

  const pingSitemap = async () => {
    setBusy(true);
    try {
      const r = await adminApi.seoSitemapPing();
      const ok = (r.results || []).filter((x) => x.ok).length;
      toast.success(`Pinged ${ok}/${(r.results || []).length} search engines`);
    } catch {
      toast.error("Sitemap ping failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-primary-dim text-crm-primary"><FiTarget size={24} /></div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright">SEO Center</h2>
            <p className="text-crm-text-dim text-sm">AI-assisted metadata, schema.org, FAQ &amp; sitemap automation</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={pingSitemap} disabled={busy} className="crm-btn-ghost flex items-center gap-2 text-sm">
            <FiGlobe size={14} /> Ping sitemap
          </button>
          <button onClick={() => { loadList(); loadOverview(); }} className="crm-btn-ghost flex items-center gap-2 text-sm">
            <FiRefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crm-card">
          <p className="text-xs text-crm-text-dim uppercase font-bold">Optimized entities</p>
          <p className="text-2xl font-bold text-crm-text-bright tabular-nums">{overview?.total ?? 0}</p>
        </div>
        <div className="crm-card">
          <p className="text-xs text-crm-text-dim uppercase font-bold">AI generated</p>
          <p className="text-2xl font-bold text-crm-primary tabular-nums">{overview?.aiGenerated ?? 0}</p>
        </div>
        <div className="crm-card">
          <p className="text-xs text-crm-text-dim uppercase font-bold">Low scores (&lt;60)</p>
          <p className="text-2xl font-bold text-crm-danger tabular-nums">{overview?.lowScores ?? 0}</p>
        </div>
        <div className="crm-card">
          <p className="text-xs text-crm-text-dim uppercase font-bold">Product coverage</p>
          <p className="text-2xl font-bold text-crm-text-bright tabular-nums">
            {overview?.total ?? 0}<span className="text-sm text-crm-text-dim">/{overview?.coverage?.products ?? 0}</span>
          </p>
        </div>
      </div>

      {/* SEARCH CONSOLE, BING WEBMASTER, INDEXNOW, LLMS.TXT & FREE GOOGLE SHOPPING FEED */}
      <div className="crm-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-crm-border pb-3">
          <div>
            <h3 className="font-bold text-crm-text-bright flex items-center gap-2">
              <FiGlobe className="text-crm-primary" /> Search Console, Bing Webmaster, IndexNow &amp; AI Discovery
            </h3>
            <p className="text-xs text-crm-text-dim">
              Connect Google Search Console, Bing Webmaster Tools (powers Copilot &amp; ChatGPT Search), live llms.txt &amp; free Google Shopping feed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={pingIndexNow} disabled={busy} className="crm-btn text-xs flex items-center gap-1.5">
              <FiSend size={12} /> Ping IndexNow Now
            </button>
            <button onClick={saveDiscovery} disabled={savingDiscovery} className="crm-btn-primary text-xs flex items-center gap-1.5">
              <FiSave size={12} /> {savingDiscovery ? "Saving…" : "Save Verification Settings"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="text-xs font-semibold text-crm-text-dim block">
            Google Search Console Verification Code
            <input
              className="crm-input w-full mt-1 font-mono text-xs"
              placeholder="Paste google-site-verification content token"
              value={discovery.googleSiteVerification}
              onChange={(e) => setDiscovery((d) => ({ ...d, googleSiteVerification: e.target.value }))}
            />
            <span className="mt-1 block text-[11px] font-normal">
              From Search Console → Settings → Ownership verification → HTML tag (content=&quot;...&quot;).
            </span>
          </label>
          <label className="text-xs font-semibold text-crm-text-dim block">
            Bing Webmaster Verification Code (msvalidate.01)
            <input
              className="crm-input w-full mt-1 font-mono text-xs"
              placeholder="Paste Bing msvalidate.01 content token"
              value={discovery.bingSiteVerification}
              onChange={(e) => setDiscovery((d) => ({ ...d, bingSiteVerification: e.target.value }))}
            />
            <span className="mt-1 block text-[11px] font-normal">
              Or use 1-click Import from Google Search Console inside Bing Webmaster Tools.
            </span>
          </label>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-crm-text-dim block">
              IndexNow API Key (Bing / Copilot / ChatGPT Search)
              <input
                className="crm-input w-full mt-1 font-mono text-xs"
                value={discovery.indexNowKey}
                onChange={(e) => setDiscovery((d) => ({ ...d, indexNowKey: e.target.value }))}
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-crm-text-bright cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(discovery.indexNowEnabled)}
                onChange={(e) => setDiscovery((d) => ({ ...d, indexNowEnabled: e.target.checked }))}
              />
              Auto-ping IndexNow when products, blogs or campaigns are published
            </label>
          </div>
        </div>

        {indexNowResult && (
          <div className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${indexNowResult.ok ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-rose-300 bg-rose-50 text-rose-800"}`}>
            <FiCheckCircle />
            <span>
              <strong>IndexNow:</strong> {indexNowResult.message} ({indexNowResult.submitted} URLs · HTTP {indexNowResult.status})
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
          {[
            { label: "Bilingual XML Sitemap (GSC + Bing)", url: endpoints.sitemapUrl },
            { label: "AI Discovery File (llms.txt)", url: endpoints.llmsTxtUrl },
            { label: "Full Agent Catalog (llms-full.txt)", url: endpoints.llmsFullTxtUrl },
            { label: "Free Google Merchant XML Feed", url: endpoints.googleMerchantFeedUrl },
            { label: "IndexNow Key Verification File", url: endpoints.indexNowKeyUrl },
            { label: "Robots & AI Crawlers Policy", url: endpoints.robotsUrl },
          ].map((ep) => (
            <div key={ep.label} className="rounded-lg border border-crm-border bg-crm-bg p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-crm-text-bright truncate">{ep.label}</p>
                <p className="text-[11px] font-mono text-crm-text-dim truncate">{ep.url}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => copyText(ep.url, ep.label)} className="crm-btn p-1.5" title="Copy URL">
                  <FiCopy size={12} />
                </button>
                <a href={ep.url} target="_blank" rel="noreferrer" className="crm-btn p-1.5" title="Open live">
                  <FiExternalLink size={12} />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="crm-card space-y-3">
          <h3 className="font-bold text-crm-text-bright flex items-center gap-2"><FiZap /> Generate for one entity</h3>
          <div className="flex gap-2">
            <select className="crm-input" value={genType} onChange={(e) => setGenType(e.target.value)}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="crm-input flex-1" placeholder="Entity ID (e.g. A3F2B1C9)" value={genId} onChange={(e) => setGenId(e.target.value)} />
            <button onClick={generateOne} disabled={busy} className="crm-btn-primary whitespace-nowrap">Generate</button>
          </div>
          <p className="text-xs text-crm-text-dim">Writes titles, descriptions, and keywords from the catalog.</p>
        </div>

        <div className="crm-card space-y-3">
          <h3 className="font-bold text-crm-text-bright flex items-center gap-2"><FiLayers /> Bulk generate</h3>
          <div className="flex gap-2">
            <select className="crm-input" value={bulkType} onChange={(e) => setBulkType(e.target.value)}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input className="crm-input w-24" type="number" min={1} max={200} value={bulkLimit} onChange={(e) => setBulkLimit(e.target.value)} />
            <button onClick={bulkGenerate} disabled={busy} className="crm-btn-primary whitespace-nowrap">Run bulk</button>
          </div>
          <p className="text-xs text-crm-text-dim">Generates for the most recently updated entities of the chosen type.</p>
        </div>
      </div>

      <div className="crm-card overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-crm-text-bright">Metadata ({total})</h3>
          <select className="crm-input max-w-[160px]" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
            <option value="">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        {loading ? (
          <div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-b-2 border-crm-primary rounded-full" /></div>
        ) : (
          <div className="crm-table-container">
            <table className="crm-table text-sm">
              <thead><tr><th>Type</th><th>Entity</th><th>Title</th><th>Score</th><th>Source</th><th>Updated</th></tr></thead>
              <tbody>
                {items.map((m) => (
                  <tr key={m.id}>
                    <td className="text-xs uppercase text-crm-text-dim">{m.entityType}</td>
                    <td className="font-mono text-xs">{m.entityId}</td>
                    <td className="truncate max-w-[280px]">{m.metaTitle || "—"}</td>
                    <td><ScoreBadge score={m.seoScore} /></td>
                    <td className="text-xs">{m.source}</td>
                    <td className="text-xs text-crm-text-dim">{m.updatedAt ? format(new Date(m.updatedAt), "MMM d HH:mm") : "—"}</td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-crm-text-dim">No SEO metadata yet — generate some above</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
