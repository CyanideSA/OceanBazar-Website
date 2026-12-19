import { create } from 'zustand';
import {
  calculateProductPrice,
  type CartItemLocal,
  type CustomerUser,
  type Locale,
  type MobileBootstrapConfig,
  type ProductItem,
  type UserMode,
} from '@bloomingbuy/shared-core';
import { persistLocale, storeTokenStorage } from '../lib/storage';

interface StoreAppState {
  locale: Locale;
  hasPickedLanguage: boolean;
  user: CustomerUser | null;
  isAuthenticated: boolean;
  /**
   * Everyone shops in 'retail' (personal) mode until Admins verify their wholesale application.
   * Once user.userType === 'wholesale', the Personal | Wholesale switcher unlocks automatically.
   */
  shoppingMode: UserMode;
  bootstrap: MobileBootstrapConfig | null;
  cart: CartItemLocal[];

  setLocale: (locale: Locale, markPicked?: boolean) => void;
  setSession: (user: CustomerUser, access: string, refresh?: string | null) => Promise<void>;
  clearSession: () => Promise<void>;
  setShoppingMode: (mode: UserMode) => void;
  setBootstrap: (config: MobileBootstrapConfig) => void;
  addToCart: (product: ProductItem, qty?: number, variantId?: string | null) => void;
  updateCartQty: (productId: string, qty: number, variantId?: string | null) => void;
  removeFromCart: (productId: string, variantId?: string | null) => void;
  clearCart: () => void;
}

export const useStoreApp = create<StoreAppState>((set, get) => ({
  locale: 'en',
  hasPickedLanguage: false,
  user: null,
  isAuthenticated: false,
  shoppingMode: 'retail',
  bootstrap: null,
  cart: [],

  setLocale: (locale, markPicked = true) => {
    void persistLocale(locale);
    set({ locale, ...(markPicked ? { hasPickedLanguage: true } : {}) });
  },

  setSession: async (user, access, refresh) => {
    await storeTokenStorage.setTokens(access, refresh);
    const verifiedWholesale = user?.userType === 'wholesale';
    set({
      user,
      isAuthenticated: true,
      shoppingMode: verifiedWholesale ? get().shoppingMode : 'retail',
    });
  },

  clearSession: async () => {
    await storeTokenStorage.clearTokens();
    set({
      user: null,
      isAuthenticated: false,
      shoppingMode: 'retail',
    });
  },

  setShoppingMode: (mode) => {
    const user = get().user;
    if (mode === 'wholesale' && user?.userType !== 'wholesale') {
      return; // Only admin-verified wholesale accounts can enter wholesale mode
    }
    set({ shoppingMode: mode });
  },

  setBootstrap: (bootstrap) => set({ bootstrap }),

  addToCart: (product, qty = 1, variantId = null) => {
    const mode = get().shoppingMode;
    const minQty = mode === 'wholesale' ? Math.max(1, product.moq || 1) : 1;
    const safeQty = Math.max(minQty, qty);
    const calc = calculateProductPrice(mode, product.pricing, safeQty, product.moq || 1);
    const unitPrice = calc.unitPrice || Number(product.retailPrice || 0);

    set((state) => {
      const idx = state.cart.findIndex(
        (c) => c.productId === product.id && (c.variantId || null) === (variantId || null)
      );
      if (idx >= 0) {
        const next = [...state.cart];
        const nextQty = Math.min(Math.max(1, product.stock || 999), next[idx].qty + safeQty);
        const recalc = calculateProductPrice(mode, product.pricing, nextQty, product.moq || 1);
        next[idx] = { ...next[idx], qty: nextQty, unitPrice: recalc.unitPrice || unitPrice };
        return { cart: next };
      }
      return {
        cart: [
          ...state.cart,
          {
            productId: product.id,
            variantId,
            title: product.title,
            imageUrl: product.primaryImage || null,
            qty: safeQty,
            unitPrice,
            moq: product.moq || 1,
            stock: product.stock || 99,
            pricing: product.pricing,
          },
        ],
      };
    });
  },

  updateCartQty: (productId, qty, variantId = null) => {
    const mode = get().shoppingMode;
    if (qty <= 0) {
      get().removeFromCart(productId, variantId);
      return;
    }
    set((state) => ({
      cart: state.cart.map((item) => {
        if (item.productId !== productId || (item.variantId || null) !== (variantId || null)) return item;
        const clamped = Math.min(Math.max(1, item.stock || 999), qty);
        const recalc = item.pricing
          ? calculateProductPrice(mode, item.pricing, clamped, item.moq || 1)
          : null;
        return {
          ...item,
          qty: clamped,
          unitPrice: recalc?.unitPrice || item.unitPrice,
        };
      }),
    }));
  },

  removeFromCart: (productId, variantId = null) => {
    set((state) => ({
      cart: state.cart.filter(
        (item) => !(item.productId === productId && (item.variantId || null) === (variantId || null))
      ),
    }));
  },

  clearCart: () => set({ cart: [] }),
}));
