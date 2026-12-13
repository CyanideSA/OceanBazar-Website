import { getAdminUser } from "../lib/auth";
import { hasPermission } from "../auth/permissionMatrix";
import TrustBadgesPanel from "../components/trust-badges/TrustBadgesPanel";

export default function TrustBadgesPage() {
  const role = String(getAdminUser()?.role || "STAFF").toUpperCase();
  const canEdit =
    hasPermission(role, "trustBadges", "edit") ||
    hasPermission(role, "settings", "edit") ||
    hasPermission(role, "products", "edit");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-crm-text-bright">Trust Badges</h1>
        <p className="mt-1 text-sm text-crm-text-muted">
          Product-linked 100% guaranteed trust collections. Also editable under Settings → Site Content.
        </p>
      </div>
      <TrustBadgesPanel disabled={!canEdit} />
    </div>
  );
}
