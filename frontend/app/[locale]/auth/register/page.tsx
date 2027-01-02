'use client';

import { Suspense, useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { authApi, referralApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { validatePassword, getPasswordStrength } from '@/lib/passwordRules';
import { signInWithGoogle, formatFirebaseAuthError } from '@/lib/firebase';
import Logo from '@/components/shared/Logo';
import AppStoreBadges from '@/components/shared/AppStoreBadges';
import { loadRecaptchaScript, executeRecaptcha } from '@/lib/recaptcha';
import { markNewAccountForOnboarding } from '@/components/shared/NewAccountOnboardingModal';
import { useRecaptchaBadge } from '@/lib/useRecaptchaBadge';
import RecaptchaLegalNotice from '@/components/auth/RecaptchaLegalNotice';
import { CheckCircle2, Gift, Sparkles, Coins, Truck, ShieldCheck, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { normalizePhoneTarget, isValidBdMobile } from '@/lib/phoneNormalize';
import { resolveAuthNextPath } from '@/lib/authNext';

/* ── rate-limit constants ───────────────────────────────────────── */
const RESEND_COOLDOWN = 30;   // seconds between resends
const MAX_RESENDS     = 10;   // max resends before lock
const LOCK_DURATION   = 60 * 60 * 1000; // 1 hour ms

/* ── localStorage lock helpers ──────────────────────────────────── */
function isLocked(key: string): boolean {
  if (typeof window === 'undefined') return false;
  const ts = localStorage.getItem(key);
  if (!ts) return false;
  return Date.now() - Number(ts) < LOCK_DURATION;
}
function setLock(key: string) {
  localStorage.setItem(key, String(Date.now()));
}

/* ── shared input class ─────────────────────────────────────────── */
const INPUT_CLS =
  'min-h-[48px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] px-4 py-3 text-sm font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10';

function RegisterPageInner() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const locale = params.locale as string;
  const { setUser } = useAuthStore();

  /* ── referral code from URL (?ref=CODE) or manual input ───────── */
  const [referralCode, setReferralCode] = useState('');
  const [refCheck, setRefCheck] = useState<{ status: 'idle' | 'valid' | 'invalid'; referrerName?: string; welcomeBonusPoints?: number }>({ status: 'idle' });

  /* ── form state ────────────────────────────────────────────────── */
  const [firstName, setFirstName]         = useState('');
  const [lastName, setLastName]           = useState('');
  const [email, setEmail]                 = useState('');
  const [phone, setPhone]                 = useState('');
  const [password, setPassword]           = useState('');
  const [confirmPw, setConfirmPw]         = useState('');
  const [loading, setLoading]             = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'facebook' | null>(null);
  const [error, setError]                 = useState('');
  const [pwErrors, setPwErrors]           = useState<string[]>([]);

  /* ── email verification state ──────────────────────────────────── */
  const [emailOtpSent, setEmailOtpSent]       = useState(false);
  const [emailOtp, setEmailOtp]               = useState('');
  const [emailVerified, setEmailVerified]     = useState(false);
  const [emailVerifying, setEmailVerifying]   = useState(false);
  const [emailSending, setEmailSending]       = useState(false);
  const [emailCooldown, setEmailCooldown]     = useState(0);
  const [emailResendCount, setEmailResendCount] = useState(0);
  const [emailLocked, setEmailLocked]         = useState(false);
  const emailTimerRef = useRef<NodeJS.Timeout | null>(null);

  /* ── phone verification state ──────────────────────────────────── */
  const [phoneOtpSent, setPhoneOtpSent]       = useState(false);
  const [phoneOtp, setPhoneOtp]               = useState('');
  const [phoneVerified, setPhoneVerified]     = useState(false);
  const [phoneVerifying, setPhoneVerifying]   = useState(false);
  const [phoneSending, setPhoneSending]       = useState(false);
  const [phoneCooldown, setPhoneCooldown]     = useState(0);
  const [phoneResendCount, setPhoneResendCount] = useState(0);
  const [phoneLocked, setPhoneLocked]         = useState(false);
  const phoneTimerRef = useRef<NodeJS.Timeout | null>(null);

  useRecaptchaBadge('register');
  useEffect(() => { loadRecaptchaScript(); }, []);

  // Check locks on mount
  useEffect(() => {
    if (isLocked('ob_email_lock')) setEmailLocked(true);
    if (isLocked('ob_phone_lock')) setPhoneLocked(true);
  }, []);

  // Cleanup timers
  useEffect(() => () => {
    if (emailTimerRef.current) clearInterval(emailTimerRef.current);
    if (phoneTimerRef.current) clearInterval(phoneTimerRef.current);
  }, []);

  // Read ?ref=CODE from URL and track click
  useEffect(() => {
    const ref = searchParams.get('ref');
    if (ref) {
      setReferralCode(ref.toUpperCase().slice(0, 10));
      // Track click non-blockingly
      referralApi.trackClick(ref).catch(() => {});
    }
  }, [searchParams]);

  // Live referral code validation when typed or pre-filled
  useEffect(() => {
    const clean = referralCode.trim().toUpperCase();
    if (clean.length < 3) {
      setRefCheck({ status: 'idle' });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await referralApi.validate(clean);
        if (cancelled) return;
        if (data?.valid) {
          setRefCheck({
            status: 'valid',
            referrerName: data.referrerName,
            welcomeBonusPoints: data.welcomeBonusPoints ?? 100,
          });
        } else {
          setRefCheck({ status: 'invalid' });
        }
      } catch {
        if (!cancelled) setRefCheck({ status: 'idle' });
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [referralCode]);

  /* ── cooldown ticker ───────────────────────────────────────────── */
  const startCooldown = useCallback((type: 'email' | 'phone') => {
    const setter = type === 'email' ? setEmailCooldown : setPhoneCooldown;
    const timerRef = type === 'email' ? emailTimerRef : phoneTimerRef;
    setter(RESEND_COOLDOWN);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setter((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  /* ── password helpers ──────────────────────────────────────────── */
  const strength = getPasswordStrength(password);
  const strengthColor = { weak: 'bg-red-400', fair: 'bg-yellow-400', strong: 'bg-green-500' }[strength];
  const pwMismatch = confirmPw.length > 0 && password !== confirmPw;

  function onPasswordChange(val: string) {
    setPassword(val);
    const { errors } = validatePassword(val);
    setPwErrors(errors);
  }

  /* ── send OTP (email or phone) ─────────────────────────────────── */
  async function handleSendOtp(type: 'email' | 'phone') {
    const target = type === 'email' ? email.trim() : normalizePhoneTarget(phone);
    if (!target) { setError(type === 'email' ? t('emailRequired') : t('phoneRequired')); return; }

    const lockKey = type === 'email' ? 'ob_email_lock' : 'ob_phone_lock';
    const resendCount = type === 'email' ? emailResendCount : phoneResendCount;

    if (isLocked(lockKey)) {
      type === 'email' ? setEmailLocked(true) : setPhoneLocked(true);
      setError(type === 'email' ? t('emailLocked') : t('phoneLocked'));
      return;
    }

    if (resendCount >= MAX_RESENDS) {
      setLock(lockKey);
      type === 'email' ? setEmailLocked(true) : setPhoneLocked(true);
      setError(type === 'email' ? t('emailLocked') : t('phoneLocked'));
      return;
    }

    const setSending = type === 'email' ? setEmailSending : setPhoneSending;
    setSending(true);
    setError('');

    try {
      await authApi.sendOtp(target, 'verify_email');
      if (type === 'email') {
        setEmailOtpSent(true);
        setEmailResendCount((c) => c + 1);
      } else {
        setPhoneOtpSent(true);
        setPhoneResendCount((c) => c + 1);
      }
      startCooldown(type);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string; message?: string } } };
      setError(err.response?.data?.error || err.response?.data?.message || tc('error'));
    } finally {
      setSending(false);
    }
  }

  /* ── verify OTP (email or phone) ───────────────────────────────── */
  async function handleVerifyOtp(type: 'email' | 'phone') {
    const target = type === 'email' ? email.trim() : normalizePhoneTarget(phone);
    const code = type === 'email' ? emailOtp : phoneOtp;
    if (!code || code.length < 6) return;

    const setVerifying = type === 'email' ? setEmailVerifying : setPhoneVerifying;
    setVerifying(true);
    setError('');

    try {
      await authApi.verifyOtp(target, code, 'verify_email');
      if (type === 'email') setEmailVerified(true);
      else setPhoneVerified(true);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: string; message?: string } } };
      setError(err.response?.data?.error || err.response?.data?.message || tc('error'));
    } finally {
      setVerifying(false);
    }
  }

  /* ── form submit ───────────────────────────────────────────────── */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!email || !phone) { setError(t('bothRequired')); return; }
    // Email verification required at signup; phone OTP is optional (required only for phone login).
    if (!emailVerified) { setError(t('verifyEmailRequired')); return; }
    if (!isValidBdMobile(phone)) {
      setError(t('invalidPhone'));
      return;
    }

    const { valid, errors } = validatePassword(password);
    if (!valid) { setPwErrors(errors); return; }
    if (password !== confirmPw) { setError(t('passwordMismatch')); return; }

    setLoading(true);
    try {
      const name = `${firstName} ${lastName}`.trim();
      const normalizedPhone = normalizePhoneTarget(phone);
      const recaptchaToken = await executeRecaptcha('register');
      if (!recaptchaToken) {
        setError('Security check failed to load. Disable blockers for Google reCAPTCHA and try again.');
        return;
      }
      const cleanRef = referralCode.trim().toUpperCase();
      const { data } = await authApi.register({
        name,
        email,
        phone: normalizedPhone,
        password,
        userType: 'retail',
        recaptchaToken,
        ...(cleanRef ? { referralCode: cleanRef } : {}),
      });
      const token = data.token || data.access;
      markNewAccountForOnboarding();
      setUser(data.user as User, token);

      // Fallback claim if backend didn't already apply it
      if (cleanRef && !data?.referralApplied?.applied) {
        referralApi.claim(cleanRef).catch(() => {});
      }

      router.push(resolveAuthNextPath(locale));
    } catch (e: unknown) {
      const err = e as {
        response?: {
          status?: number;
          data?: {
            error?: string;
            reason?: string;
            detail?: string;
            message?: string;
            errors?: Array<{ msg?: string; path?: string }>;
          };
        };
      };
      const data = err.response?.data;
      const validationMsg = Array.isArray(data?.errors)
        ? data.errors.map((x) => x.msg).filter(Boolean).join('. ')
        : '';
      const base = validationMsg || data?.error || data?.message || tc('error');
      setError(data?.reason ? `${base} (${data.reason}${data.detail ? `: ${data.detail}` : ''})` : base);
    } finally { setLoading(false); }
  }

  /* ── social login ──────────────────────────────────────────────── */
  async function handleSocialLogin(provider: 'google' | 'facebook') {
    if (provider === 'facebook') return;
    setSocialLoading(provider); setError('');
    try {
      const idToken = await signInWithGoogle();
      if (!idToken) return; // Redirect fallback initiated
      const cleanRef = referralCode.trim().toUpperCase();
      const { data } = await authApi.firebaseLogin(idToken, cleanRef || undefined);
      markNewAccountForOnboarding();
      setUser(data.user as User, data.token || data.access);
      if (cleanRef && !data?.referralApplied?.applied) {
        referralApi.claim(cleanRef).catch(() => {});
      }
      router.push(resolveAuthNextPath(locale));
    } catch (e: unknown) {
      const code = (e as any)?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setSocialLoading(null);
        return;
      }
      const fbMsg = formatFirebaseAuthError(e);
      const err = e as { response?: { data?: { error?: string; message?: string } }; message?: string };
      setError(fbMsg || err.response?.data?.error || err.response?.data?.message || err.message || tc('error'));
    } finally { setSocialLoading(null); }
  }

  /* ── can submit check ──────────────────────────────────────────── */
  const canSubmit =
    firstName.trim().length > 0 &&
    lastName.trim().length > 0 &&
    emailVerified &&
    phone.trim().length > 0 &&
    pwErrors.length === 0 &&
    password.length > 0 &&
    password === confirmPw &&
    !loading;

  const isBn = locale === 'bn';

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:py-14"
      style={{
        background:
          'radial-gradient(ellipse 75% 45% at 8% 0%, rgba(217,38,110,0.16) 0%, transparent 56%), ' +
          'radial-gradient(ellipse 70% 45% at 92% 6%, rgba(201,168,106,0.28) 0%, transparent 58%), ' +
          'radial-gradient(ellipse 65% 45% at 50% 95%, rgba(131,2,131,0.12) 0%, transparent 65%), ' +
          'linear-gradient(180deg, #FFF7FB 0%, #FAF8F4 48%, #F6EFE5 100%)',
      }}
    >
      <svg aria-hidden viewBox="0 0 120 90" fill="none" className="pointer-events-none absolute left-[5%] top-12 h-16 w-20 -rotate-12 opacity-20">
        <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill="#D9266E" />
        <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill="#D9266E" />
        <ellipse cx="60" cy="48" rx="3.2" ry="17" fill="#D9266E" />
      </svg>
      <svg aria-hidden viewBox="0 0 120 90" fill="none" className="pointer-events-none absolute right-[6%] top-20 h-20 w-24 rotate-12 opacity-25">
        <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill="#C9A86A" />
        <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill="#C9A86A" />
        <ellipse cx="60" cy="48" rx="3.2" ry="17" fill="#C9A86A" />
      </svg>

      <div className="relative z-10 w-full max-w-[490px]">
        <div className="overflow-hidden rounded-[30px] border-2 border-[#E8D5B7] bg-white/95 shadow-[0_28px_70px_-22px_rgba(75,0,75,0.28)] backdrop-blur-sm">
          <div
            className="h-1.5 w-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 40%, #D9266E 75%, #C9A86A 100%)' }}
          />

          {/* Brand Header */}
          <div
            className="border-b border-[#EFE3CE] px-6 pb-5 pt-6 text-center"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(217,38,110,0.08) 0%, transparent 65%), linear-gradient(180deg, #FFFDF9 0%, #FAF5EE 100%)',
            }}
          >
            <Link href={`/${locale}`} className="inline-flex items-center justify-center transition-transform hover:scale-[1.02]">
              <Logo width={235} priority interaction="brand" />
            </Link>
            <div className="mt-3 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-white px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#830283] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#D9266E]" />
                {isBn ? 'ফ্রি মেম্বারশিপ · একাউন্ট খুলুন' : 'Free Membership · Create Account'}
              </span>
            </div>
            <p className="mt-2 text-xs font-medium text-[#5E4863]">
              {isBn
                ? 'প্রথম অর্ডার থেকেই ব্লুম পয়েন্টস, এক্সক্লুসিভ কুপন ও দ্রুত চেকআউট পান'
                : 'Earn Bloom Points from your first order, unlock member coupons & track parcels live'}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#EAD4F5] bg-[#FAF5FF] px-2.5 py-1 text-[10px] font-bold text-[#4B004B]">
                <Coins className="h-3 w-3 text-[#D97706]" />
                {isBn ? 'ব্লুম পয়েন্টস রিওয়ার্ড' : 'Bloom Points'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FBCFE8] bg-[#FFF1F7] px-2.5 py-1 text-[10px] font-bold text-[#9D174D]">
                <Gift className="h-3 w-3 text-[#D9266E]" />
                {isBn ? 'মেম্বার কুপন' : 'VIP Coupons'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                <Truck className="h-3 w-3 text-emerald-600" />
                {isBn ? '৳১,৫০০+ ফ্রি ডেলিভারি' : 'Free Ship ৳1,500+'}
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-7">
            {/* Global error */}
            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 animate-in fade-in slide-in-from-top-2 duration-200">
                {error}
              </div>
            )}

            {/* 1-Click Google Signup CTA */}
            <button
              type="button"
              onClick={() => handleSocialLogin('google')}
              disabled={!!socialLoading}
              className="mb-4 flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#E7DCC8] bg-white px-4 py-3 text-sm font-extrabold text-[#1E1326] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF5FF] hover:shadow-md active:scale-[0.99] disabled:opacity-50"
            >
              {socialLoading === 'google' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#830283]" />
              ) : (
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
              )}
              <span>{isBn ? 'গুগল দিয়ে ১ ক্লিকে একাউন্ট খুলুন' : 'Sign Up with Google (Fastest)'}</span>
            </button>

            <div className="relative mb-4 py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#EFE3CE]" />
              </div>
              <div className="relative mx-auto w-fit bg-white px-3 text-[11px] font-bold uppercase tracking-wider text-[#8C7A96]">
                {isBn ? 'অথবা ইমেইল দিয়ে ফর্ম পূরণ করুন' : 'Or register with email'}
              </div>
            </div>

            {/* Referral badge */}
            {referralCode && (
              <div className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 animate-in fade-in slide-in-from-top-2 duration-300">
                <Gift className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Referral code <strong className="font-mono">{referralCode}</strong> applied — you&apos;ll earn bonus rewards!
                </span>
              </div>
            )}

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* ── First Name / Last Name ─────────────────────── */}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder={t('firstName')}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
                className={INPUT_CLS}
              />
              <input
                type="text"
                placeholder={t('lastName')}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
                className={INPUT_CLS}
              />
            </div>

            {/* ── Email + Verify ─────────────────────────────── */}
            <div>
              <div className="relative">
                <input
                  type="email"
                  placeholder={t('email')}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setEmailVerified(false); setEmailOtpSent(false); setEmailOtp(''); }}
                  required
                  disabled={emailVerified}
                  className={cn(INPUT_CLS, 'pr-24', emailVerified && 'border-emerald-500/50 bg-emerald-500/5')}
                />
                {emailVerified ? (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" /> {t('verified')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendOtp('email')}
                    disabled={emailSending || emailCooldown > 0 || emailLocked || !email}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    {emailSending ? (
                      <span className="animate-spin inline-block h-3 w-3 border-2 border-primary-foreground border-t-transparent rounded-full" />
                    ) : emailCooldown > 0 ? (
                      t('resendIn', { seconds: emailCooldown })
                    ) : emailOtpSent ? (
                      t('resendOtp')
                    ) : (
                      t('verify')
                    )}
                  </button>
                )}
              </div>
              {emailLocked && (
                <p className="mt-1 text-xs text-destructive animate-in fade-in duration-200">{t('emailLocked')}</p>
              )}

              {/* Email OTP slide-down */}
              <div
                className={cn(
                  'overflow-hidden transition-all duration-300 ease-out',
                  emailOtpSent && !emailVerified ? 'max-h-32 opacity-100 mt-2' : 'max-h-0 opacity-0',
                )}
              >
                <p className="text-xs text-muted-foreground mb-1.5">{t('enterOtpEmail')}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={t('otpPlaceholder')}
                    value={emailOtp}
                    onChange={(e) => setEmailOtp(e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6))}
                    maxLength={6}
                    className={cn(INPUT_CLS, 'flex-1 text-center font-mono tracking-widest')}
                  />
                  <button
                    type="button"
                    onClick={() => handleVerifyOtp('email')}
                    disabled={emailVerifying || emailOtp.length < 6}
                    className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    {emailVerifying ? t('verifying') : t('verifyOtp')}
                  </button>
                </div>
              </div>

              {/* Email verified badge */}
              {emailVerified && (
                <p className="mt-1 text-xs font-medium text-emerald-600 animate-in fade-in slide-in-from-top-1 duration-200">
                  {t('emailVerifiedShort')}
                </p>
              )}
            </div>

            {/* ── Phone + optional Verify ────────────────────── */}
            <div>
              <div className="relative">
                <input
                  type="tel"
                  placeholder={t('phone')}
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setPhoneVerified(false); setPhoneOtpSent(false); setPhoneOtp(''); }}
                  required
                  disabled={phoneVerified}
                  className={cn(INPUT_CLS, 'pr-28', phoneVerified && 'border-emerald-500/50 bg-emerald-500/5')}
                />
                {phoneVerified ? (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" /> {t('verified')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendOtp('phone')}
                    disabled={phoneSending || phoneCooldown > 0 || phoneLocked || !phone}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-primary/90 px-2.5 py-1.5 text-[11px] font-semibold text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    {phoneSending ? (
                      <span className="animate-spin inline-block h-3 w-3 border-2 border-primary-foreground border-t-transparent rounded-full" />
                    ) : phoneCooldown > 0 ? (
                      t('resendIn', { seconds: phoneCooldown })
                    ) : phoneOtpSent ? (
                      t('resendOtp')
                    ) : (
                      t('verifyOptional')
                    )}
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t('phoneVerifyOptionalHint')}</p>
              {phoneLocked && (
                <p className="mt-1 text-xs text-destructive animate-in fade-in duration-200">{t('phoneLocked')}</p>
              )}

              {/* Phone OTP slide-down */}
              <div
                className={cn(
                  'overflow-hidden transition-all duration-300 ease-out',
                  phoneOtpSent && !phoneVerified ? 'max-h-32 opacity-100 mt-2' : 'max-h-0 opacity-0',
                )}
              >
                <p className="text-xs text-muted-foreground mb-1.5">{t('enterOtpPhone')}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={t('otpPlaceholder')}
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6))}
                    maxLength={6}
                    className={cn(INPUT_CLS, 'flex-1 text-center font-mono tracking-widest')}
                  />
                  <button
                    type="button"
                    onClick={() => handleVerifyOtp('phone')}
                    disabled={phoneVerifying || phoneOtp.length < 6}
                    className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    {phoneVerifying ? t('verifying') : t('verifyOtp')}
                  </button>
                </div>
              </div>

              {/* Phone verified badge */}
              {phoneVerified && (
                <p className="mt-1 text-xs font-medium text-emerald-600 animate-in fade-in slide-in-from-top-1 duration-200">
                  {t('phoneVerifiedShort')}
                </p>
              )}
            </div>

            {/* ── Password ───────────────────────────────────── */}
            <div>
              <input
                type="password"
                placeholder={t('password')}
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                required
                className={INPUT_CLS}
              />
              {password && (
                <div className="mt-2 animate-in fade-in slide-in-from-top-1 duration-200">
                  <div className="flex gap-1 mb-1">
                    {['weak', 'fair', 'strong'].map((s, i) => (
                      <div
                        key={s}
                        className={cn(
                          'h-1.5 flex-1 rounded-full transition-colors duration-300',
                          i < ['weak', 'fair', 'strong'].indexOf(strength) + 1 ? strengthColor : 'bg-muted',
                        )}
                      />
                    ))}
                  </div>
                  {pwErrors.length > 0 && (
                    <ul className="text-xs text-destructive space-y-0.5 mt-1">
                      {pwErrors.map((err) => <li key={err}>• {err}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* ── Confirm Password ────────────────────────────── */}
            <div
              className={cn(
                'overflow-hidden transition-all duration-300 ease-out',
                password.length > 0 ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0',
              )}
            >
              <input
                type="password"
                placeholder={t('confirmPassword')}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                className={cn(INPUT_CLS, pwMismatch && 'border-destructive/50 focus:ring-destructive/40')}
              />
              {pwMismatch && (
                <p className="mt-1 text-xs text-destructive animate-in fade-in duration-200">
                  {t('passwordMismatch')}
                </p>
              )}
            </div>

            {/* ── Referral Code (Optional) ─────────────────────── */}
            <div>
              <div className="relative">
                <Gift className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={locale === 'bn' ? 'রেফারেল কোড (ঐচ্ছিক — বোনাস ব্লুম পয়েন্ট পান)' : 'Referral Code (Optional — earn bonus Bloom Points)'}
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12))}
                  className={cn(
                    INPUT_CLS,
                    'pl-10 font-mono uppercase tracking-wider',
                    refCheck.status === 'valid' && 'border-emerald-500/60 bg-emerald-500/5',
                    refCheck.status === 'invalid' && 'border-amber-500/60',
                  )}
                />
              </div>
              {refCheck.status === 'valid' && (
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  {locale === 'bn'
                    ? `✓ ${refCheck.referrerName || 'সদস্যের'} রেফারেল কোড গৃহীত — +${refCheck.welcomeBonusPoints ?? 100} বোনাস ব্লুম পয়েন্ট!`
                    : `✓ Referred by ${refCheck.referrerName || 'a member'} — you’ll get +${refCheck.welcomeBonusPoints ?? 100} bonus Bloom Points!`}
                </p>
              )}
              {refCheck.status === 'invalid' && (
                <p className="mt-1 text-xs text-amber-700">
                  {locale === 'bn' ? 'এই রেফারেল কোডটি পাওয়া যায়নি (ঐচ্ছিক, খালি রেখেও এগোতে পারেন)।' : 'Referral code not found (optional — you can still register without one).'}
                </p>
              )}
            </div>

            {/* ── Submit ─────────────────────────────────────── */}
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 px-5 py-3 text-sm font-black tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0"
              style={{
                background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)',
              }}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{loading ? tc('loading') : t('register')}</span>
              {!loading ? <ArrowRight className="h-4 w-4 text-[#FDE047]" /> : null}
            </button>
            <RecaptchaLegalNotice className="pt-1" />
          </form>

          {/* Facebook Coming Soon + Sign In Link */}
          <div className="mt-4 space-y-3">
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={t('facebookComingSoon')}
              className="flex min-h-[42px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-[#EFE3CE] bg-[#FAF8F4] py-2 text-xs font-semibold text-[#8C7A96] opacity-75"
            >
              <svg className="h-4 w-4 opacity-70" viewBox="0 0 24 24" fill="#1877F2" aria-hidden>
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              <span>{t('facebookComingSoon')}</span>
            </button>

            <div className="rounded-2xl border border-[#F0E4CE] bg-[#FFFDF8] px-4 py-3 text-center">
              <p className="text-sm font-medium text-[#5E4863]">
                {t('alreadyHaveAccount')}{' '}
                <Link
                  href={`/${locale}/auth/login`}
                  className="font-extrabold text-[#830283] underline decoration-[#D9266E]/60 underline-offset-4 hover:text-[#4B004B]"
                >
                  {t('login')}
                </Link>
              </p>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#7A6685]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {isBn ? 'আপনার তথ্য ১০০% নিরাপদ ও গোপনীয়' : 'Your account & personal data are 100% protected'}
            </p>
          </div>
          </div>
        </div>

        {/* Blooming Buy Mobile App Download Buttons */}
        <div className="mt-5 text-center">
          <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#7A6685]">
            {isBn ? 'মোবাইল অ্যাপ ডাউনলোড করুন' : 'Get the Blooming Buy Mobile App'}
          </p>
          <AppStoreBadges variant="buttons" />
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      <RegisterPageInner />
    </Suspense>
  );
}
