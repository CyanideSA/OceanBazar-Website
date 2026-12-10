import React, { useCallback, useEffect, useState } from "react";
import { FiHome, FiPlus, FiRefreshCw } from "react-icons/fi";
import { adminApi } from "../lib/api";
import { useToast } from "../components/ToastProvider";

export default function WarehousesPage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.warehousesAll();
      setRows(res?.warehouses || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || "Warehouses unavailable (enable WMS / migrate DB)");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await adminApi.createWarehouse({ name: name.trim(), code: code.trim() || undefined, is_primary: rows.length === 0 });
      setName("");
      setCode("");
      toast.success("Warehouse created");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.error || "Create failed");
    }
  };

  const deactivate = async (id) => {
    try {
      await adminApi.deactivateWarehouse(id);
      toast.success("Warehouse deactivated");
      load();
    } catch {
      toast.error("Deactivate failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-crm-primary-dim text-crm-primary"><FiHome size={24} /></div>
          <div>
            <h2 className="text-2xl font-bold text-crm-text-bright">Warehouses</h2>
            <p className="text-sm text-crm-text-dim">Fulfillment / stock locations for the online store (not retail shops). Couriers: Pathao, Steadfast, Paperfly, RedX.</p>
          </div>
        </div>
        <button type="button" className="crm-btn" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <form className="crm-card flex flex-wrap gap-3 items-end" onSubmit={create}>
        <div className="flex-1 min-w-[160px]">
          <label className="text-[10px] uppercase font-bold text-crm-text-dim">Name</label>
          <input className="crm-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dhaka DC" />
        </div>
        <div className="w-40">
          <label className="text-[10px] uppercase font-bold text-crm-text-dim">Code</label>
          <input className="crm-input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="DAC-01" />
        </div>
        <button type="submit" className="crm-btn crm-btn-primary"><FiPlus /> Add</button>
      </form>

      <div className="crm-table-container">
        {loading ? (
          <div className="p-16 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-primary" /></div>
        ) : (
          <table className="crm-table">
            <thead><tr><th>Name</th><th>Code</th><th>Primary</th><th>Active</th><th></th></tr></thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}>
                  <td className="font-medium">{w.name}</td>
                  <td className="font-mono text-xs">{w.code || "—"}</td>
                  <td>{w.is_primary ? "Yes" : "—"}</td>
                  <td>{w.active ? "Yes" : "No"}</td>
                  <td className="text-right">
                    {w.active ? (
                      <button type="button" className="crm-btn text-xs" onClick={() => deactivate(w.id)}>Deactivate</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
