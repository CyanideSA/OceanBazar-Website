'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  RefreshCcw, ShoppingBag, Package, Camera, CheckCircle2,
  Clock, XCircle, AlertCircle, ChevronRight, ArrowRight,
  Truck, CreditCard, Banknote,
} from 'lucide-react';
import { returnsApi, ordersApi } from '@/lib/api';
import { cn } from '@/lib/utils';

type OrderRow = {
  id: string;
  orderNumber?: string;
  status: string;
  total?: number;
  createdAt: string;
  items: Array<{ productId: string; title: string; quantity: number; unitPrice: number }>;
};

type ReturnRequest = {
  id: string;
  subject: string;
  status: string;
  updatedAt: string;
  orderId?: string | null;
  productId?: string | null;
  refundAmount?: number;
  messages?: Array<{ message: string; createdAt: string; senderRole?: string }>;
};

const RETURN_REASONS = [
  { value: 'Wrong item received',        en: 'Wrong item received',        bn: 'ভুল পণ্য এসেছে' },
  { value: 'Item damaged or defective',  en: 'Item damaged or defective',  bn: 'পণ্য ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ' },
  { value: 'Item not as described',      en: 'Item not as described',      bn: 'বর্ণনার সাথে পণ্যের মিল নেই' },
  { value: 'Changed my mind',            en: 'Changed my mind',            bn: 'মতামত পরিবর্তন করেছি' },
  { value: 'Duplicate order',            en: 'Duplicate order',            bn: 'ভুলবশত ডুপ্লিকেট অর্ডার হয়েছে' },
  { value: 'Other',                      en: 'Other',                      bn: 'অন্যান্য কারণ' },
];

const STATUS_CONFIG: Record<
  string,
  { labelEn: string; labelBn: string; icon: React.ElementType; cls: string; descEn: string; descBn: string }
> = {
  pending: {
    labelEn: 'Pending Review',
    labelBn: 'পর্যালোচনাধীন',
    icon: AlertCircle,
    cls: 'bg-blue-50 text-blue-700 border border-blue-200',
    descEn: 'Our team is reviewing your request.',
    descBn: 'আমাদের টিম আপনার রিটার্ন অনুরোধটি পর্যালোচনা করছে।',
  },
  approved: {
    labelEn: 'Approved',
    labelBn: 'অনুমোদিত',
    icon: CheckCircle2,
    cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    descEn: 'Approved — pickup is being arranged.',
    descBn: 'অনুমোদিত হয়েছে — কুরিয়ার পিকআপের ব্যবস্থা করা হচ্ছে।',
  },
  courier_booked: {
    labelEn: 'Pickup Booked',
    labelBn: 'পিকআপ বুকড',
    icon: Truck,
    cls: 'bg-amber-50 text-amber-800 border border-amber-200',
    descEn: 'A courier has been booked to pick up your item.',
    descBn: 'আপনার পণ্য পিকআপ করার জন্য কুরিয়ার বুক করা হয়েছে।',
  },
  received: {
    labelEn: 'Received',
    labelBn: 'পণ্য গৃহীত',
    icon: Package,
    cls: 'bg-amber-50 text-amber-800 border border-amber-200',
    descEn: 'Your item arrived at our warehouse and is queued for inspection.',
    descBn: 'আপনার পণ্য আমাদের ওয়্যারহাউসে পৌঁছেছে এবং যাচাইয়ের জন্য অপেক্ষমাণ।',
  },
  under_review: {
    labelEn: 'Under Inspection',
    labelBn: 'যাচাই চলছে',
    icon: Clock,
    cls: 'bg-amber-50 text-amber-800 border border-amber-200',
    descEn: 'Our team is inspecting the returned item.',
    descBn: 'আমাদের টিম ফেরত আসা পণ্যটি যাচাই করছে।',
  },
  refund_eligible: {
    labelEn: 'Refund Eligible',
    labelBn: 'রিফান্ডের যোগ্য',
    icon: Banknote,
    cls: 'bg-primary/10 text-primary border border-primary/25',
    descEn: 'Approved for refund — please submit your payment details below.',
    descBn: 'রিফান্ডের জন্য অনুমোদিত — অনুগ্রহ করে নিচে আপনার পেমেন্ট তথ্য জমা দিন।',
  },
  refunded: {
    labelEn: 'Refunded',
    labelBn: 'রিফান্ড সম্পন্ন',
    icon: CheckCircle2,
    cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    descEn: 'Your refund has been sent.',
    descBn: 'আপনার রিফান্ড সফলভাবে পাঠানো হয়েছে।',
  },
  rejected: {
    labelEn: 'Rejected',
    labelBn: 'প্রত্যাখ্যাত',
    icon: XCircle,
    cls: 'bg-rose-50 text-rose-700 border border-rose-200',
    descEn: 'This return request was not approved.',
    descBn: 'এই রিটার্ন অনুরোধটি অনুমোদিত হয়নি।',
  },
  closed: {
    labelEn: 'Closed',
    labelBn: 'বন্ধ',
    icon: XCircle,
    cls: 'bg-muted text-muted-foreground border border-border',
    descEn: 'This return request has been closed.',
    descBn: 'এই রিটার্ন অনুরোধটি বন্ধ করা হয়েছে।',
  },
};

const PROGRESS_STATUSES = ['pending', 'approved', 'courier_booked', 'received', 'under_review', 'refund_eligible', 'refunded'];
const PROGRESS_STEPS = [
  { en: 'Submitted',       bn: 'জমা হয়েছে' },
  { en: 'Approved',        bn: 'অনুমোদিত' },
  { en: 'Pickup Booked',   bn: 'পিকআপ বুকড' },
  { en: 'Received',        bn: 'গৃহীত' },
  { en: 'Inspection',      bn: 'যাচাই' },
  { en: 'Refund Eligible', bn: 'রিফান্ড যোগ্য' },
  { en: 'Refunded',        bn: 'রিফান্ড সম্পন্ন' },
];

const REFUND_METHODS = [
  { value: 'bkash',         en: 'bKash',         bn: 'বিকাশ (bKash)' },
  { value: 'nagad',         en: 'Nagad',         bn: 'নগদ (Nagad)' },
  { value: 'rocket',        en: 'Rocket',        bn: 'রকেট (Rocket)' },
  { value: 'bank_transfer', en: 'Bank Transfer', bn: 'ব্যাংক ট্রান্সফার' },
];

const ORDER_STATUS_BN: Record<string, string> = {
  pending: 'পেন্ডিং',
  confirmed: 'নিশ্চিত',
  processing: 'প্রসেসিং',
  ready_to_ship: 'শিপিংয়ের জন্য প্রস্তুত',
  shipped: 'শিপড',
  delivered: 'ডেলিভার্ড',
  cancelled: 'বাতিল',
  returned: 'রিটার্নড',
};

function RefundAccountForm({
  returnId,
  isBn,
  onSubmitted,
}: {
  returnId: string;
  isBn: boolean;
  onSubmitted: () => void;
}) {
  const [method, setMethod] = useState(REFUND_METHODS[0].value);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [bankName, setBankName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      returnsApi.submitRefundAccount(returnId, {
        method,
        accountNumber,
        accountName: accountName || undefined,
        bankName: method === 'bank_transfer' ? bankName || undefined : undefined,
        notes: notes || undefined,
      }),
    onSuccess: () => {
      setSubmitted(true);
      onSubmitted();
    },
    onError: (e: unknown) => {
      setError(
        (e as { response?: { data?: { error?: string } } }).response?.data?.error ??
          (isBn ? 'পেমেন্ট তথ্য জমা দেওয়া যায়নি।' : 'Failed to submit payment details.'),
      );
    },
  });

  if (submitted) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 leading-relaxed">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        {isBn
          ? 'পেমেন্ট তথ্য জমা হয়েছে — আমরা শীঘ্রই আপনার রিফান্ড প্রসেস করব।'
          : "Payment details submitted — we'll process your refund shortly."}
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <Banknote className="h-4 w-4 text-primary" />
        {isBn ? 'আপনার রিফান্ড পেমেন্ট তথ্য জমা দিন' : 'Submit your refund payment details'}
      </p>
      {error && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs font-semibold text-muted-foreground">
            {isBn ? 'পেমেন্ট মাধ্যম *' : 'Method *'}
          </label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {REFUND_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {isBn ? m.bn : m.en}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">
            {method === 'bank_transfer'
              ? isBn ? 'ব্যাংক অ্যাকাউন্ট নম্বর *' : 'Account Number *'
              : isBn ? 'মোবাইল ওয়ালেট নম্বর *' : 'Wallet Number *'}
          </label>
          <input
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder={
              method === 'bank_transfer'
                ? isBn ? 'যেমন: 0123456789' : 'e.g. 0123456789'
                : isBn ? 'যেমন: 01712345678' : 'e.g. 01712345678'
            }
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground">
            {isBn ? 'অ্যাকাউন্ট হোল্ডারের নাম' : 'Account Holder Name'}
          </label>
          <input
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
        </div>
        {method === 'bank_transfer' && (
          <div>
            <label className="text-xs font-semibold text-muted-foreground">
              {isBn ? 'ব্যাংকের নাম' : 'Bank Name'}
            </label>
            <input
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
        )}
      </div>
      <div>
        <label className="text-xs font-semibold text-muted-foreground">
          {isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Notes (optional)'}
        </label>
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
      </div>
      <button
        type="button"
        disabled={!accountNumber || mutation.isPending}
        onClick={() => mutation.mutate()}
        className="w-full min-h-[44px] rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50"
      >
        {mutation.isPending
          ? isBn ? 'জমা হচ্ছে…' : 'Submitting…'
          : isBn ? 'পেমেন্ট তথ্য জমা দিন' : 'Submit Payment Details'}
      </button>
    </div>
  );
}

function ReturnStatusCard({
  req,
  isBn,
  onRefundInfoSubmitted,
}: {
  req: ReturnRequest;
  isBn: boolean;
  onRefundInfoSubmitted: () => void;
}) {
  const cfg = STATUS_CONFIG[req.status] ?? STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  const isTerminalAlt = req.status === 'rejected' || req.status === 'closed';
  const stepIdx = PROGRESS_STATUSES.indexOf(req.status);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
      <div className="flex items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{req.subject}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {req.orderId && (
              <span className="flex items-center gap-1">
                <ShoppingBag className="h-3 w-3" />
                {req.orderId}
              </span>
            )}
            {req.productId && (
              <span className="flex items-center gap-1">
                <Package className="h-3 w-3" />
                {req.productId}
              </span>
            )}
            <span>{new Date(req.updatedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-GB')}</span>
          </div>
        </div>
        <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', cfg.cls)}>
          <Icon className="h-3 w-3" />
          {isBn ? cfg.labelBn : cfg.labelEn}
        </span>
      </div>

      {!isTerminalAlt && stepIdx >= 0 && (
        <div className="relative border-t border-border bg-muted/20 px-5 py-4">
          <div className="flex items-center justify-between">
            {PROGRESS_STEPS.map((s, i) => (
              <div key={s.en} className="relative flex flex-1 flex-col items-center gap-1">
                <div
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold',
                    i < stepIdx
                      ? 'bg-emerald-500 text-white'
                      : i === stepIdx
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                  )}
                >
                  {i < stepIdx ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                </div>
                <span
                  className={cn(
                    'hidden text-center text-xs sm:block',
                    i <= stepIdx ? 'font-semibold text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {isBn ? s.bn : s.en}
                </span>
                {i < PROGRESS_STEPS.length - 1 && (
                  <div className={cn('absolute top-3 h-0.5 w-full', i < stepIdx ? 'bg-emerald-500' : 'bg-border')} />
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
            {isBn ? cfg.descBn : cfg.descEn}
          </p>
        </div>
      )}

      {isTerminalAlt && (
        <div className="border-t border-border bg-muted/20 px-5 py-3">
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            {isBn ? cfg.descBn : cfg.descEn}
          </p>
        </div>
      )}

      {req.status === 'refund_eligible' && (
        <div className="border-t border-border px-5 py-4">
          <RefundAccountForm returnId={req.id} isBn={isBn} onSubmitted={onRefundInfoSubmitted} />
        </div>
      )}
    </div>
  );
}

export default function ReturnsPage() {
  const locale = useLocale();
  const isBn = locale === 'bn';
  const tc = useTranslations('common');

  const [step, setStep] = useState<'start' | 'form' | 'submitted'>('start');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [reason, setReason] = useState(RETURN_REASONS[0].value);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');

  const { data: ordersData } = useQuery({
    queryKey: ['orders-for-return'],
    queryFn: () => ordersApi.list().then((r) => r.data as { orders: OrderRow[] }),
  });

  const { data: returnsData, refetch } = useQuery({
    queryKey: ['my-returns'],
    queryFn: () => returnsApi.list().then((r) => r.data as { returns: ReturnRequest[] }),
  });

  const returnMutation = useMutation({
    mutationFn: () =>
      returnsApi.create({
        orderId: selectedOrderId,
        reason,
        reasonCategory: reason,
        description: details || undefined,
      }),
    onSuccess: async () => {
      setStep('submitted');
      await refetch();
    },
    onError: (e: unknown) => {
      setError(
        (e as { response?: { data?: { error?: string } } }).response?.data?.error ??
          (isBn ? 'রিটার্ন অনুরোধ জমা দেওয়া যায়নি।' : 'Failed to submit return request.'),
      );
    },
  });

  const orders = ordersData?.orders ?? [];
  const returnTickets: ReturnRequest[] = (returnsData?.returns ?? []).map((r: any) => ({
    id: r.id,
    subject: r.reason || (isBn ? 'রিটার্ন অনুরোধ' : 'Return Request'),
    status: r.status,
    updatedAt: r.updated_at,
    orderId: r.order_id,
    productId: null,
    refundAmount: r.refund_amount != null ? Number(r.refund_amount) : undefined,
  }));

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Luxury Blooming Buy Header Banner */}
      <div
        className="relative mb-8 overflow-hidden rounded-[26px] border border-[#F2E4C6]/50 px-6 py-7 text-white shadow-[0_20px_50px_-16px_rgba(75,0,75,0.50)] sm:px-8 sm:py-9"
        style={{
          background: 'linear-gradient(108deg, #3A003A 0%, #6D036D 50%, #D9266E 100%)',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-25 blur-2xl"
          style={{ background: 'radial-gradient(circle, #FDE047 0%, transparent 70%)' }}
        />
        <span className="relative inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/45 bg-black/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#FDE047]">
          Blooming Buy Care
        </span>
        <h1 className={cn('relative mt-3 flex items-center gap-2.5 font-serif text-2xl font-extrabold text-white sm:text-3xl', isBn && 'leading-[1.5]')}>
          <RefreshCcw className="h-6 w-6 text-[#FDE047]" />
          {isBn ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refunds'}
        </h1>
        <p className={cn('relative mt-2 max-w-2xl text-sm text-[#FCE7F3]', isBn && 'leading-[1.7]')}>
          {isBn
            ? 'রিটার্ন অনুরোধ শুরু করুন, স্ট্যাটাস ট্র্যাক করুন বা আমাদের রিটার্ন নীতিমালা দেখুন। ডেলিভারির ৭ দিনের মধ্যে পণ্য ফেরত দেওয়া যাবে।'
            : 'Initiate a return, track status, or check our return policy. Items must be returned within 7 days of delivery.'}
        </p>
      </div>

      {/* Policy quick-ref */}
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: Clock,
            color: 'text-[#830283]',
            bg: 'bg-[#FAF5FF] border border-[#EAD4F5]',
            label: isBn ? '৭ দিনের রিটার্ন সময়সীমা' : '7-day window',
            sub: isBn ? 'ডেলিভারি নিশ্চিত হওয়ার তারিখ থেকে' : 'From confirmed delivery date',
          },
          {
            icon: Package,
            color: 'text-[#9A742A]',
            bg: 'bg-[#FFF8EC] border border-[#EED9B3]',
            label: isBn ? 'অব্যবহৃত ও আসল প্যাকেজিং' : 'Unused & packaged',
            sub: isBn ? 'আসল অবস্থায় থাকা আবশ্যক' : 'Original condition required',
          },
          {
            icon: CreditCard,
            color: 'text-emerald-700',
            bg: 'bg-emerald-50 border border-emerald-200',
            label: isBn ? '৩–৫ কর্মদিবসে রিফান্ড' : 'Refund in 3–5 days',
            sub: isBn ? 'পণ্য যাচাই সম্পন্ন হওয়ার পর' : 'After inspection passes',
          },
        ].map((c) => (
          <div key={c.label} className="flex items-center gap-3 rounded-2xl border border-[#EAD9BC] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(75,0,75,0.14)]">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.bg}`}>
              <c.icon className={`h-4.5 w-4.5 ${c.color}`} />
            </div>
            <div>
              <p className={cn('text-sm font-extrabold text-[#4B004B]', isBn && 'leading-[1.5]')}>{c.label}</p>
              <p className={cn('text-xs text-[#6B546B]', isBn && 'leading-[1.6]')}>{c.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Main content */}
      {step === 'submitted' ? (
        <div className="mb-8 flex flex-col items-center gap-4 rounded-2xl border border-emerald-300 bg-emerald-50/60 px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-7 w-7 text-emerald-700" />
          </div>
          <h2 className="text-xl font-bold text-foreground">
            {isBn ? 'রিটার্ন অনুরোধ জমা হয়েছে' : 'Return Request Submitted'}
          </h2>
          <p className={cn('max-w-sm text-sm text-muted-foreground', isBn && 'leading-[1.7]')}>
            {isBn
              ? 'আমাদের টিম ১–২ কর্মদিবসের মধ্যে আপনার অনুরোধ পর্যালোচনা করে পরবর্তী ধাপ জানিয়ে দেবে।'
              : 'Our team will review your request within 1–2 business days and contact you with next steps.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href={`/${locale}/tickets`}
              className="rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground"
            >
              {isBn ? 'সাপোর্ট টিকেট দেখুন' : 'View Tickets'}
            </Link>
            <button
              type="button"
              onClick={() => {
                setStep('start');
                setSelectedOrderId('');
                setSelectedProductId('');
                setReason(RETURN_REASONS[0].value);
                setDetails('');
              }}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground"
            >
              {isBn ? 'নতুন রিটার্ন' : 'New Return'}
            </button>
          </div>
        </div>
      ) : step === 'form' ? (
        <div className="mb-8 rounded-2xl border border-primary/20 bg-card p-6 shadow-soft">
          <h2 className="mb-5 text-lg font-semibold text-foreground">
            {isBn ? 'রিটার্ন অনুরোধের বিবরণ' : 'Return Request Details'}
          </h2>

          {error && (
            <p className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>
          )}

          <div className="space-y-4">
            {/* Order select */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                {isBn ? 'অর্ডার নির্বাচন করুন *' : 'Select Order *'}
              </label>
              <div className="relative mt-1">
                <ShoppingBag className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                {orders.length > 0 ? (
                  <select
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background py-2.5 pl-8 pr-4 text-sm"
                  >
                    <option value="">{isBn ? 'একটি অর্ডার নির্বাচন করুন…' : 'Select an order...'}</option>
                    {orders.map((o) => {
                      const st = isBn ? ORDER_STATUS_BN[o.status] || o.status : o.status;
                      return (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber || o.id} — {new Date(o.createdAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-GB')} ({st})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    placeholder={isBn ? 'আপনার অর্ডার আইডি লিখুন (যেমন: OB-1234)' : 'Enter your Order ID (e.g. OB-1234)'}
                    className="w-full rounded-xl border border-border bg-background py-2.5 pl-8 pr-4 text-sm"
                  />
                )}
              </div>
            </div>

            {/* Product ID */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                {isBn ? 'পণ্য আইডি (ঐচ্ছিক)' : 'Product ID (optional)'}
              </label>
              <div className="relative mt-1">
                <Package className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  placeholder={isBn ? 'অর্ডারের নির্দিষ্ট কোনো পণ্য ফেরত দিতে চাইলে লিখুন' : 'If returning a specific item from the order'}
                  className="w-full rounded-xl border border-border bg-background py-2.5 pl-8 pr-4 text-sm"
                />
              </div>
            </div>

            {/* Reason */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                {isBn ? 'রিটার্নের কারণ *' : 'Return Reason *'}
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm"
              >
                {RETURN_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {isBn ? r.bn : r.en}
                  </option>
                ))}
              </select>
            </div>

            {/* Additional details */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                {isBn ? 'অতিরিক্ত বিবরণ' : 'Additional Details'}
              </label>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                placeholder={
                  isBn
                    ? 'সমস্যাটি বিস্তারিত লিখুন। পণ্য ক্ষতিগ্রস্ত অবস্থায় এলে তা উল্লেখ করুন।'
                    : 'Describe the issue in more detail. Mention if the item arrived damaged.'
                }
                className="mt-1 w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed"
              />
            </div>

            {/* Photo note */}
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p className={cn('text-xs text-amber-900', isBn && 'leading-[1.65]')}>
                {isBn
                  ? 'পণ্য ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ হলে উপরের বিবরণে উল্লেখ করুন। আমাদের টিম টিকেট রিপ্লাইয়ের মাধ্যমে ছবি চাইতে পারে।'
                  : 'If the item is damaged or defective, mention it in the details above. Our team may follow up to request photos via ticket reply.'}
              </p>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={!selectedOrderId || returnMutation.isPending}
                onClick={() => returnMutation.mutate()}
                className="min-h-[46px] flex-1 rounded-xl bg-primary py-3 text-sm font-bold text-primary-foreground disabled:opacity-50"
              >
                {returnMutation.isPending
                  ? tc('loading')
                  : isBn ? 'রিটার্ন অনুরোধ জমা দিন' : 'Submit Return Request'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('start');
                  setError('');
                }}
                className="min-h-[46px] rounded-xl border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground"
              >
                {isBn ? 'পেছনে যান' : 'Back'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Start screen */
        <div className="mb-8 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setStep('form')}
            className="flex flex-col items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-6 text-left shadow-soft transition-all hover:border-primary/40 hover:shadow-soft-md"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
              <RefreshCcw className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-bold text-foreground">
                {isBn ? 'নতুন রিটার্ন শুরু করুন' : 'Initiate a Return'}
              </p>
              <p className={cn('mt-1 text-sm text-muted-foreground', isBn && 'leading-[1.65]')}>
                {isBn
                  ? 'ডেলিভারি হওয়া অর্ডারের জন্য নতুন রিটার্ন বা এক্সচেঞ্জ অনুরোধ শুরু করুন।'
                  : 'Start a new return or exchange request for a delivered order.'}
              </p>
            </div>
            <span className="mt-auto flex items-center gap-1 text-sm font-semibold text-primary">
              {isBn ? 'রিটার্ন শুরু করুন' : 'Start return'} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <Link
            href={`/${locale}/tickets`}
            className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-6 shadow-soft transition-all hover:border-primary/20 hover:shadow-soft-md"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
              <Truck className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="font-bold text-foreground">
                {isBn ? 'চলমান রিটার্ন ট্র্যাক করুন' : 'Track Existing Return'}
              </p>
              <p className={cn('mt-1 text-sm text-muted-foreground', isBn && 'leading-[1.65]')}>
                {isBn
                  ? 'পূর্বে জমা দেওয়া রিটার্ন অনুরোধের বর্তমান অবস্থা দেখুন।'
                  : 'View the status of a previously submitted return request.'}
              </p>
            </div>
            <span className="mt-auto flex items-center gap-1 text-sm font-semibold text-primary">
              {isBn ? 'টিকেট দেখুন' : 'View tickets'} <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      )}

      {/* Active return tickets */}
      {returnTickets.length > 0 && (
        <section>
          <h2 className="mb-4 font-bold text-foreground">
            {isBn ? 'আপনার রিটার্ন অনুরোধসমূহ' : 'Your Return Requests'}
          </h2>
          <div className="space-y-4">
            {returnTickets.map((req) => (
              <ReturnStatusCard key={req.id} req={req} isBn={isBn} onRefundInfoSubmitted={() => refetch()} />
            ))}
          </div>
        </section>
      )}

      {/* Policy links */}
      <div className="mt-10 flex flex-wrap gap-3 border-t border-border pt-6 text-sm text-muted-foreground">
        <span>{isBn ? 'নীতিমালা রেফারেন্স:' : 'Policy reference:'}</span>
        <Link href={`/${locale}/policies/returns`} className="font-semibold text-primary hover:underline">
          {isBn ? 'রিটার্ন পলিসি' : 'Return Policy'}
        </Link>
        <Link href={`/${locale}/policies/refunds`} className="font-semibold text-primary hover:underline">
          {isBn ? 'রিফান্ড পলিসি' : 'Refund Policy'}
        </Link>
        <Link href={`/${locale}/support`} className="font-semibold text-primary hover:underline">
          {isBn ? 'সাপোর্ট সেন্টার' : 'Support Center'}
        </Link>
      </div>
    </div>
  );
}
