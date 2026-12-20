import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiMail, FiSend, FiInbox, FiRefreshCw, FiList, FiEdit2, FiTrash2,
  FiSettings, FiSearch, FiCheckCircle, FiAlertCircle, FiEye, FiX, FiArrowUpRight,
} from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";
import EmailBuilder from "../components/email/EmailBuilder";
import { format } from "date-fns";

const TABS = [
  { key: "compose", label: "Compose", icon: FiSend },
  { key: "logs", label: "Sent Log", icon: FiList },
  { key: "inbox", label: "Contact Inbox", icon: FiInbox },
  { key: "system", label: "System Templates", icon: FiSettings },
  { key: "templates", label: "Custom Templates", icon: FiEdit2 },
];

const SYSTEM_CATEGORIES = [
  { value: "order_confirmation", label: "Order confirmation" },
  { value: "shipping_update", label: "Shipping update" },
  { value: "payment_verification", label: "Payment verification" },
  { value: "payment_received", label: "Payment received" },
  { value: "return_initiated", label: "Return initiated" },
  { value: "return_received", label: "Return received" },
  { value: "refund_eligible", label: "Refund eligible" },
  { value: "refund_payment_info_request", label: "Refund payment info request" },
  { value: "refund_completed", label: "Refund completed" },
  { value: "delivery_update", label: "Delivery update" },
  { value: "otp", label: "OTP" },
  { value: "support_reply", label: "Support reply" },
  { value: "password_reset", label: "Password reset" },
  { value: "password_changed", label: "Password changed" },
  { value: "cart_abandonment", label: "Cart abandonment" },
  { value: "refund", label: "Refund" },
  { value: "marketing", label: "Marketing" },
];

const ADMIN_SENDER = "Blooming Buy Admin <admin@bloomingbuy.shop>";
const CONTACT_SENDER = "Blooming Buy <contact@bloomingbuy.shop>";
const SYSTEM_SENDER = "Blooming Buy <no-reply@bloomingbuy.shop>";

const emptyTemplateForm = () => ({
  name: "",
  subject: "",
  bodyHtml: "",
  designJson: null,
  category: "support_reply",
});

export default function EmailInboxPage() {
  const toast = useToast();
  const [tab, setTab] = useState("compose");
  const [status, setStatus] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedLog, setSelectedLog] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logSearch, setLogSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [compose, setCompose] = useState({
    to: "",
    subject: "",
    body: "",
    from: CONTACT_SENDER,
    cc: "",
    bcc: "",
  });

  const [templates, setTemplates] = useState([]);
  const [newTemplate, setNewTemplate] = useState(emptyTemplateForm());
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [templateSaving, setTemplateSaving] = useState(false);
  const [systemCategory, setSystemCategory] = useState(SYSTEM_CATEGORIES[0].value);
  const [systemForm, setSystemForm] = useState(emptyTemplateForm());
  const [systemSaving, setSystemSaving] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const s = await adminApi.emailStatus();
      setStatus(s);
    } catch { /* ignore */ }
  }, []);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.emailInbox({ top: 50 });
      setMessages(r?.messages || []);
    } catch {
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.emailLogs({ channel: "email", limit: 100 });
      setLogs(r?.logs || []);
    } catch {
      toast.error("Failed to load sent log");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadTemplates = useCallback(async () => {
    try {
      const r = await adminApi.emailTemplates();
      setTemplates(r?.templates || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    loadStatus();
    loadTemplates();
  }, [loadStatus, loadTemplates]);

  useEffect(() => {
    if (tab === "logs") loadLogs();
    if (tab === "inbox") loadInbox();
    if (tab === "system" || tab === "templates") loadTemplates();
  }, [tab, loadLogs, loadInbox, loadTemplates]);

  useEffect(() => {
    const existing = templates.find((t) => t.category === systemCategory);
    if (existing) {
      setSystemForm({
        name: existing.name || "",
        subject: existing.subject || "",
        bodyHtml: existing.bodyHtml || "",
        designJson: existing.designJson ?? null,
        category: systemCategory,
      });
    } else {
      const label = SYSTEM_CATEGORIES.find((c) => c.value === systemCategory)?.label || systemCategory;
      setSystemForm({ name: label, subject: "", bodyHtml: "", designJson: null, category: systemCategory });
    }
  }, [systemCategory, templates]);

  const sendCompose = async (e) => {
    if (e) e.preventDefault();
    if (!compose.to.trim() || !compose.subject.trim() || !compose.body.trim()) {
      toast.error("Recipient, subject, and message body are required");
      return;
    }
    setSending(true);
    try {
      const bodyHtml = compose.body.includes("<")
        ? compose.body
        : compose.body
            .split(/\n{2,}/)
            .map((p) => `<p style="margin:0 0 14px;">${p.replace(/\n/g, "<br/>")}</p>`)
            .join("");
      await adminApi.emailSend({
        to: compose.to.trim(),
        subject: compose.subject.trim(),
        body: bodyHtml,
        from: compose.from || CONTACT_SENDER,
        ...(compose.cc.trim() ? { cc: compose.cc.trim() } : {}),
        ...(compose.bcc.trim() ? { bcc: compose.bcc.trim() } : {}),
      });
      toast.success(`Email sent to ${compose.to.trim()}`);
      setCompose((c) => ({ ...c, to: "", subject: "", body: "", cc: "", bcc: "" }));
      loadLogs();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to send email");
    } finally {
      setSending(false);
    }
  };

  const runSmtpTest = async () => {
    const to = window.prompt("Send a Blooming Buy test email to:");
    if (!to || !to.trim()) return;
    setTestingSmtp(true);
    try {
      await adminApi.emailTest({ to: to.trim() });
      toast.success(`Test email sent to ${to.trim()} from no-reply@bloomingbuy.shop`);
    } catch (err) {
      toast.error(err?.response?.data?.error || "SMTP test failed");
    } finally {
      setTestingSmtp(false);
    }
  };

  const saveCustomTemplate = async () => {
    if (!newTemplate.name.trim() || !newTemplate.subject.trim() || !newTemplate.bodyHtml.trim()) {
      toast.error("Name, subject and body are required");
      return;
    }
    setTemplateSaving(true);
    try {
      const payload = {
        name: newTemplate.name.trim(),
        subject: newTemplate.subject.trim(),
        bodyHtml: newTemplate.bodyHtml,
        category: newTemplate.category,
        designJson: newTemplate.designJson ?? null,
      };
      if (editingTemplateId) {
        await adminApi.emailTemplateUpdate(editingTemplateId, payload);
        toast.success("Template updated");
      } else {
        await adminApi.emailTemplateCreate(payload);
        toast.success("Template saved");
      }
      setNewTemplate(emptyTemplateForm());
      setEditingTemplateId(null);
      loadTemplates();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save template");
    } finally {
      setTemplateSaving(false);
    }
  };

  const startEditTemplate = (t) => {
    setEditingTemplateId(t.id);
    setNewTemplate({
      name: t.name,
      subject: t.subject,
      bodyHtml: t.bodyHtml || "",
      designJson: t.designJson ?? null,
      category: t.category,
    });
  };

  const deleteTemplate = async (id) => {
    if (!window.confirm("Delete this template?")) return;
    try {
      await adminApi.emailTemplateDelete(id);
      toast.success("Template deleted");
      if (editingTemplateId === id) {
        setEditingTemplateId(null);
        setNewTemplate(emptyTemplateForm());
      }
      loadTemplates();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Delete failed");
    }
  };

  const saveSystemTemplate = async () => {
    if (!systemForm.subject.trim() || !systemForm.bodyHtml.trim()) {
      toast.error("Subject and body are required");
      return;
    }
    setSystemSaving(true);
    try {
      const payload = {
        name: systemForm.name.trim() || SYSTEM_CATEGORIES.find((c) => c.value === systemCategory)?.label || systemCategory,
        subject: systemForm.subject.trim(),
        bodyHtml: systemForm.bodyHtml,
        category: systemCategory,
        designJson: systemForm.designJson ?? null,
      };
      const existing = templates.find((t) => t.category === systemCategory);
      if (existing) {
        await adminApi.emailTemplateUpdate(existing.id, payload);
        toast.success("System template updated");
      } else {
        await adminApi.emailTemplateCreate(payload);
        toast.success("System template saved");
      }
      loadTemplates();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to save system template");
    } finally {
      setSystemSaving(false);
    }
  };

  const customTemplates = templates.filter(
    (t) => !SYSTEM_CATEGORIES.some((c) => c.value === t.category)
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      [l.toAddress, l.fromAddress, l.subject, l.status, l.refId]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [logs, logSearch]);

  const isAdminSender = compose.from.toLowerCase().includes("admin@");
  const isContactSender = compose.from.toLowerCase().includes("contact@");

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-primary-dim text-crm-primary"><FiMail size={24} /></div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright">Blooming Buy Mail</h2>
            <p className="text-crm-text-dim text-sm">Branded business email workspace powered by Brevo SMTP</p>
          </div>
        </div>
        <button
          type="button"
          className="crm-btn crm-btn-secondary text-xs min-h-[38px]"
          disabled={testingSmtp}
          onClick={runSmtpTest}
        >
          {testingSmtp ? <FiRefreshCw className="animate-spin" /> : <FiSend />}
          {testingSmtp ? "Testing…" : "Send Test Email"}
        </button>
      </div>

      {/* Sender Identity & Brevo Status Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="crm-card p-4 flex items-start gap-3">
          <span className={`mt-0.5 ${status?.smtpConfigured ? "text-emerald-600" : "text-amber-600"}`}>
            {status?.smtpConfigured ? <FiCheckCircle size={18} /> : <FiAlertCircle size={18} />}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">Delivery Engine</p>
            <p className="text-sm font-bold text-crm-text-bright mt-0.5">
              {status?.smtpConfigured ? "Brevo SMTP Active" : "Brevo SMTP Pending"}
            </p>
            <p className="text-[11px] text-crm-text-muted truncate">{status?.host || "smtp-relay.brevo.com"}:{status?.port || 587}</p>
          </div>
        </div>
        <div className="crm-card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">Admin Address</p>
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">Incoming + Outgoing</span>
          </div>
          <p className="text-sm font-bold text-crm-text-bright mt-1">admin@bloomingbuy.shop</p>
          <p className="text-[11px] text-crm-text-muted mt-0.5">Team invites, wholesale alerts &amp; executive ops</p>
        </div>
        <div className="crm-card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">Contact Address</p>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Incoming + Outgoing</span>
          </div>
          <p className="text-sm font-bold text-crm-text-bright mt-1">contact@bloomingbuy.shop</p>
          <p className="text-[11px] text-crm-text-muted mt-0.5">Customer replies, care &amp; invoice support</p>
        </div>
        <div className="crm-card p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-crm-text-dim">System Address</p>
            <span className="rounded-full bg-purple-50 border border-purple-200 px-2 py-0.5 text-[10px] font-bold text-crm-primary">Outgoing Only</span>
          </div>
          <p className="text-sm font-bold text-crm-text-bright mt-1">no-reply@bloomingbuy.shop</p>
          <p className="text-[11px] text-crm-text-muted mt-0.5">OTP, orders, shipping &amp; automated invoices</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-crm-border flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setTab(t.key); setSelectedLog(null); }}
            className={`flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-semibold border-b-2 -mb-px transition ${
              tab === t.key
                ? "border-crm-primary text-crm-primary"
                : "border-transparent text-crm-text-dim hover:text-crm-text-bright"
            }`}
          >
            <t.icon size={15} /> {t.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => (tab === "logs" ? loadLogs() : tab === "inbox" ? loadInbox() : loadTemplates())}
          className="ml-auto crm-btn-ghost flex items-center gap-2 text-xs min-h-[38px]"
        >
          <FiRefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* COMPOSE TAB */}
      {tab === "compose" && (
        <div className={`grid gap-6 ${showPreview ? "xl:grid-cols-[1.15fr_0.85fr]" : "max-w-3xl"}`}>
          <form onSubmit={sendCompose} className="crm-card space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-bold text-crm-text-bright">Compose Branded Email</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCcBcc((v) => !v)}
                  className="text-xs font-semibold text-crm-primary hover:underline px-2 py-1"
                >
                  {showCcBcc ? "Hide CC/BCC" : "+ CC / BCC"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="crm-btn crm-btn-secondary text-xs min-h-[34px]"
                >
                  <FiEye size={13} /> {showPreview ? "Hide preview" : "Live preview"}
                </button>
              </div>
            </div>

            {/* Sender Identity Picker */}
            <div className="space-y-1.5">
              <label className="text-xs text-crm-text-dim uppercase font-bold">Send From</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { value: ADMIN_SENDER, email: "admin@bloomingbuy.shop", tag: "Executive · Two-way" },
                  { value: CONTACT_SENDER, email: "contact@bloomingbuy.shop", tag: "Customer Care · Two-way" },
                  { value: SYSTEM_SENDER, email: "no-reply@bloomingbuy.shop", tag: "System · Outgoing only" },
                ].map((opt) => {
                  const active = compose.from === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCompose((c) => ({ ...c, from: opt.value }))}
                      className={`text-left rounded-xl border p-3 transition min-h-[56px] ${
                        active
                          ? "border-crm-primary bg-crm-primary-dim/50 ring-1 ring-crm-primary/30"
                          : "border-crm-border bg-crm-bg hover:bg-crm-bg-hover"
                      }`}
                    >
                      <div className="text-xs font-bold text-crm-text-bright">{opt.email}</div>
                      <div className="text-[11px] text-crm-text-muted mt-0.5">{opt.tag}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-crm-text-dim uppercase font-bold">Recipient (To)</label>
                <input
                  className="crm-input w-full"
                  type="email"
                  required
                  value={compose.to}
                  onChange={(e) => setCompose({ ...compose, to: e.target.value })}
                  placeholder="customer@example.com"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-crm-text-dim uppercase font-bold">Quick Template</label>
                <select
                  className="crm-input w-full"
                  value=""
                  onChange={(e) => {
                    const t = templates.find((x) => x.id === e.target.value);
                    if (t) setCompose((c) => ({ ...c, subject: t.subject, body: t.bodyHtml }));
                  }}
                >
                  <option value="">Insert saved template…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.category})</option>
                  ))}
                </select>
              </div>
            </div>

            {showCcBcc && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-crm-text-dim uppercase font-bold">CC</label>
                  <input className="crm-input w-full" value={compose.cc} onChange={(e) => setCompose({ ...compose, cc: e.target.value })} placeholder="optional@example.com" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-crm-text-dim uppercase font-bold">BCC</label>
                  <input className="crm-input w-full" value={compose.bcc} onChange={(e) => setCompose({ ...compose, bcc: e.target.value })} placeholder="optional@example.com" />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-crm-text-dim uppercase font-bold">Subject</label>
              <input
                className="crm-input w-full"
                required
                value={compose.subject}
                onChange={(e) => setCompose({ ...compose, subject: e.target.value })}
                placeholder="Write a crisp, high-clarity subject line…"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-crm-text-dim uppercase font-bold">Message</label>
              <textarea
                className="crm-input w-full min-h-[190px]"
                rows={8}
                required
                value={compose.body}
                onChange={(e) => setCompose({ ...compose, body: e.target.value })}
                placeholder="Write your message (plain paragraphs or HTML). It is automatically wrapped in the Blooming Buy executive email layout."
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
              <span className="text-[11px] text-crm-text-muted">
                Wrapped automatically in Blooming Buy branded card · bloomingbuy.shop footer only
              </span>
              <button
                type="submit"
                disabled={sending}
                className="crm-btn crm-btn-primary min-h-[42px] px-6"
              >
                {sending ? <FiRefreshCw className="animate-spin" /> : <FiSend size={15} />}
                {sending ? "Sending…" : "Send Email"}
              </button>
            </div>
          </form>

          {/* Live Branded Email Preview */}
          {showPreview && (
            <div className="crm-card p-4 bg-[#FAF8F4] border-[#E8DCC8] space-y-3">
              <div className="flex items-center justify-between text-xs text-[#6E5A7A]">
                <span className="font-bold uppercase tracking-wider">Live Customer Preview</span>
                <span>{isContactSender ? "Two-way footer" : "No-reply footer"}</span>
              </div>
              <div className="rounded-2xl overflow-hidden bg-white border border-[#E8DCC8] shadow-sm">
                <div className="h-1.5" style={{ background: "linear-gradient(90deg,#4B004B 0%,#830283 55%,#C9A86A 100%)" }} />
                <div className="px-6 py-5 text-center border-b border-[#F1E9DC]">
                  <img src="/brand/blooming-buy-logo-480.png" alt="Blooming Buy" className="h-10 mx-auto object-contain" />
                  <p className="mt-2 text-[10px] font-bold tracking-[0.2em] uppercase text-[#C9A86A]">
                    Style That Blooms · Quality &amp; Integrity
                  </p>
                </div>
                <div className="px-6 py-6 text-sm text-[#2D1F36] leading-relaxed min-h-[160px]">
                  {compose.subject ? (
                    <h4 className="text-base font-extrabold text-[#4B004B] mb-3">{compose.subject}</h4>
                  ) : null}
                  {compose.body.trim() ? (
                    <div
                      className="prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{
                        __html: compose.body.includes("<")
                          ? compose.body
                          : compose.body.replace(/\n/g, "<br/>"),
                      }}
                    />
                  ) : (
                    <p className="text-[#9A8AA6] italic">Start typing on the left to preview how your Blooming Buy email will look…</p>
                  )}
                </div>
                <div className="bg-[#FBF7F0] border-t border-[#F1E9DC] px-6 py-4 text-center text-[11px] text-[#6E5A7A] space-y-1.5">
                  <p>
                    {isAdminSender
                      ? "Sent by Blooming Buy Administration (admin@bloomingbuy.shop). Reply directly for administrative, team, or partnership inquiries."
                      : isContactSender
                        ? "Have a question? Reply directly to this email or write to contact@bloomingbuy.shop."
                        : "This is an automated email from no-reply@bloomingbuy.shop (outgoing only). Need assistance? Reach us at contact@bloomingbuy.shop."}
                  </p>
                  <p className="font-bold text-[#4B004B]">bloomingbuy.shop · © {new Date().getFullYear()} Blooming Buy</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SENT LOG TAB */}
      {tab === "logs" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-crm-text-muted" size={15} />
              <input
                className="crm-input pl-9 w-full"
                placeholder="Search recipient, subject, or status…"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
              />
            </div>
            <span className="text-xs text-crm-text-dim">{filteredLogs.length} sent record{filteredLogs.length === 1 ? "" : "s"}</span>
          </div>

          {loading ? (
            <div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-b-2 border-crm-primary rounded-full" /></div>
          ) : (
            <div className="crm-card overflow-hidden">
              <div className="crm-table-container">
                <table className="crm-table text-sm">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Subject</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((l) => (
                      <tr
                        key={l.id}
                        onClick={() => setSelectedLog(l)}
                        className="cursor-pointer hover:bg-crm-bg-hover transition-colors"
                      >
                        <td className="text-xs text-crm-text-dim whitespace-nowrap">
                          {l.createdAt ? format(new Date(l.createdAt), "MMM d, HH:mm") : "—"}
                        </td>
                        <td className="text-xs text-crm-text-dim truncate max-w-[180px]">{l.fromAddress || "no-reply@bloomingbuy.shop"}</td>
                        <td className="truncate max-w-[190px] font-medium text-crm-text-bright">{l.toAddress || "—"}</td>
                        <td className="truncate max-w-[280px]">{l.subject || "—"}</td>
                        <td>
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            l.status === "sent"
                              ? "bg-emerald-50 text-emerald-700"
                              : l.status === "failed"
                                ? "bg-red-50 text-red-700"
                                : "bg-stone-100 text-stone-600"
                          }`}>
                            {l.status || "logged"}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredLogs.length === 0 && (
                      <tr><td colSpan={5} className="py-10 text-center text-crm-text-dim">No matching email logs yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {selectedLog && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedLog(null)}>
              <div className="bg-crm-bg-alt border border-crm-border rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-crm-text-bright">{selectedLog.subject || "(No subject)"}</h4>
                    <p className="text-xs text-crm-text-dim mt-1">
                      From: {selectedLog.fromAddress || "no-reply@bloomingbuy.shop"} → To: {selectedLog.toAddress}
                    </p>
                  </div>
                  <button type="button" onClick={() => setSelectedLog(null)} className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-crm-bg-hover" aria-label="Close">
                    <FiX size={18} />
                  </button>
                </div>
                {selectedLog.body ? (
                  <div className="rounded-xl border border-crm-border bg-white p-4 text-sm text-[#2D1F36] max-h-[320px] overflow-y-auto" dangerouslySetInnerHTML={{ __html: selectedLog.body }} />
                ) : (
                  <p className="text-xs text-crm-text-dim">Template: {selectedLog.refId || "system"} · Status: {selectedLog.status}</p>
                )}
                <div className="flex justify-end gap-2 flex-wrap">
                  <button
                    type="button"
                    className="crm-btn crm-btn-secondary text-xs"
                    onClick={() => {
                      setCompose((c) => ({
                        ...c,
                        from: ADMIN_SENDER,
                        to: selectedLog.toAddress || "",
                        subject: selectedLog.subject?.startsWith("Re:") ? selectedLog.subject : `Re: ${selectedLog.subject || ""}`,
                      }));
                      setSelectedLog(null);
                      setTab("compose");
                    }}
                  >
                    <FiSend size={13} /> Follow up via admin@bloomingbuy.shop
                  </button>
                  <button
                    type="button"
                    className="crm-btn crm-btn-primary text-xs"
                    onClick={() => {
                      setCompose((c) => ({
                        ...c,
                        from: CONTACT_SENDER,
                        to: selectedLog.toAddress || "",
                        subject: selectedLog.subject?.startsWith("Re:") ? selectedLog.subject : `Re: ${selectedLog.subject || ""}`,
                      }));
                      setSelectedLog(null);
                      setTab("compose");
                    }}
                  >
                    <FiSend size={13} /> Follow up via contact@bloomingbuy.shop
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CONTACT INBOX TAB */}
      {tab === "inbox" && (
        <div className="space-y-4">
          <div className="crm-card space-y-3 border-crm-primary/25">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="text-base font-bold text-crm-text-bright">Reading Incoming Mail for admin@ &amp; contact@bloomingbuy.shop</h3>
                <p className="text-xs text-crm-text-dim mt-0.5">
                  Brevo SMTP handles fast outgoing delivery. Incoming messages to <strong className="text-crm-text-bright">admin@bloomingbuy.shop</strong> and <strong className="text-crm-text-bright">contact@bloomingbuy.shop</strong> are routed via your Cloudflare DNS.
                </p>
              </div>
              <a
                href="https://dash.cloudflare.com"
                target="_blank"
                rel="noreferrer"
                className="crm-btn crm-btn-primary text-xs min-h-[38px]"
              >
                Open Cloudflare Email Routing <FiArrowUpRight size={14} />
              </a>
            </div>
            <ol className="list-decimal list-inside text-xs text-crm-text space-y-1.5 bg-crm-bg rounded-xl p-4 border border-crm-border">
              <li>In <strong>Cloudflare Dashboard → bloomingbuy.shop → Email → Email Routing</strong>, confirm Email Routing is active.</li>
              <li>Create routes for both <strong>admin@bloomingbuy.shop → your inbox</strong> and <strong>contact@bloomingbuy.shop → your inbox</strong> (keep <strong>no-reply@bloomingbuy.shop</strong> set to Drop / not routed so it stays strictly outgoing-only).</li>
              <li>In <strong>Brevo → Senders, Domains &amp; Dedicated IPs → Senders</strong>, add <strong>admin@bloomingbuy.shop</strong> (instant verification since bloomingbuy.shop domain is already authenticated).</li>
              <li>Reply directly from <strong>admin@bloomingbuy.shop</strong> or <strong>contact@bloomingbuy.shop</strong> right here in the <strong>Compose</strong> tab (Web &amp; Mobile Admin CRM), or add both under Gmail <em>Settings → Send mail as</em> using Brevo SMTP.</li>
            </ol>
          </div>

          {messages.length > 0 && (
            <div className="crm-card space-y-2">
              <h4 className="font-bold text-sm text-crm-text-bright">Logged Inbound Messages</h4>
              <ul className="divide-y divide-crm-border">
                {messages.map((m) => (
                  <li key={m.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-crm-text-bright truncate">{m.subject}</p>
                      <p className="text-xs text-crm-text-dim truncate">From: {m.from} · {m.preview}</p>
                    </div>
                    <button
                      type="button"
                      className="crm-btn crm-btn-secondary text-xs shrink-0"
                      onClick={() => {
                        setCompose((c) => ({ ...c, from: CONTACT_SENDER, to: m.from, subject: `Re: ${m.subject}` }));
                        setTab("compose");
                      }}
                    >
                      Reply
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* SYSTEM TEMPLATES TAB */}
      {tab === "system" && (
        <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
          <div className="crm-card p-2 space-y-1 max-h-[720px] overflow-y-auto">
            {SYSTEM_CATEGORIES.map((c) => {
              const hasTemplate = templates.some((t) => t.category === c.value);
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setSystemCategory(c.value)}
                  className={`w-full text-left rounded-lg px-3 py-2 text-sm ${systemCategory === c.value ? "bg-crm-primary-dim text-crm-primary font-semibold" : "text-crm-text-dim hover:bg-crm-bg-hover"}`}
                >
                  {c.label}
                  {hasTemplate ? <span className="ml-1 text-[10px] text-crm-success">●</span> : null}
                </button>
              );
            })}
          </div>
          <div className="crm-card space-y-3">
            <h3 className="font-bold text-crm-text-bright">
              {SYSTEM_CATEGORIES.find((c) => c.value === systemCategory)?.label}
            </h3>
            <input className="crm-input" placeholder="Template name" value={systemForm.name} onChange={(e) => setSystemForm((f) => ({ ...f, name: e.target.value }))} />
            <input className="crm-input" placeholder="Subject" value={systemForm.subject} onChange={(e) => setSystemForm((f) => ({ ...f, subject: e.target.value }))} />
            <EmailBuilder
              key={`system-${systemCategory}-${Boolean(systemForm.designJson)}`}
              designJson={systemForm.designJson}
              htmlFallback={systemForm.bodyHtml}
              minHeight={480}
              onChange={({ html, design }) => setSystemForm((f) => ({ ...f, bodyHtml: html, designJson: design }))}
            />
            <button className="crm-btn-primary" disabled={systemSaving} onClick={saveSystemTemplate}>
              {systemSaving ? "Saving…" : "Save system template"}
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM TEMPLATES TAB */}
      {tab === "templates" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="crm-card space-y-3">
            <h3 className="font-bold">{editingTemplateId ? "Edit template" : "New template"}</h3>
            <input className="crm-input" placeholder="Name" value={newTemplate.name} onChange={(e) => setNewTemplate((t) => ({ ...t, name: e.target.value }))} />
            <select className="crm-input" value={newTemplate.category} onChange={(e) => setNewTemplate((t) => ({ ...t, category: e.target.value }))}>
              <option value="support_reply">Support reply</option>
              <option value="marketing">Marketing</option>
              <option value="order_confirmation">Order confirmation</option>
              <option value="refund">Refund</option>
            </select>
            <input className="crm-input" placeholder="Subject" value={newTemplate.subject} onChange={(e) => setNewTemplate((t) => ({ ...t, subject: e.target.value }))} />
            <EmailBuilder
              key={`custom-${editingTemplateId || "new"}-${Boolean(newTemplate.designJson)}`}
              designJson={newTemplate.designJson}
              htmlFallback={newTemplate.bodyHtml}
              minHeight={420}
              onChange={({ html, design }) => setNewTemplate((t) => ({ ...t, bodyHtml: html, designJson: design }))}
            />
            <div className="flex gap-2">
              <button className="crm-btn-primary flex-1" disabled={templateSaving} onClick={saveCustomTemplate}>
                {templateSaving ? "Saving…" : editingTemplateId ? "Update template" : "Save template"}
              </button>
              {editingTemplateId && (
                <button type="button" className="crm-btn" onClick={() => { setEditingTemplateId(null); setNewTemplate(emptyTemplateForm()); }}>Cancel</button>
              )}
            </div>
          </div>
          <div className="crm-card">
            <h3 className="font-bold mb-2">Saved templates</h3>
            <ul className="space-y-2 text-sm">
              {customTemplates.map((t) => (
                <li key={t.id} className="border-b border-crm-border pb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{t.name} <span className="text-crm-text-dim">({t.category})</span></p>
                    <p className="text-xs text-crm-text-dim truncate">{t.subject}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button type="button" className="crm-btn-ghost p-1.5 min-h-[32px] min-w-[32px]" onClick={() => startEditTemplate(t)} title="Edit"><FiEdit2 size={14} /></button>
                    <button type="button" className="crm-btn-ghost p-1.5 min-h-[32px] min-w-[32px] text-crm-danger" onClick={() => deleteTemplate(t.id)} title="Delete"><FiTrash2 size={14} /></button>
                  </div>
                </li>
              ))}
              {customTemplates.length === 0 && <li className="text-crm-text-dim py-4">No custom templates yet.</li>}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
