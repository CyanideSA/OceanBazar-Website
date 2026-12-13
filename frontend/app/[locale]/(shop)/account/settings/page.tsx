'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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

  const removePhoto = useMutation({
    mutationFn: () => profileApi.update({ profileImage: null }),
    onSuccess: () => {
      setPhotoUrl('');
      updateUser({ profileImage: null });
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
    <div className="mx-auto max-w-lg space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('settings')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('settingsIntro')}</p>
      </div>

      {msg ? <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{msg}</p> : null}
      {err ? <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p> : null}

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Profile photo</h2>
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 overflow-hidden rounded-full border border-border bg-muted">
            {photoUrl ? <img src={photoUrl} alt="" className="h-full w-full object-cover" /> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadPhoto.mutate(file);
              e.target.value = '';
            }} />
            <button type="button" className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground" onClick={() => fileRef.current?.click()}>
              {photoUrl ? 'Change photo' : 'Upload photo'}
            </button>
            {photoUrl ? (
              <button type="button" className="rounded-lg border border-border px-3 py-2 text-sm" onClick={() => profileApi.update({ profileImage: null }).then(() => { setPhotoUrl(''); updateUser({ profileImage: null }); })}>
                Remove photo
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-foreground">{t('editProfile')}</h2>
        <label className="block text-xs font-medium text-muted-foreground">{t('name')}</label>
        <input
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <label className="block text-xs font-medium text-muted-foreground">Phone</label>
        <input
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
        />
        <label className="block text-xs font-medium text-muted-foreground">{t('preferredLanguage')}</label>
        <select
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={lang}
          onChange={(e) => setLang(e.target.value === 'bn' ? 'bn' : 'en')}
        >
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
        </select>
        <div>
          <span className="text-xs font-medium text-muted-foreground">Site language</span>
          <div className="mt-2">
            <LanguageSelect />
          </div>
        </div>
        <button
          type="button"
          disabled={saveProfile.isPending || !name.trim()}
          onClick={() => saveProfile.mutate()}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {saveProfile.isPending ? t('saving') : t('saveSettings')}
        </button>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-foreground">{ta('changePassword')}</h2>
        <label className="block text-xs font-medium text-muted-foreground">{ta('currentPassword')}</label>
        <input
          type="password"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          autoComplete="current-password"
        />
        <label className="block text-xs font-medium text-muted-foreground">{ta('newPassword')}</label>
        <input
          type="password"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
        />
        <label className="block text-xs font-medium text-muted-foreground">{ta('confirmPassword')}</label>
        <input
          type="password"
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
        />
        <p className="text-xs text-muted-foreground">{ta('passwordRules')}</p>
        <button
          type="button"
          disabled={
            changePassword.isPending ||
            !currentPassword ||
            !newPassword ||
            newPassword !== confirmPassword
          }
          onClick={() => changePassword.mutate()}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {ta('changePassword')}
        </button>
        <RecaptchaLegalNotice />
      </section>
    </div>
  );
}
