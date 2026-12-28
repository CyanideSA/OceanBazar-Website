import React, { useEffect, useState, useMemo } from "react";
import {
  FiSettings, FiGlobe, FiLayout, FiCreditCard, FiSave,
  FiRefreshCw, FiMail, FiFacebook, FiInstagram,
  FiYoutube, FiImage, FiGrid, FiClock, FiStar, FiTruck, FiZap, FiAward,
  FiChevronDown, FiChevronRight, FiSearch, FiBell, FiSmartphone,
} from "react-icons/fi";
import { adminApi, resolveAdminApiBase } from "../lib/api";
import { getAdminUser } from "../lib/auth";
import { hasPermission } from "../auth/permissionMatrix";
import { useToast } from "../components/ToastProvider";
import { invalidateAdminAppLinksCache } from "../components/AdminAppDownloadBadges";
import {
  HeroSlidesRowEditor, TestimonialsRowEditor, WelcomePopupsRowEditor,
  FrequentlySearchedRowEditor,
} from "../components/SiteContentRowEditors";
import CategoryProductBannersEditor from "../components/CategoryProductBannersEditor";

function countJsonItems(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function CollapsibleContentCard({ id, title, subtitle, icon: Icon, count, isOpen, onToggle, children }) {
  return (
    <div className="rounded-xl border border-crm-border bg-crm-bg overflow-hidden transition-colors">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 min-h-[52px] text-left hover:bg-crm-bg-hover transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-crm-primary-dim text-crm-primary">
            <Icon size={17} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-crm-text-bright tracking-wide">{title}</span>
              <span className="rounded-full bg-crm-bg-alt border border-crm-border px-2 py-0.5 text-[11px] font-semibold text-crm-text-dim">
                {count} {count === 1 ? "item" : "items"}
              </span>
            </div>
            {subtitle ? <p className="text-xs text-crm-text-muted truncate mt-0.5">{subtitle}</p> : null}
          </div>
        </div>
        <span className="text-crm-text-dim shrink-0">
          {isOpen ? <FiChevronDown size={18} /> : <FiChevronRight size={18} />}
        </span>
      </button>
      {isOpen && (
        <div className="border-t border-crm-border bg-crm-bg-alt/40 p-4 sm:p-5">
          {children}
        </div>
      )}
    </div>
  );
}

const TABS = [
  { key: "general", label: "General & Contact", icon: FiGlobe },
  { key: "content", label: "Site Content", icon: FiLayout },
  { key: "products", label: "Storefront Lists", icon: FiGrid },
  { key: "gateways", label: "Integrations", icon: FiCreditCard },
];

export default function GlobalSettingsPage() {
  const toast = useToast();
  const role = String(getAdminUser()?.role || "STAFF").toUpperCase();
  const canEdit = hasPermission(role, "settings", "edit");

  const webhookBase = useMemo(() => resolveAdminApiBase().replace(/\/$/, ""), []);

  const [activeTab, setActiveTab] = useState("general");
  const [openContentSections, setOpenContentSections] = useState({
    heroSlides: false,
    heroSlidesMid1: false,
    heroSlidesMid2: false,
    heroSlidesMid3: false,
    categoryProductBanners: false,
    testimonials: false,
    popups: false,
    frequentlySearched: false,
  });
  const toggleContentSection = (key) =>
    setOpenContentSections((prev) => ({ ...prev, [key]: !prev[key] }));
  const allContentOpen = Object.values(openContentSections).every(Boolean);
  const toggleAllContentSections = () => {
    const next = !allContentOpen;
    setOpenContentSections({
      heroSlides: next,
      heroSlidesMid1: next,
      heroSlidesMid2: next,
      heroSlidesMid3: next,
      categoryProductBanners: next,
      testimonials: next,
      popups: next,
      frequentlySearched: next,
    });
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    supportEmail: "", supportPhone: "", facebookUrl: "", 
    twitterUrl: "", instagramUrl: "", youtubeUrl: "",
    logoDarkUrl: "", logoLightUrl: "",
    showProductReviews: false,
    useDisplayOrderBoost: true,
    storefrontAndroidUrl: "https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk",
    storefrontIosUrl: "",
    adminAndroidUrl: "https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk",
    adminIosUrl: ""
  });
  const [logoUploading, setLogoUploading] = useState(null);
  const [sf, setSf] = useState({
    heroSlidesJson: "[]",
    heroSlidesMid1Json: "[]",
    heroSlidesMid2Json: "[]",
    heroSlidesMid3Json: "[]",
    categoryProductBannersJson: "[]",
    featuredProductIds: "", bestDealsProductIds: "",
    newArrivalsProductIds: "", testimonialsJson: "[]", trustBadgesJson: "[]",
    popupsJson: "[]", frequentJson: "[]", editsJson: "[]",
    defaultBannerRotationMs: 6000, testimonialCarouselMs: 6000
  });
  const [gw, setGw] = useState({
    sslcommerzStoreId: "", sslcommerzStorePassword: "", 
    pathaoClientId: "", pathaoClientSecret: "",
    steadfastApiKey: "", redxApiKey: ""
  });

  const loadSettings = async () => {
    setLoading(true);
    try {
      const d = await adminApi.globalSettings();
      setForm({
        supportEmail: d.supportEmail || "", supportPhone: d.supportPhone || "",
        facebookUrl: d.facebookUrl || "", twitterUrl: d.twitterUrl || "",
        instagramUrl: d.instagramUrl || "", youtubeUrl: d.youtubeUrl || "",
        logoDarkUrl: d.logoDarkUrl || "", logoLightUrl: d.logoLightUrl || "",
        showProductReviews: Boolean(d.showProductReviews ?? d.show_product_reviews ?? false),
        useDisplayOrderBoost: (d.useDisplayOrderBoost ?? d.use_display_order_boost) !== false,
        storefrontAndroidUrl: d.appDownload?.storefrontAndroidUrl ?? "https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk",
        storefrontIosUrl: d.appDownload?.storefrontIosUrl ?? "",
        adminAndroidUrl: d.appDownload?.adminAndroidUrl ?? "https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk",
        adminIosUrl: d.appDownload?.adminIosUrl ?? ""
      });
      setSf({
        heroSlidesJson: JSON.stringify(d.heroSlides || [], null, 2),
        heroSlidesMid1Json: JSON.stringify(d.heroSlidesMid1 || [], null, 2),
        heroSlidesMid2Json: JSON.stringify(d.heroSlidesMid2 || [], null, 2),
        heroSlidesMid3Json: JSON.stringify(d.heroSlidesMid3 || [], null, 2),
        categoryProductBannersJson: JSON.stringify(d.categoryProductBanners || [], null, 2),
        featuredProductIds: Array.isArray(d.featuredProductIds) ? d.featuredProductIds.join(", ") : "",
        bestDealsProductIds: Array.isArray(d.bestDealsProductIds) ? d.bestDealsProductIds.join(", ") : "",
        newArrivalsProductIds: Array.isArray(d.newArrivalsProductIds) ? d.newArrivalsProductIds.join(", ") : "",
        testimonialsJson: JSON.stringify(d.testimonials || [], null, 2),
        trustBadgesJson: JSON.stringify(d.trustBadges || [], null, 2),
        popupsJson: JSON.stringify(d.storefrontPopups || [], null, 2),
        frequentJson: JSON.stringify(d.frequentlySearched || [], null, 2),
        editsJson: JSON.stringify(d.homepageEdits || [], null, 2),
        defaultBannerRotationMs: Number(d.defaultBannerRotationMs) || 6000,
        testimonialCarouselMs: (() => {
          const n = Number(d.testimonialCarouselMs);
          if (!Number.isFinite(n) || n <= 0) return 6000;
          return Math.max(2500, n);
        })()
      });
      setGw({
        sslcommerzStoreId: d.sslcommerzStoreId || "",
        sslcommerzStorePassword: d.sslcommerzStorePassword || "",
        pathaoClientId: d.pathaoClientId || "",
        pathaoClientSecret: d.pathaoClientSecret || "",
        steadfastApiKey: d.steadfastApiKey || "",
        redxApiKey: d.redxApiKey || ""
      });
    } catch (err) {
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSettings(); }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;

    const safeJsonParse = (jsonStr, fieldLabel) => {
      try {
        return { ok: true, value: JSON.parse(jsonStr) };
      } catch {
        return { ok: false, error: `Invalid JSON in "${fieldLabel}". Fix it before saving.` };
      }
    };

    const heroResult = safeJsonParse(sf.heroSlidesJson, "Hero Slides #1 (Top)");
    const heroMid1Result = safeJsonParse(sf.heroSlidesMid1Json, "Hero Slides #2 (After Featured)");
    const heroMid2Result = safeJsonParse(sf.heroSlidesMid2Json, "Hero Slides #3 (After Best Rated)");
    const heroMid3Result = safeJsonParse(sf.heroSlidesMid3Json, "Hero Slides #4 (After Top Trending)");
    const catBannersResult = safeJsonParse(sf.categoryProductBannersJson, "Category Product Banners");
    const testimonialsResult = safeJsonParse(sf.testimonialsJson, "Testimonials");
    const trustResult = safeJsonParse(sf.trustBadgesJson, "Trust Badges");
    const popupResult = safeJsonParse(sf.popupsJson, "Welcome Popups");
    const frequentResult = safeJsonParse(sf.frequentJson, "Frequently Searched");
    const editsResult = safeJsonParse(sf.editsJson, "The Edit");

    if (!heroResult.ok) { toast.error(heroResult.error); return; }
    if (!heroMid1Result.ok) { toast.error(heroMid1Result.error); return; }
    if (!heroMid2Result.ok) { toast.error(heroMid2Result.error); return; }
    if (!heroMid3Result.ok) { toast.error(heroMid3Result.error); return; }
    if (!catBannersResult.ok) { toast.error(catBannersResult.error); return; }
    if (!testimonialsResult.ok) { toast.error(testimonialsResult.error); return; }
    if (!trustResult.ok) { toast.error(trustResult.error); return; }
    if (!popupResult.ok) { toast.error(popupResult.error); return; }
    if (!frequentResult.ok) { toast.error(frequentResult.error); return; }
    if (!editsResult.ok) { toast.error(editsResult.error); return; }

    setSaving(true);
    try {
      const splitIds = (txt) => String(txt).split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      await adminApi.updateGlobalSettings({
        ...form,
        appDownload: {
          storefrontAndroidUrl: String(form.storefrontAndroidUrl || "").trim(),
          storefrontIosUrl: String(form.storefrontIosUrl || "").trim(),
          adminAndroidUrl: String(form.adminAndroidUrl || "").trim(),
          adminIosUrl: String(form.adminIosUrl || "").trim(),
        },
        ...sf,
        heroSlides: heroResult.value,
        heroSlidesMid1: heroMid1Result.value,
        heroSlidesMid2: heroMid2Result.value,
        heroSlidesMid3: heroMid3Result.value,
        categoryProductBanners: catBannersResult.value,
        testimonials: testimonialsResult.value,
        trustBadges: trustResult.value,
        storefrontPopups: popupResult.value,
        frequentlySearched: frequentResult.value,
        homepageEdits: editsResult.value,
        featuredProductIds: splitIds(sf.featuredProductIds),
        bestDealsProductIds: splitIds(sf.bestDealsProductIds),
        newArrivalsProductIds: splitIds(sf.newArrivalsProductIds),
        ...gw
      });
      invalidateAdminAppLinksCache();
      toast.success("Settings saved successfully");
    } catch (err) {
      const msg = err?.response?.data?.error || err?.message || "Failed to save settings";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const TabButton = ({ id, label, icon: Icon }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex items-center gap-2 px-6 py-3 border-b-2 transition-all font-medium text-sm ${
        activeTab === id 
          ? "border-crm-primary text-crm-primary bg-crm-primary-dim" 
          : "border-transparent text-crm-text font-semibold hover:text-crm-text-bright hover:bg-crm-bg-hover"
      }`}
    >
      <Icon size={16} />
      {label}
    </button>
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-bg-hover text-crm-text-dim">
            <FiSettings size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright tracking-tight">Global Configurations</h2>
            <p className="text-crm-text-dim text-sm">System-wide settings, storefront content, and API gateways</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadSettings} className="crm-btn" disabled={loading}>
            <FiRefreshCw className={loading ? "animate-spin" : ""} />
          </button>
          <button 
            onClick={handleSave} 
            disabled={!canEdit || saving || loading}
            className="crm-btn crm-btn-primary"
          >
            <FiSave /> {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>

      {!canEdit && !loading && (
        <div className="crm-card text-sm text-crm-text-dim border-crm-warning/30 bg-crm-warning-dim/20">
          You have view-only access to global settings. Contact an Admin to save changes.
        </div>
      )}

      <div className="crm-card p-0 overflow-hidden border-b-0 rounded-b-none flex flex-wrap">
        {TABS.map(({ key, ...tabProps }) => <TabButton key={key} {...tabProps} id={key} />)}
      </div>

      <div className="crm-card rounded-t-none border-t-0 p-8 min-h-[600px]">
        {loading ? (
          <div className="flex items-center justify-center h-96">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-crm-primary"></div>
          </div>
        ) : (
          <form className="space-y-10 animate-fade-in">
            {activeTab === "general" && (
              <div className="space-y-10">
                {/* Logo Upload */}
                <div className="space-y-4">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiImage /> Brand Logos
                  </h3>
                  <p className="text-xs text-crm-text-dim">Upload or drag & drop your logo images. These appear across the storefront header, footer, emails, and invoices.</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {[
                      {key: "logoLightUrl", label: "Light Theme Logo", desc: "Shown on light backgrounds (header)", bg: "bg-crm-bg", textColor: "text-crm-text-muted"},
                      {key: "logoDarkUrl", label: "Dark Theme Logo", desc: "Shown on dark backgrounds (header + footer)", bg: "bg-crm-text-bright", textColor: "text-crm-bg-alt"}
                    ].map(({key, label, desc, bg, textColor}) => (
                      <div key={key} className="space-y-3">
                        <div>
                          <label className="text-xs font-bold text-crm-text-dim uppercase">{label}</label>
                          <p className="text-2xs text-crm-text-muted mt-0.5">{desc}</p>
                        </div>
                        <div
                          className={`${bg} rounded-xl p-6 flex flex-col items-center justify-center min-h-[120px] border-2 border-dashed border-crm-border hover:border-crm-primary/50 transition-colors cursor-pointer relative group`}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onDrop={async (e) => {
                            e.preventDefault(); e.stopPropagation();
                            const file = e.dataTransfer.files?.[0];
                            if (!file || !file.type.startsWith("image/")) return;
                            setLogoUploading(key);
                            try {
                              const res = await adminApi.uploadMedia(file, "logos");
                              const url = res?.url || res?.secure_url || res?.data?.url;
                              if (url) setForm(f => ({...f, [key]: url}));
                              toast.success(`${label} uploaded`);
                            } catch { toast.error("Upload failed"); }
                            finally { setLogoUploading(null); }
                          }}
                          onClick={() => document.getElementById(`logo-input-${key}`)?.click()}
                        >
                          {logoUploading === key && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-xl z-10">
                              <FiRefreshCw className="animate-spin text-white" size={24} />
                            </div>
                          )}
                          {form[key] ? (
                            <img src={form[key]} alt={label} className="h-16 w-auto object-contain max-w-full" />
                          ) : (
                            <div className="text-center">
                              <FiImage className={`mx-auto mb-2 ${textColor}`} size={28} />
                              <span className={`text-xs ${textColor}`}>Click or drag image here</span>
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            className="crm-input flex-1 text-xs font-mono"
                            value={form[key]}
                            onChange={e => setForm({...form, [key]: e.target.value})}
                            placeholder="https://res.cloudinary.com/..."
                          />
                          <input id={`logo-input-${key}`} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setLogoUploading(key);
                            try {
                              const res = await adminApi.uploadMedia(file, "logos");
                              const url = res?.url || res?.secure_url || res?.data?.url;
                              if (url) setForm(f => ({...f, [key]: url}));
                              toast.success(`${label} uploaded`);
                            } catch { toast.error("Upload failed"); }
                            finally { setLogoUploading(null); e.target.value = ""; }
                          }} />
                          {form[key] && (
                            <button type="button" onClick={() => setForm(f => ({...f, [key]: ""}))} className="crm-btn text-xs text-red-400 hover:text-red-300" title="Remove logo">
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiMail /> Contact Details
                  </h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Support Email</label>
                      <input className="crm-input" value={form.supportEmail} onChange={e => setForm({...form, supportEmail: e.target.value})} placeholder="support@bloomingbuy.shop" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Support Phone</label>
                      <input className="crm-input" value={form.supportPhone} onChange={e => setForm({...form, supportPhone: e.target.value})} placeholder="+880 1XXX-XXXXXX" />
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiFacebook /> Social Presence
                  </h3>
                  <div className="space-y-4">
                    <div className="relative">
                      <FiFacebook className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
                      <input className="crm-input pl-10" value={form.facebookUrl} onChange={e => setForm({...form, facebookUrl: e.target.value})} placeholder="Facebook Page URL" disabled={!canEdit} />
                    </div>
                    <div className="relative">
                      <FiAward className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
                      <input className="crm-input pl-10" value={form.twitterUrl} onChange={e => setForm({...form, twitterUrl: e.target.value})} placeholder="Twitter / X Profile URL" disabled={!canEdit} />
                    </div>
                    <div className="relative">
                      <FiInstagram className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
                      <input className="crm-input pl-10" value={form.instagramUrl} onChange={e => setForm({...form, instagramUrl: e.target.value})} placeholder="Instagram Profile" disabled={!canEdit} />
                    </div>
                    <div className="relative">
                      <FiYoutube className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" />
                      <input className="crm-input pl-10" value={form.youtubeUrl} onChange={e => setForm({...form, youtubeUrl: e.target.value})} placeholder="YouTube Channel" disabled={!canEdit} />
                    </div>
                  </div>
                </div>
              </div>

                {/* Mobile App Download Links (Storefront & Admin CRM — APK / Play Store / App Store) */}
                <div className="rounded-xl border border-crm-border bg-crm-bg p-5 space-y-5">
                  <div>
                    <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                      <FiSmartphone className="text-crm-primary" /> Mobile App Download Links (APK / Play Store / App Store)
                    </h3>
                    <p className="text-xs text-crm-text-dim mt-2">
                      Update direct APK links or switch to official Google Play / Apple App Store URLs anytime. Changes sync automatically across the Storefront footer, Admin CRM login &amp; profile popup, and both apps&apos; in-app updater.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Storefront App Links */}
                    <div className="space-y-3 rounded-xl border border-crm-border bg-crm-bg-alt/60 p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-crm-primary">
                        Storefront Customer App
                      </p>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-crm-text-dim uppercase">
                          Android (Google Play / APK URL)
                        </label>
                        <input
                          className="crm-input text-xs font-mono"
                          value={form.storefrontAndroidUrl}
                          onChange={(e) => setForm({ ...form, storefrontAndroidUrl: e.target.value })}
                          placeholder="https://bloomingbuy.shop/downloads/blooming_buy.v1.0.0.apk"
                          disabled={!canEdit}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-crm-text-dim uppercase">
                          iOS (App Store URL — leave blank until live)
                        </label>
                        <input
                          className="crm-input text-xs font-mono"
                          value={form.storefrontIosUrl}
                          onChange={(e) => setForm({ ...form, storefrontIosUrl: e.target.value })}
                          placeholder="https://apps.apple.com/app/..."
                          disabled={!canEdit}
                        />
                      </div>
                    </div>

                    {/* Admin CRM App Links */}
                    <div className="space-y-3 rounded-xl border border-crm-border bg-crm-bg-alt/60 p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-crm-primary">
                        Admin CRM Staff App
                      </p>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-crm-text-dim uppercase">
                          Android (Google Play / APK URL)
                        </label>
                        <input
                          className="crm-input text-xs font-mono"
                          value={form.adminAndroidUrl}
                          onChange={(e) => setForm({ ...form, adminAndroidUrl: e.target.value })}
                          placeholder="https://bloomingbuy.shop/downloads/blooming_buy_admin.v1.0.0.apk"
                          disabled={!canEdit}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-crm-text-dim uppercase">
                          iOS (App Store URL — leave blank until live)
                        </label>
                        <input
                          className="crm-input text-xs font-mono"
                          value={form.adminIosUrl}
                          onChange={(e) => setForm({ ...form, adminIosUrl: e.target.value })}
                          placeholder="https://apps.apple.com/app/..."
                          disabled={!canEdit}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Storefront Product Reviews & Ratings Visibility Toggle */}
                <div className="rounded-xl border border-crm-border bg-crm-bg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <FiStar className="text-amber-500" />
                      <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-wider">
                        Show Product Reviews &amp; Ratings on Storefront
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          form.showProductReviews
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-slate-500/15 text-crm-text-dim"
                        }`}
                      >
                        {form.showProductReviews ? "VISIBLE" : "HIDDEN"}
                      </span>
                    </div>
                    <p className="text-xs text-crm-text-dim max-w-2xl">
                      Controls product star ratings, review counts, review tabs, and review filters across Product Pages, Product Cards, Landing Pages, Flash Sales, and Ads Pages (Web &amp; Mobile). Keep OFF while products have 0 reviews; flip ON anytime and click Save Changes.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(form.showProductReviews)}
                    disabled={!canEdit}
                    onClick={() => setForm((f) => ({ ...f, showProductReviews: !f.showProductReviews }))}
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                      form.showProductReviews ? "bg-emerald-600" : "bg-crm-border-strong"
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${
                        form.showProductReviews ? "translate-x-7" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Storefront Randomized Order Count Social-Proof Toggle */}
                <div className="rounded-xl border border-crm-border bg-crm-bg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FiZap className="text-amber-500" />
                      <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-wider">
                        Storefront Social Proof (Order Counts &amp; Ratings/Reviews)
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          form.useDisplayOrderBoost
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-emerald-500/15 text-emerald-600"
                        }`}
                      >
                        {form.useDisplayOrderBoost ? "RANDOMIZED SOCIAL PROOF" : "REAL ACTUAL DATA"}
                      </span>
                    </div>
                    <p className="text-xs text-crm-text-dim max-w-2xl">
                      When ON, every storefront product card, product page &amp; landing page (Web &amp; Mobile) shows consistent, organic social-proof order counts (48–279 + actual sales) and star ratings/review counts (4.6–5.0 ★, 19–168 + real reviews). Turn OFF anytime and click Save Changes to immediately switch to real database orders and reviews. Admin CRM analytics &amp; P&amp;L always show real numbers.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(form.useDisplayOrderBoost)}
                    disabled={!canEdit}
                    onClick={() => setForm((f) => ({ ...f, useDisplayOrderBoost: !f.useDisplayOrderBoost }))}
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                      form.useDisplayOrderBoost ? "bg-amber-500" : "bg-crm-border-strong"
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform ${
                        form.useDisplayOrderBoost ? "translate-x-7" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Webhook URLs (read-only info) */}
                <div className="space-y-4">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiZap /> Courier Webhook URLs
                  </h3>
                  <p className="text-xs text-crm-text-dim">Register these URLs with each courier provider to receive delivery status updates.</p>
                  <div className="space-y-3">
                    {[
                      {label: "Paperfly", url: `${webhookBase}/api/webhooks/paperfly`},
                      {label: "Pathao", url: `${webhookBase}/api/webhooks/pathao`},
                      {label: "Steadfast", url: `${webhookBase}/api/webhooks/steadfast`}
                    ].map(w => (
                      <div key={w.label} className="flex items-center gap-3">
                        <span className="text-xs font-bold text-crm-text-dim w-20">{w.label}</span>
                        <code className="crm-input flex-1 text-xs font-mono bg-crm-bg select-all cursor-text">{w.url}</code>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "content" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap pb-1">
                  <p className="text-xs text-crm-text-dim">
                    Click any section to expand and edit. Manage Trust Badges directly from the sidebar menu.
                  </p>
                  <button
                    type="button"
                    onClick={toggleAllContentSections}
                    className="crm-btn crm-btn-secondary text-xs min-h-[36px]"
                  >
                    {allContentOpen ? "Collapse all" : "Expand all"}
                  </button>
                </div>

                <CollapsibleContentCard
                  id="heroSlides"
                  title="Hero Slides #1 — Top of Homepage"
                  subtitle="Main top homepage hero banner slides (identical frame on Desktop & Phone)"
                  icon={FiImage}
                  count={countJsonItems(sf.heroSlidesJson)}
                  isOpen={openContentSections.heroSlides}
                  onToggle={toggleContentSection}
                >
                  <HeroSlidesRowEditor
                    jsonString={sf.heroSlidesJson}
                    onJsonChange={next => setSf({...sf, heroSlidesJson: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="heroSlidesMid1"
                  title="Hero Slides #2 — After Featured Products"
                  subtitle="Dedicated hero banner section placed between Featured Products & Best Rated"
                  icon={FiImage}
                  count={countJsonItems(sf.heroSlidesMid1Json)}
                  isOpen={openContentSections.heroSlidesMid1}
                  onToggle={toggleContentSection}
                >
                  <HeroSlidesRowEditor
                    jsonString={sf.heroSlidesMid1Json}
                    onJsonChange={next => setSf({...sf, heroSlidesMid1Json: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="heroSlidesMid2"
                  title="Hero Slides #3 — After Best Rated"
                  subtitle="Dedicated hero banner section placed between Best Rated & Top Trending"
                  icon={FiImage}
                  count={countJsonItems(sf.heroSlidesMid2Json)}
                  isOpen={openContentSections.heroSlidesMid2}
                  onToggle={toggleContentSection}
                >
                  <HeroSlidesRowEditor
                    jsonString={sf.heroSlidesMid2Json}
                    onJsonChange={next => setSf({...sf, heroSlidesMid2Json: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="heroSlidesMid3"
                  title="Hero Slides #4 — After Top Trending"
                  subtitle="Dedicated hero banner section placed between Top Trending & Shop by Trust"
                  icon={FiImage}
                  count={countJsonItems(sf.heroSlidesMid3Json)}
                  isOpen={openContentSections.heroSlidesMid3}
                  onToggle={toggleContentSection}
                >
                  <HeroSlidesRowEditor
                    jsonString={sf.heroSlidesMid3Json}
                    onJsonChange={next => setSf({...sf, heroSlidesMid3Json: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="categoryProductBanners"
                  title="Category & Subcategory Product-Page Banners"
                  subtitle="Auto-sliding banners shown at the top of product pages based on each product's category/subcategory"
                  icon={FiLayout}
                  count={countJsonItems(sf.categoryProductBannersJson)}
                  isOpen={openContentSections.categoryProductBanners}
                  onToggle={toggleContentSection}
                >
                  <CategoryProductBannersEditor
                    jsonString={sf.categoryProductBannersJson}
                    onJsonChange={next => setSf({...sf, categoryProductBannersJson: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="testimonials"
                  title="Customer Testimonials"
                  subtitle="Verified buyer reviews shown before the storefront footer"
                  icon={FiStar}
                  count={countJsonItems(sf.testimonialsJson)}
                  isOpen={openContentSections.testimonials}
                  onToggle={toggleContentSection}
                >
                  <TestimonialsRowEditor
                    jsonString={sf.testimonialsJson}
                    onJsonChange={next => setSf({...sf, testimonialsJson: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="popups"
                  title="Welcome Popups"
                  subtitle="Promotional and first-visit storefront popups"
                  icon={FiBell}
                  count={countJsonItems(sf.popupsJson)}
                  isOpen={openContentSections.popups}
                  onToggle={toggleContentSection}
                >
                  <WelcomePopupsRowEditor
                    jsonString={sf.popupsJson}
                    onJsonChange={next => setSf({...sf, popupsJson: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>

                <CollapsibleContentCard
                  id="frequentlySearched"
                  title="Frequently Searched"
                  subtitle="Quick search chips below the storefront hero"
                  icon={FiSearch}
                  count={countJsonItems(sf.frequentJson)}
                  isOpen={openContentSections.frequentlySearched}
                  onToggle={toggleContentSection}
                >
                  <FrequentlySearchedRowEditor
                    jsonString={sf.frequentJson}
                    onJsonChange={next => setSf({...sf, frequentJson: next})}
                    disabled={!canEdit}
                  />
                </CollapsibleContentCard>
              </div>
            )}

            {activeTab === "products" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2">Curated Lists</h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Featured Products (IDs)</label>
                      <textarea className="crm-input min-h-[80px]" value={sf.featuredProductIds} onChange={e => setSf({...sf, featuredProductIds: e.target.value})} placeholder="65e..., 65f..." />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Best Deals (IDs)</label>
                      <textarea className="crm-input min-h-[80px]" value={sf.bestDealsProductIds} onChange={e => setSf({...sf, bestDealsProductIds: e.target.value})} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">New Arrivals (IDs)</label>
                      <textarea className="crm-input min-h-[80px]" value={sf.newArrivalsProductIds} onChange={e => setSf({...sf, newArrivalsProductIds: e.target.value})} disabled={!canEdit} placeholder="65e..., 65f..." />
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2">Animation Settings</h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase flex items-center gap-2"><FiClock /> Banner Rotation (ms)</label>
                      <input type="number" step="500" className="crm-input" value={sf.defaultBannerRotationMs} onChange={e => setSf({...sf, defaultBannerRotationMs: Number(e.target.value)})} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase flex items-center gap-2"><FiClock /> Testimonial Delay (ms)</label>
                      <input type="number" step="500" className="crm-input" value={sf.testimonialCarouselMs} onChange={e => setSf({...sf, testimonialCarouselMs: Number(e.target.value)})} />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "gateways" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiCreditCard /> Payment Gateway (SSLCommerz)
                  </h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Store ID</label>
                      <input className="crm-input font-mono text-xs" value={gw.sslcommerzStoreId} onChange={e => setGw({...gw, sslcommerzStoreId: e.target.value})} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Store Password</label>
                      <input type="password" title="Secure entry" className="crm-input font-mono text-xs" value={gw.sslcommerzStorePassword} onChange={e => setGw({...gw, sslcommerzStorePassword: e.target.value})} />
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  <h3 className="text-sm font-black text-crm-text-bright uppercase tracking-widest border-b border-crm-border pb-2 flex items-center gap-2">
                    <FiTruck /> Courier Integrations
                  </h3>
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Pathao Client ID</label>
                      <input className="crm-input font-mono text-xs" value={gw.pathaoClientId} onChange={e => setGw({...gw, pathaoClientId: e.target.value})} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Pathao Client Secret</label>
                      <input type="password" title="Secure entry" className="crm-input font-mono text-xs" value={gw.pathaoClientSecret} onChange={e => setGw({...gw, pathaoClientSecret: e.target.value})} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">Steadfast API Key</label>
                      <input type="password" title="Secure entry" className="crm-input font-mono text-xs" value={gw.steadfastApiKey} onChange={e => setGw({...gw, steadfastApiKey: e.target.value})} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-crm-text-dim uppercase">RedX API Key</label>
                      <input type="password" title="Secure entry" className="crm-input font-mono text-xs" value={gw.redxApiKey} onChange={e => setGw({...gw, redxApiKey: e.target.value})} disabled={!canEdit} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}