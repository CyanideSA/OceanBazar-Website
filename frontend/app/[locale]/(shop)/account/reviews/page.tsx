'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Star, CheckCircle2, Clock, AlertCircle, ImagePlus, X, ShieldCheck, Sparkles } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ordersApi, productsApi, reviewsApi } from '@/lib/api';
import { cn } from '@/lib/utils';

const UPLOAD_URL = `${process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000'}/api/admin/upload`;

function ProductPicker({ value, query, onQuery, onChange }: {
  value: string;
  query: string;
  onQuery: (v: string) => void;
  onChange: (id: string) => void;
}) {
  const { data: catalog } = useQuery({
    queryKey: ['review-product-picker', query],
    queryFn: () => productsApi.list({ search: query || undefined, limit: 20 }).then((r) => r.data as { products?: Array<{ id: string; title?: string; titleEn?: string }> }),
  });
  const { data: orders } = useQuery({
    queryKey: ['review-order-products'],
    queryFn: () => ordersApi.list(1).then((r) => r.data).catch(() => ({ orders: [] })),
  });
  const fromOrders = ((orders as { orders?: Array<{ items?: Array<{ productId?: string; productTitle?: string; title?: string }> }> })?.orders || [])
    .flatMap((order) => order.items || [])
    .filter((item) => item.productId);
  const products = catalog?.products || [];
  const options = [
    ...fromOrders.map((item) => ({ id: String(item.productId), label: item.productTitle || item.title || String(item.productId) })),
    ...products.map((p) => ({ id: p.id, label: p.title || p.titleEn || p.id })),
  ].filter((opt, i, arr) => arr.findIndex((x) => x.id === opt.id) === i);

  return (
    <div className="mt-1.5 space-y-2">
      <input
        className="w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search products from your orders or catalog…"
      />
      <select
        className="w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Select a product</option>
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

type MyReview = {
  id: string;
  productId: string;
  productTitleEn: string;
  productTitleBn: string;
  rating: number;
  title: string | null;
  body: string | null;
  imageUrls: string[];
  verifiedPurchase: boolean;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
};

const STATUS_CFG = {
  pending:  { label: 'Pending moderation', Icon: Clock,        cls: 'text-amber-800 bg-amber-100 border border-amber-200' },
  approved: { label: 'Published',          Icon: CheckCircle2, cls: 'text-emerald-800 bg-emerald-100 border border-emerald-200' },
  rejected: { label: 'Not approved',       Icon: AlertCircle,  cls: 'text-rose-800 bg-rose-100 border border-rose-200' },
};

export default function AccountReviewsPage() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const qc = useQueryClient();

  const [productId, setProductId]       = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [rating, setRating]             = useState(5);
  const [title, setTitle]               = useState('');
  const [body, setBody]                 = useState('');
  const [imageUrls, setImageUrls]       = useState<string[]>([]);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [submitError, setSubmitError]   = useState('');
  const [submitOk, setSubmitOk]         = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => reviewsApi.me().then((r) => (r.data as { reviews: MyReview[] }).reviews),
  });

  const submitMutation = useMutation({
    mutationFn: () => reviewsApi.submit({
      productId: productId.trim(),
      rating,
      title: title.trim() || undefined,
      body: body.trim() || undefined,
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
    }),
    onSuccess: () => {
      setSubmitOk(true);
      setSubmitError('');
      setProductId(''); setTitle(''); setBody(''); setRating(5); setImageUrls([]);
      qc.invalidateQueries({ queryKey: ['my-reviews'] });
      setTimeout(() => setSubmitOk(false), 4000);
    },
    onError: (e: unknown) => {
      setSubmitError((e as { response?: { data?: { error?: string } } }).response?.data?.error ?? tc('error'));
    },
  });

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const remaining = 5 - imageUrls.length;
    const toUpload = files.slice(0, remaining);

    for (let i = 0; i < toUpload.length; i++) {
      setUploadingIdx(i);
      try {
        const fd = new FormData();
        fd.append('file', toUpload[i]);
        const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
        if (!res.ok) throw new Error('Upload failed');
        const json = await res.json();
        const url: string = json.url ?? json.secure_url ?? json.publicUrl ?? '';
        if (url) setImageUrls((prev) => [...prev, url]);
      } catch { /* skip */ }
    }
    setUploadingIdx(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const reviews = data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 rounded-[24px] border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE047]">
            <Star className="h-6 w-6 fill-current" />
          </div>
          <div>
            <h1 className="font-serif text-xl font-black sm:text-2xl">{t('reviewsTitle')}</h1>
            <p className="text-xs font-medium text-white/85">
              {isBn ? 'রিভিউ ও ছবি শেয়ার করে বোনাস ব্লুম পয়েন্ট জিতুন!' : 'Share product reviews & photos to earn bonus Bloom Points!'}
            </p>
          </div>
        </div>
        <span className="hidden items-center gap-1 rounded-full bg-[#FDE047] px-3 py-1 text-xs font-black text-[#4B004B] sm:inline-flex">
          <Sparkles className="h-3.5 w-3.5" /> +Bloom Points
        </span>
      </div>

      {/* Submit form */}
      <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6">
        <h2 className="mb-4 text-base font-extrabold text-[#2E0030] sm:text-lg">{t('writeReview')}</h2>

        {submitOk && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Review submitted — pending moderation.
          </div>
        )}
        {submitError && (
          <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{submitError}</p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">Product *</span>
            <ProductPicker value={productId} query={productQuery} onQuery={setProductQuery} onChange={setProductId} />
          </label>

          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">{t('rating')} *</span>
            <div className="mt-1.5 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="rounded-lg p-1 transition hover:scale-110"
                  aria-label={`${n} stars`}
                >
                  <Star className={cn('h-7 w-7 transition-colors', n <= rating ? 'fill-amber-400 text-amber-400' : 'text-[#D8C5E0]')} />
                </button>
              ))}
              <span className="ml-1.5 text-sm font-black text-[#4B004B]">{rating}/5</span>
            </div>
          </label>

          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">Title (optional)</span>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short summary…"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">{t('reviewBody')}</span>
            <textarea
              className="mt-1.5 min-h-[96px] w-full resize-none rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share your honest experience with this product…"
            />
          </label>

          <div className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-extrabold text-[#4B004B]">Photos (up to 5, optional)</span>
            <div className="flex flex-wrap gap-2">
              {imageUrls.map((url, idx) => (
                <div key={idx} className="relative h-20 w-20 overflow-hidden rounded-xl border border-[#E6D3B3] bg-[#FAF8F4]">
                  <img src={url} alt={`Review photo ${idx + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white hover:bg-rose-600"
                    aria-label="Remove photo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {uploadingIdx !== null && (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-[#E6D3B3] bg-[#FAF8F4] animate-pulse">
                  <span className="text-[11px] font-bold text-[#830283]">Uploading…</span>
                </div>
              )}
              {imageUrls.length < 5 && uploadingIdx === null && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#E6D3B3] bg-[#FAF8F4] text-[#830283] transition hover:border-[#830283] hover:bg-[#FAF5FF]"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span className="text-[10px] font-extrabold">Add Photo</span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} />
          </div>
        </div>

        <button
          type="button"
          disabled={!productId.trim() || submitMutation.isPending || uploadingIdx !== null}
          onClick={() => submitMutation.mutate()}
          className="mt-5 min-h-[44px] rounded-xl px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
          style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
        >
          {submitMutation.isPending ? tc('loading') : t('submitReview')}
        </button>
      </div>

      {/* Review list */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#F3E9F4]" />)}
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white p-10 text-center text-sm font-medium text-[#6E5C6E]">
          {t('reviewsEmpty')}
        </div>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => {
            const cfg = STATUS_CFG[r.status] ?? STATUS_CFG.pending;
            return (
              <li key={r.id} className="rounded-2xl border border-[#E6D3B3] bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/${locale}/product/${r.productId}`} className="font-extrabold text-[#4B004B] hover:text-[#830283] hover:underline">
                        {isBn ? r.productTitleBn : r.productTitleEn}
                      </Link>
                      {r.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          <ShieldCheck className="h-3 w-3" /> Verified Purchase
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: r.rating }).map((_, i) => (
                          <Star key={i} className="h-4 w-4 fill-current" />
                        ))}
                      </span>
                      <span className="text-xs font-bold text-[#6E5C6E]">{r.rating}/5</span>
                    </div>
                    {r.title && <p className="mt-1.5 text-sm font-bold text-[#2E0030]">{r.title}</p>}
                    {r.body && <p className="mt-1 text-sm text-[#6E5C6E] whitespace-pre-wrap">{r.body}</p>}
                    {r.imageUrls?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {r.imageUrls.map((url, i) => (
                          <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                            <img src={url} alt={`Review ${i + 1}`} className="h-14 w-14 rounded-xl border border-[#E6D3B3] object-cover" />
                          </a>
                        ))}
                      </div>
                    )}
                    <p className="mt-2 text-[11px] font-medium text-[#9A8B9A]">{new Date(r.createdAt).toLocaleDateString()}</p>
                  </div>
                  <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold', cfg.cls)}>
                    <cfg.Icon className="h-3.5 w-3.5" />
                    {cfg.label}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
