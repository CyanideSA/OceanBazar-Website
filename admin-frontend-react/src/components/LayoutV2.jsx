import React, { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  FiHome, FiBox, FiFolder, FiFilePlus, FiTruck, 
  FiUsers, FiCreditCard, FiCornerUpLeft, FiAlertCircle, 
  FiMessageSquare, FiTag, FiBarChart2, FiBriefcase, 
  FiBell, FiShield, FiSettings, FiMenu, FiX, FiChevronLeft, 
  FiChevronRight, FiSearch, FiVolume2, FiVolumeX, FiLogOut,
  FiActivity, FiStar, FiFileText, FiHelpCircle, FiImage,
  FiChevronDown, FiCommand, FiClock, FiCheck, FiSun, FiMoon, FiLock,
  FiMail, FiTrendingUp, FiZap, FiTarget, FiCpu, FiLink, FiAward, FiBookOpen, FiEdit2, FiUser
} from "react-icons/fi";
import { getAccessibleModules } from "../auth/permissionMatrix";
import { adminApi } from "../lib/api";
import AdminProfileAvatar from "./AdminProfileAvatar";
import AdminAccountModal from "./AdminAccountModal";

/* ─── NAV definition ─── */
const NAV_GROUPS = [
  { title: "Overview", items: [
    { key: "dashboard", label: "Dashboard", icon: FiHome },
    { key: "analytics", label: "Analytics", icon: FiBarChart2 },
    { key: "abTests", label: "A/B Tests", icon: FiActivity },
  ]},
  { title: "Catalog", items: [
    { key: "products", label: "Products", icon: FiBox, badgeKey: "products" },
    { key: "catalog", label: "Explorer", icon: FiFolder },
    { key: "brands", label: "Brands", icon: FiAward },
    { key: "tags", label: "Tags", icon: FiTag },
    { key: "trustBadges", label: "Trust Badges", icon: FiShield },
    { key: "blog", label: "Blooming Blog", icon: FiBookOpen },
    { key: "searchAnalytics", label: "Search Analytics", icon: FiSearch },
  ]},
  { title: "Commerce", items: [
    { key: "orders", label: "Orders", icon: FiFileText, badgeKey: "orders" },
    { key: "orderOps", label: "Order Pipeline & Fraud", icon: FiZap },
    { key: "incompleteOrders", label: "Incomplete Orders", icon: FiClock },
    { key: "delivery", label: "Delivery", icon: FiTruck },
    { key: "returns", label: "Returns", icon: FiCornerUpLeft },
    { key: "payments", label: "Payments", icon: FiCreditCard },
    { key: "financeVat", label: "Finance & VAT", icon: FiBarChart2 },
    { key: "netPnl", label: "Net P&L & Expenses", icon: FiTrendingUp },
    { key: "stockForecast", label: "Predictive Stock", icon: FiBox },
    { key: "coupons", label: "Coupons", icon: FiTag },
    { key: "obPoints", label: "Bloom Points", icon: FiStar },
    { key: "flashSales", label: "Flash Sales", icon: FiActivity },
  ]},
  { title: "Customers", items: [
    { key: "customers", label: "Customers", icon: FiUsers },
    { key: "reviews", label: "Reviews", icon: FiStar },
    { key: "qa", label: "Product Q&A", icon: FiHelpCircle },
    { key: "disputes", label: "Disputes", icon: FiAlertCircle },
  ]},
  { title: "Communications", items: [
    { key: "chat", label: "Live Chat", icon: FiMessageSquare, badgeKey: "messages" },
    { key: "tickets", label: "Tickets", icon: FiHelpCircle },
    { key: "clientErrors", label: "Client Errors", icon: FiAlertCircle },
    { key: "email", label: "Email (Brevo SMTP)", icon: FiMail },
    { key: "meta", label: "Meta Suite", icon: FiImage },
    { key: "integrations", label: "Integrations", icon: FiLink },
    { key: "customerTimeline", label: "Customer Timeline", icon: FiUsers },
    { key: "notifications", label: "Alerts", icon: FiBell },
    { key: "engagement", label: "Engagement", icon: FiImage },
  ]},
  { title: "Intelligence", items: [
    { key: "landingPages", label: "Landing Pages (/lp)", icon: FiFilePlus },
    { key: "adsPages", label: "Ads Pages (/ads)", icon: FiTarget },
    { key: "crmIntelligence", label: "CRM Intelligence", icon: FiCpu },
    { key: "analyticsAi", label: "AI Analytics", icon: FiTrendingUp },
    { key: "aiMarketing", label: "AI Marketing", icon: FiZap },
    { key: "advertising", label: "Advertising", icon: FiTarget },
    { key: "seo", label: "SEO Center", icon: FiTarget },
  ]},
  { title: "Business", items: [
    { key: "applications", label: "Applications", icon: FiBriefcase },
  ]},
  { title: "Admin", items: [
    { key: "growthOps", label: "Telegram, SMS & Fraud", icon: FiBell },
    { key: "adminUsers", label: "Team", icon: FiShield },
    { key: "pendingApprovals", label: "Verification", icon: FiCheck },
    { key: "rolePermissions", label: "Permissions", icon: FiShield },
    { key: "audit", label: "Audit Logs", icon: FiActivity },
    { key: "security", label: "Security Center", icon: FiLock },
    { key: "settings", label: "Settings", icon: FiSettings },
    { key: "helpGuide", label: "Help Guide", icon: FiHelpCircle },
  ]},
];

const MOBILE_TABS = [
  { key: "dashboard", label: "Home", icon: FiHome },
  { key: "products", label: "Products", icon: FiBox },
  { key: "catalog", label: "Explorer", icon: FiFolder },
  { key: "orders", label: "Orders", icon: FiFileText },
];

function BrandLockup({ compact = false }) {
  if (compact) {
    return (
      <img
        src="/brand/favicon.png"
        alt="Blooming Buy"
        className="h-9 w-9 rounded-xl bg-[#FAF8F4] object-cover ring-1 ring-[#E6C27A]/80"
      />
    );
  }
  return (
    <span className="inline-flex items-center rounded-2xl bg-[#FAF8F4] px-2 py-1 ring-1 ring-[#E6C27A]/70">
      <img
        src="/brand/blooming-buy-logo-960.png?v=bb2"
        alt="Blooming Buy"
        className="h-9 w-auto max-w-[158px] object-contain"
      />
    </span>
  );
}

/* ─── Notification Dropdown ─── */
function NotificationDropdown({ isOpen, onClose, onNavigate, containerRef }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    adminApi.notifications({ limit: 8 }).then(res => {
      if (cancelled) return;
      setItems(Array.isArray(res) ? res : res?.notifications || res?.content || []);
    }).catch(() => {}).finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div ref={containerRef} className="absolute right-0 top-full mt-2 w-80 max-h-[420px] rounded-lg border border-crm-border bg-crm-bg-alt shadow-xl z-50 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-crm-border">
        <h4 className="text-sm font-bold text-crm-text-bright">Notifications</h4>
        <button onClick={() => { onNavigate("notifications"); onClose(); }} className="text-xs text-crm-primary hover:underline font-medium">View All</button>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {loading ? (
          <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-crm-primary"></div></div>
        ) : items.length === 0 ? (
          <div className="py-8 text-center text-crm-text-dim text-sm">No notifications</div>
        ) : (
          items.map((n, i) => (
            <div key={n.id || i} className={`px-4 py-3 border-b border-crm-border/50 hover:bg-crm-bg-hover transition-colors cursor-pointer ${!n.readStatus ? "bg-crm-primary-dim/30" : ""}`}>
              <div className="flex items-start gap-2.5">
                <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${!n.readStatus ? "bg-crm-primary" : "bg-crm-bg-hover"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-crm-text-bright truncate">{n.title || "Notification"}</p>
                  <p className="text-[11px] text-crm-text-dim line-clamp-2 mt-0.5">{n.message}</p>
                  <p className="text-[10px] text-crm-text-muted mt-1">{n.createdAt ? new Date(n.createdAt).toLocaleString() : ""}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ─── Command Palette ─── */
function CommandPalette({ isOpen, onClose, onSelect, allItems }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const results = useMemo(() => {
    if (!query.trim()) return allItems.slice(0, 10);
    const q = query.toLowerCase();
    return allItems.filter(i => i.label.toLowerCase().includes(q) || i.key.toLowerCase().includes(q));
  }, [query, allItems]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.15 }}
        className="relative w-full max-w-lg rounded-xl border border-crm-border bg-crm-bg-alt shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-crm-border bg-crm-bg-alt">
          <FiSearch size={18} className="text-crm-primary shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && results.length > 0) {
                onSelect(results[0].key);
              }
            }}
            placeholder="Search pages, commands…"
            className="flex-1 bg-transparent text-sm font-semibold text-crm-text-bright placeholder:text-crm-text-dim outline-none"
          />
          <kbd className="text-[10px] bg-crm-bg-hover px-1.5 py-0.5 rounded border border-crm-border text-crm-text font-mono font-bold">ESC</kbd>
        </div>
        <div className="max-h-[320px] overflow-y-auto custom-scrollbar py-1">
          {results.length === 0 ? (
            <div className="py-6 text-center text-crm-text-dim text-sm">No results found</div>
          ) : (
            results.map(item => (
              <button
                key={item.key}
                onClick={() => onSelect(item.key)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-crm-bg-hover transition-colors"
              >
                <item.icon size={16} className="text-crm-primary shrink-0" />
                <span className="text-sm text-crm-text-bright font-semibold">{item.label}</span>
                <span className="ml-auto text-[10px] text-crm-text-dim font-semibold">Navigate</span>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}

/* ─── Main Layout ─── */
const CONN_STATE_DOT = {
  IDLE:         'bg-crm-text-muted',
  CONNECTING:   'bg-crm-warning animate-pulse',
  CONNECTED:    'bg-crm-success',
  DISCONNECTED: 'bg-crm-warning animate-pulse',
  RECONNECTING: 'bg-crm-warning animate-pulse',
  FAILED:       'bg-crm-danger',
};

export default function Layout({
  active, onSelect, admin, onLogout, onAdminUpdate,
  adminUnreadCount = 0, liveCounters = {},
  liveConnected = false, wsConnected = false,
  connMeta = null,
  soundEnabled = true, onToggleSound,
  theme = "light", onToggleTheme,
  children
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const notifRef = useRef(null);

  const accessibleNavKeys = useMemo(() => new Set(getAccessibleModules(admin?.role)), [admin?.role]);

  const visibleGroups = useMemo(() => {
    return NAV_GROUPS.map(g => ({ ...g, items: g.items.filter(i => accessibleNavKeys.has(i.key)) })).filter(g => g.items.length > 0);
  }, [accessibleNavKeys]);

  const allNavItems = useMemo(() => {
    const items = [];
    NAV_GROUPS.forEach(g => g.items.forEach(i => { if (accessibleNavKeys.has(i.key)) items.push(i); }));
    return items;
  }, [accessibleNavKeys]);

  const onSelectAndClose = useCallback((key) => {
    onSelect(key);
    setMobileNavOpen(false);
    setCmdOpen(false);
  }, [onSelect]);

  const currentModuleLabel = useMemo(() => {
    for (const g of NAV_GROUPS) { const i = g.items.find(x => x.key === active); if (i) return i.label; }
    return active.charAt(0).toUpperCase() + active.slice(1);
  }, [active]);

  const displayCount = v => (v == null ? "0" : Number(v));

  // Click outside to close notif dropdown
  useEffect(() => {
    const h = e => { if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Ctrl+K command palette
  useEffect(() => {
    const h = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); setCmdOpen(true); }
      if (e.key === "Escape") { setCmdOpen(false); setNotifOpen(false); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <div className="crm-shell">
      {/* ── Desktop Sidebar ── */}
      <motion.aside
        className={`crm-sidebar hidden lg:flex ${collapsed ? "collapsed" : ""}`}
        initial={false}
        animate={{ width: collapsed ? "var(--crm-sidebar-collapsed)" : "var(--crm-sidebar-width)" }}
      >
        <div className={`flex p-3 mb-1 ${collapsed ? "flex-col items-center gap-2" : "items-center justify-between"}`}>
          <BrandLockup compact={collapsed} />
          <button type="button" onClick={() => setCollapsed(!collapsed)} className="p-1.5 rounded-xl hover:bg-crm-bg-hover text-crm-primary hover:text-crm-primary-hover transition-colors" title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <FiChevronRight size={18} /> : <FiChevronLeft size={18} />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-3 mb-3">
            <button onClick={() => setCmdOpen(true)} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-crm-text font-semibold text-xs bg-crm-bg hover:bg-crm-bg-hover transition-colors border border-crm-border shadow-sm">
              <FiSearch size={14} className="text-crm-primary" /><span className="flex-1 text-left">Quick find…</span>
              <kbd className="text-[10px] bg-crm-bg-hover px-1.5 py-0.5 rounded border border-crm-border font-mono font-bold text-crm-text">⌘K</kbd>
            </button>
          </div>
        )}

        <nav className="flex-1 px-3 space-y-5 custom-scrollbar overflow-y-auto pb-2">
          {visibleGroups.map((group, idx) => (
            <div key={idx} className="space-y-0.5">
              {!collapsed && <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-crm-text-dim mb-1.5">{group.title}</p>}
              {group.items.map(item => {
                const isActive = active === item.key;
                const badgeVal = item.badgeKey ? liveCounters[item.badgeKey] : null;
                return (
                  <button key={item.key} onClick={() => onSelectAndClose(item.key)} title={collapsed ? item.label : ""}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all relative font-semibold ${isActive ? "bg-crm-primary text-white shadow-md shadow-crm-primary/25" : "text-crm-text-bright hover:bg-crm-bg-hover"}`}
                  >
                    <item.icon size={collapsed ? 22 : 16} className={`shrink-0 ${isActive ? "text-white" : "text-crm-primary"}`} />
                    {!collapsed && (
                      <>
                        <span className="text-sm font-semibold flex-1 text-left">{item.label}</span>
                        {badgeVal > 0 && (
                          <span className={`flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${isActive ? "bg-white/20 text-white" : "bg-crm-danger text-white"}`}>
                            {badgeVal > 99 ? "99+" : badgeVal}
                          </span>
                        )}
                      </>
                    )}
                    {collapsed && badgeVal > 0 && (
                      <span className="absolute top-0.5 right-0.5 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-crm-danger opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-crm-danger" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-crm-border mt-auto">
          <div className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5"}`}>
            <AdminProfileAvatar admin={admin} collapsed={collapsed} onUpdated={onAdminUpdate} />
            {!collapsed && (
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                title="Edit my account & username"
                className="flex-1 min-w-0 text-left rounded-lg px-1.5 py-1 hover:bg-crm-bg-hover transition-colors"
              >
                <p className="text-sm font-semibold truncate text-crm-text-bright">{admin?.name}</p>
                <p className="text-[10px] text-crm-text-dim truncate">
                  @{admin?.username || "account"} · <span className="uppercase tracking-wider">{admin?.roleLabel || admin?.role}</span>
                </p>
              </button>
            )}
            {!collapsed && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  className="p-1.5 rounded-md text-crm-primary hover:bg-crm-bg-hover transition-colors"
                  title="Edit my account & username"
                  aria-label="Edit my account & username"
                >
                  <FiEdit2 size={15} />
                </button>
                <button type="button" onClick={onLogout} className="p-1.5 rounded-md text-crm-text-dim hover:text-crm-danger hover:bg-crm-danger-dim transition-colors" title="Logout" aria-label="Logout">
                  <FiLogOut size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.aside>

      {/* ── Mobile Sidebar Overlay ── */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm" onClick={() => setMobileNavOpen(false)} />
            <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", damping: 30, stiffness: 350 }}
              className="fixed left-0 top-0 bottom-0 w-[280px] z-50 lg:hidden bg-crm-bg-alt border-r border-crm-border flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-4">
                <BrandLockup />
                <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close sidebar" className="p-1.5 text-crm-primary hover:text-crm-primary-hover"><FiX size={20} /></button>
              </div>
              <nav className="flex-1 px-3 space-y-5 overflow-y-auto pb-4">
                {visibleGroups.map((group, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-crm-text-dim mb-1.5">{group.title}</p>
                    {group.items.map(item => (
                      <button key={item.key} onClick={() => onSelectAndClose(item.key)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all font-semibold ${active === item.key ? "bg-crm-primary text-white" : "text-crm-text-bright hover:bg-crm-bg-hover"}`}
                      >
                        <item.icon size={18} className={`shrink-0 ${active === item.key ? "text-white" : "text-crm-primary"}`} /><span className="text-sm font-semibold">{item.label}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </nav>
              <div className="p-4 border-t border-crm-border">
                <div className="flex items-center gap-2.5">
                  <AdminProfileAvatar admin={admin} onUpdated={onAdminUpdate} />
                  <button
                    type="button"
                    onClick={() => { setMobileNavOpen(false); setAccountOpen(true); }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p className="text-sm font-semibold truncate text-crm-text-bright">{admin?.name}</p>
                    <p className="text-[10px] text-crm-text-dim truncate">@{admin?.username} · Edit Account</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMobileNavOpen(false); setAccountOpen(true); }}
                    className="p-1.5 text-crm-primary"
                    title="Edit My Account"
                    aria-label="Edit My Account"
                  >
                    <FiEdit2 size={16} />
                  </button>
                  <button type="button" onClick={onLogout} aria-label="Logout" title="Logout" className="p-1.5 text-crm-primary hover:text-crm-danger"><FiLogOut size={16} /></button>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Main Content ── */}
      <div className="crm-main">
        {/* Topbar */}
        <header className="crm-topbar">
          <div className="flex items-center gap-2.5 min-w-0">
            <button className="lg:hidden p-2 rounded-xl bg-crm-bg border border-crm-border text-crm-primary hover:bg-crm-bg-hover shrink-0" onClick={() => setMobileNavOpen(true)} aria-label="Open menu">
              <FiMenu size={20} />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="hidden sm:inline text-crm-text-dim font-semibold shrink-0">Blooming Buy</span>
              <FiChevronRight size={12} className="hidden sm:inline text-crm-primary shrink-0" />
              <span className="text-crm-text-bright font-extrabold truncate">{currentModuleLabel}</span>
            </div>
          </div>

          <div className="relative max-w-sm w-full mx-4 hidden md:block">
            <button onClick={() => setCmdOpen(true)} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-crm-border bg-crm-bg text-crm-text text-sm font-semibold hover:border-crm-primary/40 hover:bg-crm-bg-hover transition-colors shadow-sm">
              <FiSearch size={14} className="text-crm-primary" /><span className="flex-1 text-left text-xs">Search anything…</span>
              <kbd className="text-[10px] bg-crm-bg-hover px-1.5 py-0.5 rounded border border-crm-border font-mono font-bold text-crm-text">⌘K</kbd>
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Mobile Quick Search button */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="md:hidden p-2 rounded-xl text-crm-primary hover:bg-crm-bg-hover transition-colors"
              title="Quick Search"
              aria-label="Quick Search"
            >
              <FiSearch size={18} />
            </button>
            {/* Live counters - desktop only */}
            <div className="hidden xl:flex items-center gap-3 px-3 border-r border-crm-border mr-1">
              <div className="flex flex-col items-end">
                <span className="text-[9px] uppercase text-crm-text-dim leading-none mb-0.5 font-semibold tracking-wider">Orders</span>
                <span className="text-sm font-bold text-crm-success tabular-nums">{displayCount(liveCounters?.orders)}</span>
              </div>
              <div className="flex flex-col items-end">
                <span className="text-[9px] uppercase text-crm-text-dim leading-none mb-0.5 font-semibold tracking-wider">Customers</span>
                <span className="text-sm font-bold text-crm-primary tabular-nums">{displayCount(liveCounters?.customers)}</span>
              </div>
            </div>

            {/* Quick My Account button in Topbar (visible to ALL members) */}
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              className="p-2 rounded-lg text-crm-primary hover:bg-crm-bg-hover hover:text-crm-primary-hover transition-colors"
              title="My Account & Username"
              aria-label="My Account & Username"
            >
              <FiUser size={18} />
            </button>

            {/* Sound toggle */}
            <button type="button" onClick={onToggleSound}
              className={`p-2 rounded-lg transition-colors ${soundEnabled ? "text-crm-primary bg-crm-primary-dim" : "text-crm-text-dim hover:bg-crm-bg-hover"}`}
              title={soundEnabled ? "Mute" : "Unmute"}
              aria-label={soundEnabled ? "Mute alert sound" : "Unmute alert sound"}
            >
              {soundEnabled ? <FiVolume2 size={18} /> : <FiVolumeX size={18} />}
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleTheme?.();
              }}
              className="p-2 rounded-lg text-crm-primary hover:bg-crm-bg-hover hover:text-crm-primary-hover transition-colors"
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
            </button>

            {/* Notification bell + dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen(o => !o)}
                aria-label="Notifications"
                title="Notifications"
                aria-expanded={notifOpen}
                className="p-2 rounded-lg text-crm-primary hover:bg-crm-bg-hover hover:text-crm-primary-hover transition-colors relative"
              >
                <FiBell size={18} />
                {adminUnreadCount > 0 && (
                  <span className="absolute top-1 right-1 h-4 min-w-[1rem] px-1 bg-crm-danger text-[10px] font-bold text-white rounded-full flex items-center justify-center">
                    {adminUnreadCount > 99 ? "99+" : adminUnreadCount}
                  </span>
                )}
              </button>
              <NotificationDropdown isOpen={notifOpen} onClose={() => setNotifOpen(false)} onNavigate={onSelectAndClose} containerRef={notifRef} />
            </div>

            {/* Connection status */}
            <div className="hidden sm:flex flex-col items-end gap-0.5 ml-1" title={
              connMeta
                ? `SSE: ${connMeta.state}${connMeta.retries > 0 ? ` (retry ${connMeta.retries})` : ''} | WS: ${wsConnected ? 'connected' : 'disconnected'}`
                : undefined
            }>
              <div className="flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${connMeta ? (CONN_STATE_DOT[connMeta.state] ?? 'bg-crm-text-muted') : liveConnected ? 'bg-crm-success' : 'bg-crm-warning animate-pulse'}`} />
                <span className="text-[9px] font-semibold text-crm-text-dim uppercase tracking-tight">SSE</span>
              </div>
              <div className="flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-crm-success" : "bg-crm-danger animate-pulse"}`} />
                <span className="text-[9px] font-semibold text-crm-text-dim uppercase tracking-tight">WS</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="crm-content custom-scrollbar">
          <AnimatePresence mode="wait">
            <motion.div key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Tabs */}
        <nav className="lg:hidden flex items-center justify-around border-t border-crm-border bg-crm-bg-alt/95 backdrop-blur-md px-1.5 py-1.5 shrink-0 shadow-[0_-8px_24px_-12px_rgba(75,0,75,0.18)]" style={{ paddingBottom: "max(0.35rem, env(safe-area-inset-bottom))" }}>
          {MOBILE_TABS.map(tab => {
            const isActive = active === tab.key;
            const badgeVal = tab.key === "orders" ? liveCounters.orders : tab.key === "chat" ? liveCounters.messages : tab.key === "notifications" ? adminUnreadCount : 0;
            return (
              <button key={tab.key} onClick={() => onSelect(tab.key)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all relative font-bold ${isActive ? "bg-crm-primary text-white shadow-sm" : "text-crm-text-bright hover:bg-crm-bg-hover"}`}
              >
                <tab.icon size={19} className={isActive ? "text-white" : "text-crm-primary"} />
                <span className="text-[10px] font-bold">{tab.label}</span>
                {badgeVal > 0 && (
                  <span className="absolute -top-0.5 right-0.5 h-4 min-w-[1rem] px-1 bg-crm-danger text-[9px] font-bold text-white rounded-full flex items-center justify-center">{badgeVal > 99 ? "99+" : badgeVal}</span>
                )}
              </button>
            );
          })}
          <button onClick={() => setMobileNavOpen(true)} className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-crm-text-bright hover:bg-crm-bg-hover relative">
            <FiMenu size={19} className="text-crm-primary" /><span className="text-[10px] font-bold">More</span>
            {adminUnreadCount > 0 && (
              <span className="absolute -top-0.5 right-1 h-2.5 w-2.5 bg-crm-danger rounded-full" />
            )}
          </button>
        </nav>
      </div>

      {/* ── Command Palette ── */}
      <AnimatePresence>
        {cmdOpen && <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} onSelect={onSelectAndClose} allItems={allNavItems} />}
      </AnimatePresence>

      {/* ── My Account & Profile Edit Modal ── */}
      <AdminAccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        admin={admin}
        onAdminUpdate={onAdminUpdate}
      />
    </div>
  );
}
