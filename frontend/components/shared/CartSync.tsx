'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { useCartStore } from '@/stores/cartStore';
import { cartApi } from '@/lib/api';

function lineKey(productId: string, variantId?: string | null) {
  return `${productId}:${variantId || ''}`;
}

/**
 * On login, add only the guest quantities that are not already on the server cart.
 * A remount must not increment the same lines again.
 */
export default function CartSync() {
  const { isAuthenticated, user } = useAuthStore();
  const setCart = useCartStore((s) => s.setCart);
  const syncedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    if (typeof window !== 'undefined' && !localStorage.getItem('ob_access_token')) return;
    const storageKey = `ob_cart_merged_${user.id}`;
    if (syncedRef.current === user.id || sessionStorage.getItem(storageKey) === '1') {
      syncedRef.current = user.id;
      cartApi.get().then(setCart).catch(() => undefined);
      return;
    }
    syncedRef.current = user.id;
    sessionStorage.setItem(storageKey, '1');

    (async () => {
      const guestItems = useCartStore.getState().cart?.items ?? [];
      try {
        const server = await cartApi.get();
        const have = new Map(
          (server.items || []).map((item) => [lineKey(item.productId, item.variantId), item.quantity]),
        );
        for (const item of guestItems) {
          const key = lineKey(item.productId, item.variantId);
          const already = have.get(key) || 0;
          const delta = Math.max(0, item.quantity - already);
          if (delta <= 0) continue;
          try {
            await cartApi.add(item.productId, delta, item.variantId ?? undefined);
          } catch {
            /* skip lines the server rejects (stock, missing product) */
          }
        }
        setCart(await cartApi.get());
      } catch {
        /* stay on the local cart until checkout */
      }
    })();
  }, [isAuthenticated, user?.id, setCart]);

  useEffect(() => {
    if (!isAuthenticated) syncedRef.current = null;
  }, [isAuthenticated]);

  return null;
}
