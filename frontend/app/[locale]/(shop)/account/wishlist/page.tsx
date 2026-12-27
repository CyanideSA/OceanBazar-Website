'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Heart, ShoppingBag, ShoppingCart, Sparkles, Trash2 } from 'lucide-react';
import { cartApi, productsApi } from '@/lib/api';
import { useWishlistStore } from '@/stores/wishlistStore';
import { useCartStore } from '@/stores/cartStore';
import { useAuthStore } from '@/stores/authStore';
import { chunk } from '@/lib/utils';
import { getMediaUrl } from '@/lib/mediaUrl';
import type { Product } from '@/types';

export default function AccountWishlistPage() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const ids = useWishlistStore((s) => s.ids);
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const { setCart, setOpen } = useCartStore();
  const { user } = useAuthStore();
  const [addedId, setAddedId] = useState<string | null>(null);

  const chunks = useMemo(() => chunk(ids, 4), [ids]);

  const { data: products, isLoading } = useQuery({
    queryKey: ['wishlist-products', ids.join(',')],
    queryFn: async () => {
      if (ids.length === 0) return [] as Product[];
      const batches = await Promise.all(
        chunks.map((c) => productsApi.compare(c).then((r) => r.data.products as Product[]))
      );
      const map = new Map<string, Product>();
      for (const batch of batches) {
        for (const p of batch) map.set(p.id, p);
      }
      return ids.map((id) => map.get(id)).filter(Boolean) as Product[];
    },
    enabled: ids.length > 0,
  });

  const addCartMut = useMutation({
    mutationFn: (productId: string) => cartApi.add(productId, 1).then((r) => r.data),
    onSuccess: (cartData, productId) => {
      setCart(cartData);
      setOpen(true);
      setAddedId(productId);
      setTimeout(() => setAddedId(null), 2000);
    },
  });

  const list = products ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 rounded-[24px] border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#67056C] to-[#D9266E] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE68A]">
            <Heart className="h-6 w-6 fill-current" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-black sm:text-2xl">{t('wishlist')}</h1>
            <p className="text-xs font-medium text-white/85">
              {ids.length} {isBn ? 'টি সংরক্ষিত পণ্য' : ids.length === 1 ? 'saved item' : 'saved items'}
            </p>
          </div>
        </div>
        <Link
          href={`/${locale}/products`}
          className="hidden items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-extrabold text-[#FDE68A] backdrop-blur-xs hover:bg-white/25 sm:inline-flex"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {isBn ? 'আরও পণ্য দেখুন' : 'Explore More'}
        </Link>
      </div>

      {ids.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white px-6 py-16 text-center">
          <ShoppingBag className="mx-auto mb-3 h-14 w-14 text-[#D8C5E0]" />
          <p className="text-base font-extrabold text-[#2E0030]">{t('wishlistEmpty')}</p>
          <p className="mt-1 text-xs text-[#6E5C6E]">
            {isBn ? 'পছন্দের পণ্যগুলোতে হার্ট আইকনে ট্যাপ করে এখানে সংরক্ষণ করুন।' : 'Tap the heart on products you love to save them here for quick checkout.'}
          </p>
          <Link
            href={`/${locale}/products`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#D9266E] px-6 py-2.5 text-sm font-extrabold text-white shadow-md"
          >
            {isBn ? 'শপিং শুরু করুন' : 'Start Shopping'}
          </Link>
        </div>
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-[#F3E9F4]" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white p-10 text-center text-sm text-[#6E5C6E]">
          {t('wishlistEmpty')}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.map((p) => {
            const price =
              user?.userType === 'wholesale'
                ? (p.pricing?.wholesale?.price ?? p.pricing?.retail?.price)
                : (p.pricing?.retail?.price ?? p.pricing?.wholesale?.price);
            const compareAt = p.pricing?.retail?.compareAt;
            const img = p.primaryImage ? getMediaUrl(p.primaryImage) : null;
            const isAdded = addedId === p.id;
            return (
              <li
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6D3B3] bg-white p-4 shadow-xs transition-all hover:border-[#830283]/45 hover:shadow-md"
              >
                <div className="flex gap-3.5">
                  <Link
                    href={`/${locale}/product/${p.id}`}
                    className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#EFE2CE] bg-[#FAF8F4]"
                  >
                    {img ? (
                      <img src={img} alt={p.title} className="h-full w-full object-cover" loading="lazy" />
                    ) : null}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/${locale}/product/${p.id}`}
                      className="line-clamp-2 text-sm font-extrabold text-[#2E0030] hover:text-[#830283] hover:underline"
                    >
                      {p.title}
                    </Link>
                    {price != null && (
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <span className="text-base font-black text-[#830283] tabular-nums">
                          {tc('taka')}
                          {Number(price).toLocaleString()}
                        </span>
                        {compareAt && Number(compareAt) > Number(price) && (
                          <span className="text-xs text-[#9A8B9A] line-through tabular-nums">
                            {tc('taka')}
                            {Number(compareAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="mt-1 text-[11px] font-bold text-emerald-700">
                      {(p.stock ?? 1) > 0 ? (isBn ? 'স্টকে আছে' : 'In Stock') : (isBn ? 'স্টক শেষ' : 'Out of Stock')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-[#F2E6D0] pt-3">
                  <button
                    type="button"
                    disabled={addCartMut.isPending || (p.stock != null && p.stock <= 0)}
                    onClick={() => addCartMut.mutate(p.id)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 disabled:opacity-50"
                    style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
                  >
                    {isAdded ? <Check className="h-4 w-4 text-[#FDE047]" /> : <ShoppingCart className="h-4 w-4" />}
                    {isAdded ? (isBn ? 'কার্টে যোগ হয়েছে' : 'Added to Cart') : (isBn ? 'কার্টে যোগ করুন' : 'Add to Cart')}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(p.id)}
                    title={isBn ? 'সরান' : 'Remove from wishlist'}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] text-[#6E5C6E] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
