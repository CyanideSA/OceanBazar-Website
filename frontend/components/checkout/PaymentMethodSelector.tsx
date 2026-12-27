'use client';

import { useLocale, useTranslations } from 'next-intl';
import { CheckCircle2, CreditCard, Info, Truck } from 'lucide-react';
import { COD_LIMIT } from '@/lib/pricing';
import { cn } from '@/lib/utils';

export type PaymentMethodId = 'sslcommerz' | 'cod';

interface Props {
  orderTotal: number;
  selected: string;
  onSelect: (method: string) => void;
}

export default function PaymentMethodSelector({ orderTotal, selected, onSelect }: Props) {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const codAllowed = orderTotal <= COD_LIMIT;

  const options: Array<{
    id: PaymentMethodId;
    label: string;
    badge: string;
    sublabel: string;
    icon: typeof CreditCard;
    disabled: boolean;
  }> = [
    {
      id: 'cod',
      label: isBn ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)',
      badge: isBn ? 'সবচেয়ে জনপ্রিয়' : 'RECOMMENDED',
      sublabel: isBn
        ? 'পণ্য হাতে পেয়ে দেখে তারপর টাকা দিন'
        : 'Inspect your parcel & pay cash at your doorstep',
      icon: Truck,
      disabled: !codAllowed,
    },
    {
      id: 'sslcommerz',
      label: isBn ? 'অনলাইন পেমেন্ট' : 'Online Payment',
      badge: isBn ? 'শীঘ্রই আসছে' : 'COMING SOON',
      sublabel: isBn
        ? 'বর্তমানে শুধু ক্যাশ অন ডেলিভারি চালু আছে'
        : 'Currently disabled — Cash on Delivery only',
      icon: CreditCard,
      disabled: true,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {options.map((option) => {
        const isSelected = selected === option.id;
        const Icon = option.icon;
        return (
          <button
            key={option.id}
            type="button"
            disabled={option.disabled}
            onClick={() => !option.disabled && onSelect(option.id)}
            className={cn(
              'relative flex w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left transition-all min-h-[88px]',
              isSelected && !option.disabled
                ? 'border-emerald-600 bg-gradient-to-br from-emerald-50 via-white to-[#FAF8F4] shadow-md ring-2 ring-emerald-500/20'
                : option.disabled
                  ? 'cursor-not-allowed border-[#E9E2D8] bg-[#F7F4EF] opacity-60'
                  : 'border-[#E7DCC8] bg-white hover:border-[#4B004B]/40',
            )}
          >
            <span
              className={cn(
                'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-sm',
                option.id === 'cod'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                  : 'bg-[#EDE7F1] text-[#6E5A7A]',
              )}
            >
              <Icon className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'text-[15px] font-extrabold leading-snug',
                    option.disabled ? 'text-[#7A6B85]' : 'text-[#1E1326]',
                  )}
                >
                  {option.label}
                </span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider',
                    option.id === 'cod'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#E5DCEB] text-[#6E5A7A]',
                  )}
                >
                  {option.badge}
                </span>
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-[#5A4766]">{option.sublabel}</span>
              {option.id === 'cod' && !codAllowed && (
                <span className="mt-1 flex items-start gap-1 text-xs font-semibold text-amber-700">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {t('codDisabledMsg')} {tc('taka')}{COD_LIMIT.toLocaleString()}
                </span>
              )}
            </span>
            {isSelected && !option.disabled && (
              <CheckCircle2 className="h-6 w-6 shrink-0 self-center text-emerald-600" />
            )}
          </button>
        );
      })}
    </div>
  );
}
