'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { profileApi } from '@/lib/api';
import type { SavedAddress } from '@/types';
import { cn } from '@/lib/utils';

const emptyForm = {
  label: '',
  line1: '',
  line2: '',
  city: '',
  district: '',
  postalCode: '',
  isDefault: false,
};

export default function AddressBookPanel() {
  const t = useTranslations('checkout');
  const ta = useTranslations('account');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'list' | 'add' | 'edit'>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saveError, setSaveError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => profileApi.addresses().then((r) => r.data.addresses as SavedAddress[]),
  });
  const addresses = data ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['addresses'] });

  const createMut = useMutation({
    mutationFn: async () => (await profileApi.addAddress({ ...form, line2: '' })).data,
    onSuccess: () => {
      setSaveError('');
      invalidate();
      setMode('list');
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      setSaveError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not save address.');
    },
  });

  const updateMut = useMutation({
    mutationFn: async () => (await profileApi.updateAddress(editId!, { ...form, line2: '' })).data,
    onSuccess: () => {
      setSaveError('');
      invalidate();
      setMode('list');
      setEditId(null);
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      setSaveError((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Could not update address.');
    },
  });

  const setDefaultMut = useMutation({
    mutationFn: async (addr: SavedAddress) => (await profileApi.updateAddress(addr.id, { isDefault: true })).data,
    onSuccess: () => invalidate(),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => profileApi.deleteAddress(id),
    onSuccess: () => invalidate(),
  });

  function startAdd() {
    setSaveError('');
    setForm({ ...emptyForm, label: isBn ? 'বাসা' : 'Home', isDefault: addresses.length === 0 });
    setEditId(null);
    setMode('add');
  }

  function startEdit(addr: SavedAddress) {
    setSaveError('');
    setEditId(addr.id);
    setForm({
      label: addr.label,
      line1: [addr.line1, addr.line2].filter(Boolean).join(', '),
      line2: '',
      city: addr.city,
      district: addr.district,
      postalCode: addr.postalCode ?? '',
      isDefault: addr.isDefault,
    });
    setMode('edit');
  }

  if (mode === 'add' || mode === 'edit') {
    const isPending = createMut.isPending || updateMut.isPending;
    return (
      <div className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6">
        <h3 className="mb-4 text-lg font-extrabold text-[#2E0030]">
          {mode === 'add' ? t('addAddress') : t('editAddress')}
        </h3>
        {saveError ? (
          <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
            {saveError}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">{t('addrLabel')} *</span>
            <p className="mt-0.5 text-[11px] text-[#7A667A]">
              {isBn ? 'উদাহরণ: বাসা, অফিস, অথবা বাবার বাড়ি' : 'e.g. Home, Office, or Parents House'}
            </p>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              placeholder="Home"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">
              {isBn ? 'সম্পূর্ণ ঠিকানা *' : 'Full Address *'}
            </span>
            <p className="mt-0.5 text-[11px] text-[#7A667A]">
              {isBn ? 'বাড়ি নং, রোড নং, ফ্ল্যাট ও এলাকার নাম (যেমন: বাসা ১২, রোড ৫, ধানমন্ডি)' : 'House, road, flat & neighborhood (e.g. House 12, Road 5, Dhanmondi)'}
            </p>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={form.line1}
              onChange={(e) => setForm((f) => ({ ...f, line1: e.target.value }))}
              placeholder="House 12, Road 5, Dhanmondi"
            />
          </label>

          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">{t('addrDistrict')} *</span>
            <p className="mt-0.5 text-[11px] text-[#7A667A]">{isBn ? 'যেমন: ঢাকা, চট্টগ্রাম, সিলেট' : 'e.g. Dhaka, Chattogram, Sylhet'}</p>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={form.district}
              onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
              placeholder="Dhaka"
            />
          </label>

          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">{t('addrCity')} *</span>
            <p className="mt-0.5 text-[11px] text-[#7A667A]">{isBn ? 'শহর বা থানা (যেমন: উত্তরা, মিরপুর)' : 'City or Thana (e.g. Uttara, Mirpur)'}</p>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              placeholder="Dhanmondi"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">
              {t('addrPostal')} <span className="font-normal text-[#8A7A8A]">({isBn ? 'ঐচ্ছিক' : 'Optional'})</span>
            </span>
            <p className="mt-0.5 text-[11px] text-[#7A667A]">{isBn ? '৪ সংখ্যার পোস্ট কোড (যেমন: ১২০৯)' : '4-digit postal code if known (e.g. 1209)'}</p>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={form.postalCode}
              onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
              placeholder="1209"
            />
          </label>

          <label className="flex items-center gap-2.5 sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#830283]"
              checked={form.isDefault}
              onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
            />
            <span className="text-sm font-bold text-[#2E0030]">{t('addrDefault')}</span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!form.label.trim() || !form.line1.trim() || !form.city.trim() || !form.district.trim() || isPending}
            onClick={() => {
              setSaveError('');
              if (mode === 'add') createMut.mutate();
              else updateMut.mutate();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
            style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {t('saveAddress')}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              setEditId(null);
            }}
            className="min-h-[44px] rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-5 py-2.5 text-sm font-bold text-[#4B004B] hover:bg-[#F3EBF5]"
          >
            {tc('cancel')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE68A]">
            <MapPin className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-serif text-xl font-black sm:text-2xl">{ta('addressBookTitle')}</h2>
            <p className="text-xs font-medium text-white/85">
              {isBn ? 'দ্রুত ডেলিভারির জন্য আপনার ঠিকানা সংরক্ষণ করুন' : 'Saved addresses auto-fill at checkout with live Steadfast rates'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={startAdd}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#FDE047] px-4 py-2 text-xs font-black text-[#4B004B] shadow-sm transition hover:brightness-105"
        >
          <Plus className="h-4 w-4" />
          {t('addAddress')}
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#F3E9F4]" />)}
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-[#E6D3B3] bg-white px-6 py-14 text-center">
          <MapPin className="mx-auto mb-3 h-12 w-12 text-[#D8C5E0]" />
          <p className="text-base font-extrabold text-[#2E0030]">{ta('addressBookEmpty')}</p>
          <button
            type="button"
            onClick={startAdd}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-extrabold text-white shadow-md"
            style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
          >
            <Plus className="h-4 w-4" /> {t('addAddress')}
          </button>
        </div>
      ) : (
        <ul className="grid gap-3.5 sm:grid-cols-2">
          {addresses.map((addr) => (
            <li key={addr.id}>
              <div
                className={cn(
                  'flex h-full flex-col justify-between gap-3 rounded-2xl border-2 p-4 transition-all',
                  addr.isDefault
                    ? 'border-[#830283] bg-gradient-to-br from-[#FFFDF9] to-[#FAF0F8] shadow-sm'
                    : 'border-[#E6D3B3] bg-white hover:border-[#830283]/45'
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-black text-[#2E0030]">{addr.label}</p>
                    {addr.isDefault ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#4B004B] to-[#D9266E] px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                        <Check className="h-3 w-3 text-[#FDE047]" /> Default
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={setDefaultMut.isPending}
                        onClick={() => setDefaultMut.mutate(addr)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E6D3B3] bg-[#FAF8F4] px-2.5 py-0.5 text-[10px] font-bold text-[#6E5C6E] hover:border-[#830283] hover:text-[#4B004B]"
                      >
                        <Star className="h-3 w-3" /> {t('addrDefault')}
                      </button>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#4B004B]">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}
                  </p>
                  <p className="text-xs font-medium text-[#6E5C6E]">
                    {addr.city}, {addr.district}
                    {addr.postalCode ? ` — ${addr.postalCode}` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-[#F2E6D0] pt-2.5">
                  <button
                    type="button"
                    onClick={() => startEdit(addr)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E6D3B3] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-[#4B004B] hover:border-[#830283] hover:bg-[#FAF5FF]"
                  >
                    <Pencil className="h-3.5 w-3.5" /> {isBn ? 'এডিট' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.confirm(tc('confirmDelete')))
                        deleteMut.mutate(addr.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> {isBn ? 'মুছুন' : 'Delete'}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
