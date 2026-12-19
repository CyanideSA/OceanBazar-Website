'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { profileApi } from '@/lib/api';
import type { SavedAddress } from '@/types';
import { cn } from '@/lib/utils';

interface Props {
  addresses: SavedAddress[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}

const emptyForm = {
  label: '',
  line1: '',
  line2: '',
  city: '',
  district: '',
  postalCode: '',
  isDefault: false,
};

export default function AddressCheckoutSection({ addresses, selectedId, onSelect }: Props) {
  const t = useTranslations('checkout');
  const tc = useTranslations('common');
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'list' | 'add' | 'edit'>('list');
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saveError, setSaveError] = useState('');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['addresses'] });

  const createMut = useMutation({
    mutationFn: async () => (await profileApi.addAddress(form)).data as { address?: SavedAddress },
    onSuccess: (data) => {
      setSaveError('');
      invalidate();
      if (data?.address?.id) onSelect(data.address.id);
      setMode('list');
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error
        || (err as { message?: string })?.message
        || 'Could not save address. Please check all fields.';
      setSaveError(msg);
    },
  });

  const updateMut = useMutation({
    mutationFn: async () => (await profileApi.updateAddress(editId!, form)).data as { address?: SavedAddress },
    onSuccess: (data) => {
      setSaveError('');
      invalidate();
      if (data?.address?.id) onSelect(data.address.id);
      setMode('list');
      setEditId(null);
      setForm(emptyForm);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error
        || (err as { message?: string })?.message
        || 'Could not update address. Please try again.';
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
      const msg = (err as { response?: { data?: { error?: string } }; message?: string })?.response?.data?.error
        || 'Could not update default address.';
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
    setForm({
      label: addr.label,
      line1: addr.line1,
      line2: addr.line2 ?? '',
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
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h3 className="mb-4 text-lg font-semibold text-foreground">{mode === 'add' ? t('addAddress') : t('editAddress')}</h3>
        {saveError ? (
          <p className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {saveError}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="text-xs font-medium text-muted-foreground">{t('addrLabel')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            />
          </label>
          <label className="sm:col-span-2">
            <span className="text-xs font-medium text-muted-foreground">{t('addrLine1')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.line1}
              onChange={(e) => setForm((f) => ({ ...f, line1: e.target.value }))}
            />
          </label>
          <label className="sm:col-span-2">
            <span className="text-xs font-medium text-muted-foreground">{t('addrLine2')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.line2}
              onChange={(e) => setForm((f) => ({ ...f, line2: e.target.value }))}
            />
          </label>
          <label>
            <span className="text-xs font-medium text-muted-foreground">{t('addrCity')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </label>
          <label>
            <span className="text-xs font-medium text-muted-foreground">{t('addrDistrict')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.district}
              onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
            />
          </label>
          <label>
            <span className="text-xs font-medium text-muted-foreground">{t('addrPostal')}</span>
            <input
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              value={form.postalCode}
              onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-sm font-medium text-foreground">{t('addrDefault')}</span>
          </label>
        </div>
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
            disabled={!form.label.trim() || !form.line1.trim() || !form.city.trim() || !form.district.trim() || isPending}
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
        <p className="rounded-xl border border-dashed border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
          {t('addressRequiredHint')}
        </p>
      ) : (
        <ul className="space-y-2">
          {addresses.map((addr) => (
            <li key={addr.id}>
              <div
                className={cn(
                  'flex gap-3 rounded-xl border-2 p-4 transition-colors',
                  selectedId === addr.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'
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
                    {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.district}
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
