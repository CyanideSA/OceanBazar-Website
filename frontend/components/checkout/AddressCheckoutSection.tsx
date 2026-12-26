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
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h3 className="mb-1 text-lg font-semibold text-foreground">
          {mode === 'add' ? t('addAddress') : t('editAddress')}
        </h3>
        <p className="mb-4 text-xs text-muted-foreground">
          Select your District &amp; Police Station (Thana) from Steadfast Courier coverage for automatic delivery fee calculation.
        </p>
        {saveError ? (
          <p className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {saveError}
          </p>
        ) : null}
        <PathaoVerifiedAddressForm
          value={form}
          onChange={setForm}
          labels={{
            addrLabel: t('addrLabel'),
            addrLine1: t('addrLine1'),
            addrLine2: t('addrLine2'),
            city: t('addrCity'),
            zone: t('addrDistrict'),
            addrPostal: t('addrPostal'),
            addrDefault: t('addrDefault'),
          }}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSaveError('');
              setMode('list');
              setEditId(null);
            }}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium"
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
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {t('saveAddress')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <MapPin className="h-5 w-5 text-primary" />
          {t('shippingAddress')}
        </h2>
        <button
          type="button"
          onClick={startAdd}
          className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary"
        >
          <Plus className="h-4 w-4" />
          {t('addAddress')}
        </button>
      </div>

      {addresses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center">
          <p className="text-sm text-muted-foreground">{t('addressRequiredHint')}</p>
          <button
            type="button"
            onClick={startAdd}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#4B004B] px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('addAddress')}
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {addresses.map((addr) => (
            <li key={addr.id}>
              <div
                className={cn(
                  'flex gap-3 rounded-xl border-2 p-4 transition-colors',
                  selectedId === addr.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30',
                )}
              >
                <input
                  type="radio"
                  name="ship-addr"
                  checked={selectedId === addr.id}
                  onChange={() => onSelect(addr.id)}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">{addr.label}</p>
                    {addr.isDefault ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                        <Check className="h-3 w-3" /> Default
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={setDefaultMut.isPending}
                        onClick={() => setDefaultMut.mutate(addr)}
                        className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        <Star className="h-3 w-3" /> {t('addrDefault')}
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}, {addr.district}, {addr.city}
                    {addr.postalCode ? ` — ${addr.postalCode}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(addr)}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== 'undefined' && window.confirm(tc('confirmDelete'))) deleteMut.mutate(addr.id);
                    }}
                    className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
