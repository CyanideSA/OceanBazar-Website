'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ShoppingCart } from 'lucide-react';
import { useCartStore } from '@/stores/cartStore';
import { useNormalizedCart } from '@/hooks/useNormalizedCart';
import { formatCartMoney } from '@/lib/cart';
import { cn } from '@/lib/utils';

/**
 * Floating Cart Button (Desktop & Phone):
 * - Same fixed right-edge placement on desktop and mobile
 * - Repeating smooth jumping animation (.bb-cart-jump) + rich Blooming Buy shadow
 * - Luxury plum-magenta-rose gradient with Champagne Gold accent border
 */
export default function FloatingCartButton() {
  const pathname = usePathname() || '';
  const { setOpen, isOpen } = useCartStore();
  const safeCart = useNormalizedCart();
  const count = safeCart?.itemCount ?? 0;
  const subtotal = safeCart?.subtotal ?? 0;
  const [pulseBoost, setPulseBoost] = useState(false);
  const prevCount = useRef(count);

  useEffect(() => {
    if (count > prevCount.current) {
      setPulseBoost(true);
      const id = setTimeout(() => setPulseBoost(false), 700);
      prevCount.current = count;
      return () => clearTimeout(id);
    }
    prevCount.current = count;
  }, [count]);

  // Never overlap Checkout Order Summary or Cart page itself
  if (isOpen || /\/(checkout|cart)(\/|$)/i.test(pathname)) return null;

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={cn(
        'bb-cart-jump fixed right-0 top-1/2 z-[45] print:hidden',
        'flex flex-col items-center gap-1 rounded-l-xl bg-[#4B004B] px-2.5 py-3 text-white',
        'border border-r-0 border-[#C9A86A]/70',
        'shadow-[0_12px_28px_-6px_rgba(75,0,75,0.45)]',
        'transition-[padding,background-color] duration-200 hover:bg-[#830283] hover:pr-3.5 active:scale-95',
        'focus-ring',
        pulseBoost && 'ring-2 ring-[#C9A86A]',
      )}
      aria-label="Open cart"
    >
      <span className="relative inline-flex">
        <ShoppingCart className="h-5 w-5 text-[#FFF8E7] drop-shadow-sm" />
        {count > 0 && (
          <span
            className={cn(
              'absolute -right-2.5 -top-2.5 flex h-5 min-w-[1.25rem] items-center justify-center',
              'rounded-full bg-[#FDE047] px-1 text-[10px] font-black text-[#4B004B]',
              'shadow-md ring-2 ring-[#4B004B]',
            )}
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </span>
      {subtotal > 0 && (
        <span className="mt-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[#FFF8E7]">
          ৳{subtotal > 9999 ? `${Math.round(subtotal / 1000)}k` : formatCartMoney(subtotal)}
        </span>
      )}
    </button>
  );
}
