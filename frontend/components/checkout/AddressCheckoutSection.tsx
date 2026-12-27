'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { profileApi } from '@/lib/api';
import PathaoVerifiedAddressForm, { type PathaoAddressValue } from '@/components/address/PathaoVerifiedAddressForm';
import type { SavedAddress } from '@/types';
import { cn } from '@/lib/utils';

interface Props {
  addresses: SavedAddress[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

const emptyForm: PathaoAddressValue = {
  label: 'Home',
  line1: '',
  line2: '',
  city: '',
  district: '',
  area: '',
  postalCode: '',
  isDefault: false,
  pathaoCityId: null,
  pathaoZoneId: null,
  pathaoAreaId: null,
};

/**
 * Logged-in Web Checkout Address Section — guided through Steadfast Courier's
 * live 65-District & Police Station/Thana coverage so delivery fees calculate
 * accurately and parcels dispatch cleanly with Steadfast.
 */
export default function AddressCheckoutSection({ addresses, selectedId, onSelect }: Props) {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'list' | 'add' | 'edit'>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<PathaoAddressValue>(emptyForm);
  const [saveError, setSaveError] = useState('');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['addresses'] });

  const buildPayload = () => ({
    label: form.label.trim() || 'Home',
    line1: form.line1.trim(),
    line2: form.line2.trim() || undefined,
    city: (form.city || '').trim(),
    district: (form.district || '').trim(),
    postalCode: form.postalCode.trim() || undefined,
    isDefault: form.isDefault,
    pathaoCityId: form.pathaoCityId || undefined,
    pathaoZoneId: form.pathaoZoneId || undefined,
    pathaoAreaId: form.pathaoAreaId || undefined,
    pathaoCityName: (form.city || '').trim() || undefined,
    pathaoZoneName: (form.district || '').trim() || undefined,
    pathaoAreaName: (form.area || '').trim() || undefined,
  });

  const createMut = useMutation({
    mutationFn: async () => (await profileApi.addAddress(buildPayload())).data as { address?: SavedAddress },
    onSuccess: (data) => {
      setSaveError('');
      invalidate();
      if (data?.address?.id) onSelect(data.address.id);
      setMode('list');
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error ||
        (err as { message?: string })?.message ||
        'Could not save address. Please check all fields.';
      setSaveError(msg);
    },
  });

  const updateMut = useMutation({
    mutationFn: async () => (await profileApi.updateAddress(editId!, buildPayload())).data as { address?: SavedAddress },
    onSuccess: (data) => {
      setSaveError('');
      invalidate();
      if (data?.address?.id) onSelect(data.address.id);
      setMode('list');
      setEditId(null);
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error ||
        (err as { message?: string })?.message ||
        'Could not update address. Please try again.';
      setSaveError(msg);
    },
  });

  const setDefaultMut = useMutation({
    mutationFn: async (addr: SavedAddress) =>
      (await profileApi.updateAddress(addr.id, { isDefault: !addr.isDefault })).data as { address?: SavedAddress },
    onSuccess: (data) => {
      setSaveError('');
      invalidate();
      if (data?.address?.isDefault && data?.address?.id) onSelect(data.address.id);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not update default address.';
      setSaveError(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => profileApi.deleteAddress(id),
    onSuccess: () => invalidate(),
  });

  function startAdd() {
    setSaveError('');
    setForm({ ...emptyForm, isDefault: addresses.length === 0 });
    setEditId(null);
    setMode('add');
  }

  function startEdit(addr: SavedAddress) {
    setSaveError('');
    setEditId(addr.id);
    const anyAddr = addr as SavedAddress & {
      pathaoCityId?: number | null;
      pathaoZoneId?: number | null;
      pathaoAreaId?: number | null;
      pathaoAreaName?: string | null;
    };
    setForm({
      label: addr.label || 'Home',
      line1: addr.line1,
      line2: addr.line2 ?? '',
      city: addr.city,
      district: addr.district,
      area: anyAddr.pathaoAreaName ?? '',
      postalCode: addr.postalCode ?? '',
      isDefault: addr.isDefault,
      pathaoCityId: anyAddr.pathaoCityId ?? null,
      pathaoZoneId: anyAddr.pathaoZoneId ?? null,
      pathaoAreaId: anyAddr.pathaoAreaId ?? null,
    });
    setMode('edit');
  }

  if (mode === 'add' || mode === 'edit') {
    const isPending = createMut.isPending || updateMut.isPending;
    const canSubmit = Boolean(form.line1.trim() && (form.city || '').trim() && (form.district || '').trim());
    return (
      <div className="rounded-[26px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-white shadow-sm">
            <MapPin className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-lg font-extrabold text-[#4B004B]">
              {mode === 'add' ? t('addAddress') : t('editAddress')}
            </h3>
            <p className="text-xs leading-relaxed text-[#6E5A7A]">
              Fill your Full Address, District &amp; City — Steadfast delivery fee calculates automatically.
            </p>
          </div>
        </div>
        {saveError ? (
          <p className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            {saveError}
          </p>
        ) : null}
        <PathaoVerifiedAddressForm value={form} onChange={setForm} />
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setSaveError('');
              setMode('list');
              setEditId(null);
            }}
            className="min-h-[48px] rounded-xl border-2 border-[#E7DCC8] bg-white px-5 py-2.5 text-sm font-bold text-[#4B004B] hover:border-[#4B004B]"
          >
            {tc('cancel')}
          </button>
          <button
            type="button"
            disabled={!canSubmit || isPending}
            onClick={() => {
              setSaveError('');
              if (mode === 'add') createMut.mutate();
              else updateMut.mutate();
            }}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4B004B] via-[#830283] to-[#C2185B] px-6 py-2.5 text-sm font-extrabold text-white shadow-md hover:brightness-105 disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {t('saveAddress')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[26px] border-2 border-[#E9DCC5] bg-white/95 p-5 shadow-[0_18px_45px_-22px_rgba(75,0,75,0.16)] sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4B004B] to-[#D9266E] text-base font-black text-white shadow-sm">
            2
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#4B004B] sm:text-xl">{t('shippingAddress')}</h2>
            <p className="text-xs text-[#6E5A7A]">Tap an address or add a new one</p>
          </div>
        </div>
        <button
          type="button"
          onClick={startAdd}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#4B004B] px-4 py-2 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#6A006A]"
        >
          <Plus className="h-4 w-4" />
          {t('addAddress')}
        </button>
      </div>

      {addresses.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#D8C5A5] bg-[#FAF8F4] p-6 text-center">
          <MapPin className="mx-auto mb-2 h-8 w-8 text-[#830283]" />
          <p className="text-sm font-semibold text-[#4B004B]">{t('addressRequiredHint')}</p>
          <button
            type="button"
            onClick={startAdd}
            className="mt-3 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#4B004B] to-[#C2185B] px-6 py-2.5 text-sm font-extrabold text-white shadow-md"
          >
            <Plus className="h-4 w-4" />
            {t('addAddress')}
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {addresses.map((addr) => (
            <li key={addr.id}>
              <div
                onClick={() => onSelect(addr.id)}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-2xl border-2 p-4 transition-all',
                  selectedId === addr.id
                    ? 'border-[#4B004B] bg-gradient-to-r from-[#FAF5FF] via-white to-[#FFFBEB] shadow-sm ring-2 ring-[#4B004B]/15'
                    : 'border-[#E7DCC8] bg-white hover:border-[#4B004B]/40',
                )}
              >
                <input
                  type="radio"
                  name="ship-addr"
                  checked={selectedId === addr.id}
                  onChange={() => onSelect(addr.id)}
                  className="mt-1 h-5 w-5 accent-[#4B004B]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[15px] font-extrabold text-[#1E1326]">{addr.label}</p>
                    {addr.isDefault ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        <Check className="h-3 w-3" /> Default
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={setDefaultMut.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDefaultMut.mutate(addr);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E0D2BC] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-bold text-[#6E5A7A] transition-colors hover:border-[#4B004B] hover:text-[#4B004B]"
                      >
                        <Star className="h-3 w-3" /> {t('addrDefault')}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-sm font-medium leading-relaxed text-[#4C3A57]">
                    {addr.line1}, {addr.city}, {addr.district}
                    {addr.postalCode ? ` — ${addr.postalCode}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => startEdit(addr)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EFE3CE] bg-[#FAF8F4] text-[#4B004B] hover:bg-[#4B004B] hover:text-white"
                    aria-label="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.confirm(tc('confirmDelete'))) deleteMut.mutate(addr.id);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white"
                    aria-label="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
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
