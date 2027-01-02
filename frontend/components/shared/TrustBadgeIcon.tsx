'use client';

import {
  Award,
  BadgeCheck,
  Check,
  CheckCircle2,
  Crown,
  Droplets,
  FlaskConical,
  Flower2,
  Gem,
  Headphones,
  Heart,
  HeartHandshake,
  Leaf,
  Lock,
  Medal,
  Package,
  PackageCheck,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  Truck,
  type LucideIcon,
} from 'lucide-react';

type IconComp = LucideIcon;

const ICON_MAP: Record<string, IconComp> = {
  award: Award,
  badgecheck: BadgeCheck,
  check: Check,
  checkcircle2: CheckCircle2,
  crown: Crown,
  droplets: Droplets,
  flaskconical: FlaskConical,
  flower2: Flower2,
  gem: Gem,
  headphones: Headphones,
  heart: Heart,
  hearthandshake: HeartHandshake,
  leaf: Leaf,
  lock: Lock,
  medal: Medal,
  package: Package,
  packagecheck: PackageCheck,
  rotateccw: RotateCcw,
  shield: Shield,
  shieldcheck: ShieldCheck,
  sparkles: Sparkles,
  star: Star,
  thumbsup: ThumbsUp,
  truck: Truck,
};

export function safeBadgeColor(color?: string | null): string {
  const c = String(color || '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c)) return c;
  return '#4B004B';
}

function isSafeIconUrl(url?: string | null): url is string {
  const u = String(url || '').trim();
  return u.startsWith('https://') || u.startsWith('http://') || u.startsWith('/');
}

export default function TrustBadgeIcon({
  iconKey,
  iconUrl,
  className = 'h-5 w-5',
}: {
  iconKey?: string | null;
  iconUrl?: string | null;
  className?: string;
}) {
  if (isSafeIconUrl(iconUrl)) {
    return (
      <img
        src={iconUrl}
        alt=""
        aria-hidden
        className={`${className} object-contain`}
        loading="lazy"
      />
    );
  }
  const normalized = String(iconKey || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const Icon = ICON_MAP[normalized] || ShieldCheck;
  return <Icon className={className} aria-hidden />;
}
