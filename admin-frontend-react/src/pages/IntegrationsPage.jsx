import React, { useCallback, useEffect, useState } from "react";
import {
  FiCheckCircle, FiXCircle, FiRefreshCw, FiUpload, FiCalendar,
  FiUsers, FiShoppingBag, FiLink, FiMessageCircle,
} from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";

function StatusPill({ ok, label }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm ${ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-crm-border bg-crm-bg-alt text-crm-text-dim"}`}>
      {ok ? <FiCheckCircle /> : <FiXCircle />}
      <span>{label}</span>
    </div>
  );
}

export default function IntegrationsPage() {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [calendarForm, setCalendarForm] = useState({
    subject: "",
    body: "",
    start: "",
    end: "",
    attendees: "",
    mailbox: "",
  });
  const [driveFile, setDriveFile] = useState(null);
  const [driveFolder, setDriveFolder] = useState("Blooming Buy/Exports");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await adminApi.integrationsStatus();
      setStatus(s);
      if (s?.graphMail) {
        const dir = await adminApi.microsoftDirectory().catch(() => ({ users: [] }));
        setDirectory(dir.users || []);
      }
    } catch {
      toast.error("Failed to load integration status");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const syncMerchant = async () => {
    setLoading(true);
    try {
      const r = await adminApi.googleMerchantSync();
      toast.success(`Merchant Center: synced ${r.synced}/${r.total} products`);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Merchant sync failed");
    } finally {
      setLoading(false);
    }
  };

  const createEvent = async () => {
    try {
      const r = await adminApi.microsoftCalendarCreate({
        ...calendarForm,
        attendees: calendarForm.attendees ? calendarForm.attendees.split(",").map((s) => s.trim()) : [],
      });
      if (r.ok) toast.success("Calendar event created");
      else toast.error(r.error || "Failed to create event");
    } catch {
      toast.error("Calendar create failed");
    }
  };

  const uploadDrive = async () => {
    if (!driveFile) { toast.error("Choose a file first"); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || "").split(",")[1];
      try {
        const r = await adminApi.microsoftDriveUpload({
          fileName: driveFile.name,
          contentBase64: base64,
          folderPath: driveFolder,
        });
        if (r.ok) toast.success("Uploaded to OneDrive");
        else toast.error(r.error || "Upload failed");
      } catch {
        toast.error("Drive upload failed");
      }
    };
    reader.readAsDataURL(driveFile);
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-5xl">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold text-crm-text-bright flex items-center gap-2">
            <FiLink className="text-crm-primary" /> Integrations Hub
          </h2>
          <p className="text-sm text-crm-text-dim mt-1">Meta, Google, and Brevo SMTP connection status</p>
        </div>
        <button type="button" className="crm-btn crm-btn-secondary h-10" onClick={load} disabled={loading}>
          <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {status && (
        <div className="crm-card p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <StatusPill ok={status.brevoSmtp || status.smtpConfigured} label="Brevo SMTP" />
          <StatusPill ok={status.meta} label="Meta Business Suite" />
          <StatusPill ok={status.googleInsights} label="GA4 + Search Console" />
          <StatusPill ok={status.googleMerchant} label="Google Merchant Center" />
          <StatusPill ok={status.recaptcha} label="reCAPTCHA (server verify)" />
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="crm-card p-5 space-y-3">
          <h3 className="font-bold flex items-center gap-2"><FiShoppingBag /> Google Merchant Center</h3>
          <p className="text-sm text-crm-text-dim">Sync active in-stock products to Google Shopping feed.</p>
          <button type="button" className="crm-btn crm-btn-primary" disabled={!status?.googleMerchant || loading} onClick={syncMerchant}>
            Sync catalog to Merchant Center
          </button>
        </div>

      </div>
    </div>
  );
}
