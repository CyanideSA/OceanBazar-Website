'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, Lock, Settings, Trash2, User as UserIcon } from 'lucide-react';
import { authApi, profileApi, uploadApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import LanguageSelect from '@/components/shared/LanguageSelect';
import { useRecaptchaBadge } from '@/lib/useRecaptchaBadge';
import RecaptchaLegalNotice from '@/components/auth/RecaptchaLegalNotice';
import type { User } from '@/types';

function mapProfileUser(raw: Record<string, unknown>): Partial<User> {
  return {
    name: String(raw.name ?? ''),
    preferredLang: raw.preferredLang === 'bn' ? 'bn' : 'en',
    profileImage: raw.profileImage != null ? String(raw.profileImage) : null,
  };
}

export default function AccountSettingsPage() {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const locale = useLocale();
  const isBn = locale === 'bn';
  const { user, updateUser } = useAuthStore();
  const queryClient = useQueryClient();

  useRecaptchaBadge('account-settings-password');

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [lang, setLang] = useState<'en' | 'bn'>(user?.preferredLang === 'bn' ? 'bn' : 'en');
  const [photoUrl, setPhotoUrl] = useState(user?.profileImage ?? '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
    setLang(user?.preferredLang === 'bn' ? 'bn' : 'en');
    setPhotoUrl(user?.profileImage ?? '');
  }, [user?.name, user?.phone, user?.preferredLang, user?.profileImage]);

  const saveProfile = useMutation({
    mutationFn: () => profileApi.update({ name: name.trim(), phone: phone.trim(), preferredLang: lang }),
    onSuccess: (res) => {
      const raw = (res.data as { user: Record<string, unknown> }).user;
      if (raw) updateUser({ ...mapProfileUser(raw), phone: raw.phone != null ? String(raw.phone) : null });
      setMsg(t('changesSaved'));
      setErr(null);
      queryClient.invalidateQueries({ queryKey: ['ob-points-balance'] });
    },
    onError: (e: unknown) => {
      const m = e && typeof e === 'object' && 'response' in e ? (e as { response?: { data?: { error?: string } } }).response?.data?.error : undefined;
      setErr(m ?? 'Error');
      setMsg(null);
    },
  });

  const uploadPhoto = useMutation({
    mutationFn: (file: File) => uploadApi.profilePhoto(file).then((r) => String((r.data as { url?: string }).url ?? '')),
    onSuccess: (url) => {
      if (!url) return;
      setPhotoUrl(url);
      updateUser({ profileImage: url });
      profileApi.update({ profileImage: url }).catch(() => undefined);
    },
  });

  const changePassword = useMutation({
    mutationFn: () => authApi.changePassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg(t('passwordChanged'));
      setErr(null);
    },
    onError: (e: unknown) => {
      const m = e && typeof e === 'object' && 'response' in e ? (e as { response?: { data?: { error?: string } } }).response?.data?.error : undefined;
      setErr(m ?? 'Error');
      setMsg(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5 rounded-[24px] border border-[#E6D3B3] bg-gradient-to-r from-[#3A003D] via-[#67056C] to-[#A61763] p-5 text-white shadow-md">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#FDE68A]">
          <Settings className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-serif text-xl font-black sm:text-2xl">{t('settings')}</h1>
          <p className="text-xs font-medium text-white/85">{t('settingsIntro')}</p>
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
          {err}
        </div>
      )}

      {/* Profile Photo */}
      <section className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#2E0030]">{isBn ? 'প্রোফাইল ছবি' : 'Profile Photo'}</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-[#C9A86A] bg-[#FAF8F4] text-[#830283]">
            {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : <UserIcon className="h-8 w-8" />}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadPhoto.mutate(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploadPhoto.isPending}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
              style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
            >
              <Camera className="h-3.5 w-3.5" />
              {uploadPhoto.isPending ? t('saving') : photoUrl ? (isBn ? 'ছবি পরিবর্তন' : 'Change Photo') : (isBn ? 'ছবি আপলোড' : 'Upload Photo')}
            </button>
            {photoUrl && (
              <button
                type="button"
                onClick={() =>
                  profileApi.update({ profileImage: null }).then(() => {
                    setPhotoUrl('');
                    updateUser({ profileImage: null });
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" /> {t('removePhoto')}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Personal Details */}
      <section className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#2E0030]">{t('editProfile')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="text-xs font-extrabold text-[#4B004B]">{t('name')}</span>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">{isBn ? 'ফোন নম্বর' : 'Phone Number'}</span>
            <input
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
            />
          </label>
          <label>
            <span className="text-xs font-extrabold text-[#4B004B]">{t('preferredLanguage')}</span>
            <select
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={lang}
              onChange={(e) => setLang(e.target.value === 'bn' ? 'bn' : 'en')}
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </label>
        </div>

        <div>
          <span className="text-xs font-extrabold text-[#4B004B]">{isBn ? 'সাইটের ভাষা' : 'Site Language'}</span>
          <div className="mt-2">
            <LanguageSelect />
          </div>
        </div>

        <button
          type="button"
          disabled={saveProfile.isPending || !name.trim()}
          onClick={() => saveProfile.mutate()}
          className="min-h-[44px] rounded-xl px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
          style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
        >
          {saveProfile.isPending ? t('saving') : t('saveSettings')}
        </button>
      </section>

      {/* Password Security */}
      <section className="rounded-[24px] border border-[#E6D3B3] bg-white p-5 shadow-sm sm:p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-[#2E0030]">
          <Lock className="h-4 w-4 text-[#830283]" /> {ta('changePassword')}
        </h2>
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-extrabold text-[#4B004B]">{ta('currentPassword')}</span>
            <input
              type="password"
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label className="block">
            <span className="text-xs font-extrabold text-[#4B004B]">{ta('newPassword')}</span>
            <input
              type="password"
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label className="block">
            <span className="text-xs font-extrabold text-[#4B004B]">{ta('confirmPassword')}</span>
            <input
              type="password"
              className="mt-1.5 w-full rounded-xl border border-[#E6D3B3] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#2E0030] focus:border-[#830283] focus:bg-white focus:outline-none"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
        </div>
        <p className="text-xs text-[#6E5C6E]">{ta('passwordRules')}</p>
        <button
          type="button"
          disabled={changePassword.isPending || !currentPassword || !newPassword || newPassword !== confirmPassword}
          onClick={() => changePassword.mutate()}
          className="min-h-[44px] rounded-xl px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
          style={{ background: 'linear-gradient(100deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }}
        >
          {ta('changePassword')}
        </button>
        <RecaptchaLegalNotice />
      </section>
    </div>
  );
}
