import {
  Award, BadgeCheck, Check, Droplets, Headphones, Heart, Leaf, Lock,
  Package, RotateCcw, Shield, ShieldCheck, Sparkles, Star, ThumbsUp, Truck,
} from "lucide-react";

export const TRUST_BADGE_ICON_PRESETS = [
  { key: "shield", label: "Shield", Icon: Shield },
  { key: "shield-check", label: "Shield check", Icon: ShieldCheck },
  { key: "badge-check", label: "Verified", Icon: BadgeCheck },
  { key: "award", label: "Award", Icon: Award },
  { key: "check", label: "Check", Icon: Check },
  { key: "lock", label: "Lock", Icon: Lock },
  { key: "truck", label: "Delivery", Icon: Truck },
  { key: "rotate-ccw", label: "Returns", Icon: RotateCcw },
  { key: "headphones", label: "Support", Icon: Headphones },
  { key: "package", label: "Package", Icon: Package },
  { key: "heart", label: "Heart", Icon: Heart },
  { key: "leaf", label: "Leaf", Icon: Leaf },
  { key: "sparkles", label: "Sparkles", Icon: Sparkles },
  { key: "star", label: "Star", Icon: Star },
  { key: "thumbs-up", label: "Thumbs up", Icon: ThumbsUp },
  { key: "droplets", label: "Droplets", Icon: Droplets },
];

const ICON_MAP = Object.fromEntries(TRUST_BADGE_ICON_PRESETS.map((item) => [item.key, item.Icon]));

export function TrustBadgeGlyph({ iconKey, size = 16, className = "" }) {
  const Icon = ICON_MAP[iconKey] || Shield;
  return <Icon size={size} className={className} aria-hidden />;
}

export default function TrustBadgeIconPicker({ value, onChange, disabled }) {
  return (
    <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
      {TRUST_BADGE_ICON_PRESETS.map(({ key, label, Icon }) => {
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            title={label}
            disabled={disabled}
            onClick={() => onChange?.(key)}
            className={`flex h-9 items-center justify-center rounded-lg border transition-colors ${
              selected
                ? "border-crm-primary bg-crm-primary/10 text-crm-primary"
                : "border-crm-border text-crm-text-dim hover:border-crm-primary/40 hover:text-crm-text-bright"
            }`}
          >
            <Icon size={16} />
          </button>
        );
      })}
    </div>
  );
}
