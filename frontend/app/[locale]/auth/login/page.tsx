'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Mail, Phone, Lock, Sparkles, ShieldCheck, Truck, Coins, ArrowRight, Loader2, Gift } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import {
  confirmPhoneSignIn,
  resetPhoneSignIn,
  signInWithGoogle,
  formatFirebaseAuthError,
} from '@/lib/firebase';
import Logo from '@/components/shared/Logo';
import AppStoreBadges from '@/components/shared/AppStoreBadges';
import { loadRecaptchaScript, executeRecaptcha } from '@/lib/recaptcha';
import type { User } from '@/types';
import { normalizePhoneTarget } from '@/lib/phoneNormalize';
import { resolveAuthNextPath } from '@/lib/authNext';

type Step = 'method' | 'otp' | 'password';
type Method = 'email' | 'phone' | 'password';
type OtpProvider = 'backend' | 'firebase';

function ButterflyWatermark({ className, color = '#C9A86A' }: { className?: string; color?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 90" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
      <path d="M58 44C48 22 22 6 8 18C-4 28 8 52 28 54C16 62 18 82 34 82C48 82 56 64 58 52Z" fill={color} />
      <path d="M62 44C72 22 98 6 112 18C124 28 112 52 92 54C104 62 102 82 86 82C72 82 64 64 62 52Z" fill={color} />
      <ellipse cx="60" cy="48" rx="3.2" ry="17" fill={color} />
    </svg>
  );
}

export default function LoginPage() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const router = useRouter();
  const params = useParams();
  const locale = (params.locale as string) || 'en';
  const isBn = locale === 'bn';
  const { setUser } = useAuthStore();

  const goAfterLogin = () => router.push(resolveAuthNextPath(locale));

  const [method, setMethod] = useState<Method>('email');
  const [step, setStep] = useState<Step>('method');
  const [target, setTarget] = useState('');
  const [otp, setOtp] = useState('');
  const [otpProvider, setOtpProvider] = useState<OtpProvider>('backend');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'facebook' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    loadRecaptchaScript();
  }, []);

  function resolveTarget(value: string) {
    const v = value.trim();
    return method === 'email' || v.includes('@') ? v : normalizePhoneTarget(v);
  }

  async function handleSendOtp() {
    if (method === 'phone') return;
    setLoading(true);
    setError('');
    try {
      await authApi.sendOtp(resolveTarget(target), 'login');
      setOtpProvider('backend');
      setStep('otp');
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: { message?: string }; message?: string; detail?: string } } };
      const msg =
        err.response?.data?.error?.message ??
        err.response?.data?.detail ??
        err.response?.data?.message ??
        (err.response?.data as any)?.error ??
        tc('error');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setLoading(true);
    setError('');
    try {
      const { data } =
        otpProvider === 'firebase'
          ? await authApi.firebaseLogin(await confirmPhoneSignIn(otp))
          : await authApi.verifyOtp(resolveTarget(target), otp);
      const token = data.token || data.access;
      setUser(data.user as User, token);
      goAfterLogin();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { error?: { message?: string }; message?: string; detail?: string } } };
      const msg =
        err.response?.data?.error?.message ??
        err.response?.data?.detail ??
        err.response?.data?.message ??
        (err.response?.data as any)?.error ??
        tc('error');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordLogin() {
    setLoading(true);
    setError('');
    try {
      const recaptchaToken = await executeRecaptcha('login');
      if (!recaptchaToken) {
        setError('Security check failed to load. Disable blockers for Google reCAPTCHA and try again.');
        return;
      }
      const { data } = await authApi.login(resolveTarget(target), password, recaptchaToken);
      if (data.requiresEmailOtp) {
        setTarget(data.verificationTarget);
        setMethod('email');
        setOtpProvider('backend');
        setOtp('');
        setStep('otp');
        return;
      }
      const token = data.token || data.access;
      setUser(data.user as User, token);
      goAfterLogin();
    } catch (e: unknown) {
      const err = e as {
        response?: { data?: { error?: { message?: string } | string; message?: string; detail?: string; reason?: string } };
      };
      const data = err.response?.data;
      const base =
        (typeof data?.error === 'object' ? data.error?.message : data?.error) ??
        data?.detail ??
        data?.message ??
        tc('error');
      setError(data?.reason ? `${base} (${data.reason}${data.detail ? `: ${data.detail}` : ''})` : base);
    } finally {
      setLoading(false);
    }
  }

  async function handleSocialLogin(provider: 'google' | 'facebook') {
    if (provider === 'facebook') return;
    setSocialLoading(provider);
    setError('');
    try {
      const idToken = await signInWithGoogle();
      if (!idToken) return;
      const { data } = await authApi.firebaseLogin(idToken);
      const token = data.token || data.access;
      setUser(data.user as User, token);
      goAfterLogin();
    } catch (e: unknown) {
      const err = e as {
        response?: { data?: { error?: { message?: string }; message?: string; detail?: string } };
        message?: string;
      };
      const code = (e as any)?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setSocialLoading(null);
        return;
      }
      const fbMsg = formatFirebaseAuthError(e);
      const msg =
        fbMsg ??
        err.response?.data?.error?.message ??
        err.response?.data?.detail ??
        err.response?.data?.message ??
        (err.response?.data as any)?.error ??
        err.message ??
        tc('error');
      setError(msg);
    } finally {
      setSocialLoading(null);
    }
  }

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
      <ButterflyWatermark className="pointer-events-none absolute left-[5%] top-12 h-16 w-20 -rotate-12 opacity-20" color="#D9266E" />
      <ButterflyWatermark className="pointer-events-none absolute right-[7%] top-20 h-20 w-24 rotate-12 opacity-25" color="#C9A86A" />
      <ButterflyWatermark className="pointer-events-none absolute bottom-14 left-[12%] h-14 w-16 rotate-6 opacity-15" color="#830283" />
      <ButterflyWatermark className="pointer-events-none absolute bottom-16 right-[10%] h-16 w-20 -rotate-12 opacity-20" color="#D9266E" />

      <div className="relative z-10 w-full max-w-[460px]">
        <div className="overflow-hidden rounded-[30px] border-2 border-[#E8D5B7] bg-white/95 shadow-[0_28px_70px_-22px_rgba(75,0,75,0.28)] backdrop-blur-sm">
          {/* Luxury top shimmer bar */}
          <div
            className="h-1.5 w-full"
            style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 40%, #D9266E 75%, #C9A86A 100%)' }}
          />

          {/* Brand Hero Header */}
          <div
            className="relative overflow-hidden border-b border-[#EFE3CE] px-6 pb-5 pt-6 text-center"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(217,38,110,0.08) 0%, transparent 65%), linear-gradient(180deg, #FFFDF9 0%, #FAF5EE 100%)',
            }}
          >
            <Link href={`/${locale}`} className="inline-flex items-center justify-center transition-transform hover:scale-[1.02]">
              <Logo width={240} priority interaction="brand" />
            </Link>

            <div className="mt-3 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D3B3] bg-white px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#830283] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#D9266E]" />
                {isBn ? 'স্বাগতম · মেম্বার সাইন ইন' : 'Welcome Back · Member Sign In'}
              </span>
            </div>

            <p className="mt-2 text-xs font-medium text-[#5E4863]">
              {isBn
                ? 'সাইন ইন করুন এবং ব্লুম পয়েন্টস, কুপন ও ফাস্ট অর্ডার ট্র্যাকিং উপভোগ করুন'
                : 'Sign in to unlock Bloom Points, exclusive member coupons & live order tracking'}
            </p>

            {/* Quick Visual Perks */}
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#EAD4F5] bg-[#FAF5FF] px-2.5 py-1 text-[10px] font-bold text-[#4B004B]">
                <Coins className="h-3 w-3 text-[#D97706]" />
                {isBn ? 'ব্লুম পয়েন্টস' : 'Bloom Points'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FBCFE8] bg-[#FFF1F7] px-2.5 py-1 text-[10px] font-bold text-[#9D174D]">
                <Gift className="h-3 w-3 text-[#D9266E]" />
                {isBn ? 'মেম্বার কুপন' : 'Member Coupons'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                <Truck className="h-3 w-3 text-emerald-600" />
                {isBn ? '৳১,৫০০+ ফ্রি ডেলিভারি' : 'Free Ship ৳1,500+'}
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-7">
            {error && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            {step === 'method' && (
              <div className="space-y-4">
                {/* 1-Tap Google Sign-In (Highest Conversion First!) */}
                <button
                  type="button"
                  onClick={() => handleSocialLogin('google')}
                  disabled={!!socialLoading}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#E7DCC8] bg-white px-4 py-3 text-sm font-extrabold text-[#1E1326] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#830283] hover:bg-[#FAF5FF] hover:shadow-md active:scale-[0.99] disabled:opacity-50"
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
                  <span>{isBn ? 'গুগল দিয়ে ১ ক্লিকে সাইন ইন করুন' : 'Continue with Google (1-Click)'}</span>
                </button>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#EFE3CE]" />
                  </div>
                  <div className="relative mx-auto w-fit bg-white px-3 text-[11px] font-bold uppercase tracking-wider text-[#8C7A96]">
                    {t('orContinueWith')}
                  </div>
                </div>

                {/* Method tabs */}
                <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#E7DCC8] bg-[#FAF6F0] p-1">
                  {(['email', 'phone', 'password'] as Method[]).map((m) => {
                    const phoneSoon = m === 'phone';
                    const active = method === m && !phoneSoon;
                    const Icon = m === 'email' ? Mail : m === 'phone' ? Phone : Lock;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          if (!phoneSoon) setMethod(m);
                        }}
                        disabled={phoneSoon}
                        aria-disabled={phoneSoon}
                        title={phoneSoon ? t('phoneComingSoon') : undefined}
                        className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-extrabold transition-all ${
                          phoneSoon
                            ? 'cursor-not-allowed text-[#9B8BA6] opacity-65'
                            : active
                              ? 'text-white shadow-md'
                              : 'text-[#5E4863] hover:bg-white hover:text-[#4B004B]'
                        }`}
                        style={
                          active
                            ? { background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }
                            : undefined
                        }
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {m === 'email' ? (
                          <span>{t('email').split(' ')[0]}</span>
                        ) : m === 'phone' ? (
                          <span className="inline-flex flex-col items-center leading-none gap-0.5">
                            <span>{t('phone').split(' ')[0]}</span>
                            <span className="text-[8px] font-semibold opacity-80">{t('comingSoon')}</span>
                          </span>
                        ) : (
                          <span>{t('password')}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#830283]" />
                  <input
                    type={method === 'email' ? 'email' : method === 'phone' ? 'tel' : 'text'}
                    placeholder={
                      method === 'password'
                        ? `${t('email')} / ${t('phone')}`
                        : method === 'email'
                          ? t('email')
                          : t('phone')
                    }
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    className="min-h-[50px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] pl-10 pr-4 py-3 text-sm font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                  />
                </div>

                {method === 'password' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#830283]" />
                      <input
                        type="password"
                        placeholder={t('password')}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="min-h-[50px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] pl-10 pr-4 py-3 text-sm font-medium text-[#1E1326] placeholder:text-[#9A8CA6] transition focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                      />
                    </div>
                    <div className="text-right">
                      <Link
                        href={`/${locale}/auth/forgot-password`}
                        className="text-xs font-bold text-[#830283] hover:text-[#4B004B] hover:underline"
                      >
                        {t('forgotPassword')}
                      </Link>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={method === 'password' ? handlePasswordLogin : handleSendOtp}
                  disabled={loading || !target}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 px-5 py-3 text-sm font-black tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(131,2,131,0.55)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  style={{
                    background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)',
                  }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{loading ? tc('loading') : method === 'password' ? t('login') : t('sendOtp')}</span>
                  {!loading ? <ArrowRight className="h-4 w-4 text-[#FDE047]" /> : null}
                </button>

                {/* Facebook Coming Soon pill */}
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
                    {t('dontHaveAccount')}{' '}
                    <Link
                      href={`/${locale}/auth/register`}
                      className="font-extrabold text-[#830283] underline decoration-[#D9266E]/60 underline-offset-4 hover:text-[#4B004B]"
                    >
                      {t('register')}
                    </Link>
                  </p>
                </div>

                <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#7A6685]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {isBn ? '১০০% নিরাপদ সাইন ইন · ক্যাশ অন ডেলিভারি বাংলাদেশ' : '100% Secure Sign In · Nationwide Cash on Delivery'}
                </p>
              </div>
            )}

            {step === 'otp' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#EAD4F5] bg-[#FAF5FF] px-4 py-3 text-center">
                  <p className="text-sm font-semibold text-[#4B004B]">{t('otpSent')}</p>
                </div>
                <input
                  type="text"
                  placeholder={t('otpPlaceholder')}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength={6}
                  className="min-h-[56px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.35em] text-[#4B004B] focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={loading || otp.length !== 6}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 px-5 py-3 text-sm font-black text-white shadow-[0_14px_30px_-10px_rgba(131,2,131,0.55)] transition-all hover:brightness-110 disabled:opacity-55"
                  style={{
                    background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)',
                  }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {loading ? tc('loading') : t('verifyOtp')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (otpProvider === 'firebase') resetPhoneSignIn();
                    setOtp('');
                    setStep('method');
                  }}
                  className="w-full rounded-xl py-2 text-sm font-bold text-[#6E5A7A] hover:bg-[#FAF5EE] hover:text-[#4B004B]"
                >
                  ← {tc('back')}
                </button>
              </div>
            )}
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
