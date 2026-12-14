import React, { useRef, useState } from "react";
import { api } from "../lib/api";
import { useToast } from "./ToastProvider";

export default function AdminProfileAvatar({ admin, onUpdated, size = "w-8 h-8", collapsed }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file) => {
    if (!file || busy) return;
    const form = new FormData();
    form.append("file", file);
    setBusy(true);
    try {
      const res = await api.post("/api/admin/governance/profile-image", form);
      onUpdated?.({ ...admin, profileImage: res.data?.profileImage ?? null });
      toast.success("Profile photo updated");
    } catch (e) {
      toast.error(e?.response?.data?.error || "Failed to upload profile photo");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (e) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await api.delete("/api/admin/governance/profile-image");
      onUpdated?.({ ...admin, profileImage: null });
      toast.success("Profile photo removed");
    } catch (err) {
      toast.error(err?.response?.data?.error || "Failed to remove profile photo");
    } finally {
      setBusy(false);
    }
  };

  const src = admin?.profileImage;

  return (
    <div className="relative group shrink-0">
      <button
        type="button"
        disabled={busy}
        title="Change profile photo"
        onClick={() => fileRef.current?.click()}
        className={`${size} rounded-full overflow-hidden border-2 border-crm-border flex items-center justify-center bg-gradient-to-br from-crm-primary to-crm-purple text-white font-bold text-xs shadow-md disabled:opacity-60`}
      >
        {src ? (
          <img src={src} alt="" className="w-full h-full object-cover" />
        ) : (
          admin?.name?.charAt(0)?.toUpperCase() || "A"
        )}
      </button>
      {src && (
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          title="Remove profile photo"
          aria-label="Remove profile photo"
          className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-crm-danger text-[10px] leading-none text-white shadow hover:brightness-110 disabled:opacity-50"
        >
          ✕
        </button>
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
