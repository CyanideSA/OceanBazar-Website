'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  X, Mail, Phone, Lock, ArrowRight, Loader2, Sparkles, Coins, Gift, ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/lib/utils';
import Logo from '@/components/shared/Logo';
import type { User } from '@/types';
import { normalizePhoneTarget } from '@/lib/phoneNormalize';
import { signInWithGoogle, formatFirebaseAuthError } from '@/lib/firebase';
import { loadRecaptchaScript, executeRecaptcha } from '@/lib/recaptcha';
import { markNewAccountForOnboarding } from '@/components/shared/NewAccountOnboardingModal';

type Step = 'method' | 'otp';
type Method = 'email' | 'phone' | 'password';

const METHOD_ICONS = { email: Mail, phone: Phone, password: Lock } as const;

export default function LoginDialog() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const params = useParams();
  const locale = (params.locale as string) || 'en';
  const isBn = locale === 'bn';
  const { setUser } = useAuthStore();
  const { loginDialogOpen, setLoginDialogOpen } = useUIStore();

  const [method, setMethod] = useState<Method>('email');
  const [step, setStep] = useState<Step>('method');
  const [target, setTarget] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'facebook' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loginDialogOpen) {
      setMethod('email');
      setStep('method');
      setTarget('');
      setOtp('');
      setPassword('');
      setError('');
      setSocialLoading(null);
      void loadRecaptchaScript().catch(() => {});
    }
  }, [loginDialogOpen]);

  useEffect(() => {
    if (loginDialogOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [loginDialogOpen]);

  function extractError(e: unknown) {
    const err = e as {
      response?: {
        data?: {
          error?: { message?: string } | string;
          message?: string;
          detail?: string;
          reason?: string;
        };
      };
      message?: string;
    };
    const data = err.response?.data;
    const base =
      (typeof data?.error === 'object' ? data.error?.message : data?.error) ??
      data?.detail ??
      data?.message ??
      err.message ??
      tc('error');
    if (data?.reason) return `${base} (${data.reason}${data.detail ? `: ${data.detail}` : ''})`;
    return base;
  }

  function onSuccess(data: { user: User; token?: string; access?: string }) {
    const token = data.token || data.access || '';
    setUser(data.user, token);
    setLoginDialogOpen(false);
  }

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
      setStep('otp');
    } catch (e) {
      setError(extractError(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    setLoading(true);
    setError('');
    try {
      const { data } = await authApi.verifyOtp(resolveTarget(target), otp);
      onSuccess(data);
    } catch (e) {
      setError(extractError(e));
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
        setOtp('');
        setStep('otp');
        return;
      }
      onSuccess(data);
    } catch (e) {
      setError(extractError(e));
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
      if (data?.isNewUser) {
        markNewAccountForOnboarding();
      }
      onSuccess(data);
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setSocialLoading(null);
        return;
      }
      const fbMsg = formatFirebaseAuthError(e);
      setError(fbMsg || extractError(e));
    } finally {
      setSocialLoading(null);
    }
  }

  if (!loginDialogOpen) return null;

  return (
    <AnimatePresence>
      {loginDialogOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#1E0826]/60 backdrop-blur-sm"
            onClick={() => setLoginDialogOpen(false)}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-[28px] border-2 border-[#E8D5B7] bg-white shadow-[0_30px_80px_-18px_rgba(75,0,75,0.45)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top luxury gradient ribbon */}
            <div
              className="h-1.5 w-full shrink-0"
              style={{ background: 'linear-gradient(90deg, #4B004B 0%, #830283 40%, #D9266E 75%, #C9A86A 100%)' }}
            />

            {/* Always-visible Close button */}
            <button
              type="button"
              onClick={() => setLoginDialogOpen(false)}
              aria-label="Close"
              className="absolute right-3.5 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#E5D3B3] bg-white/95 text-[#4B004B] shadow-sm transition hover:bg-[#FAF5FF] hover:text-[#D9266E]"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>

            <div className="overflow-y-auto overscroll-contain">
              {/* Brand Header */}
              <div
                className="relative overflow-hidden border-b border-[#EFE3CE] px-6 pb-4 pt-6 text-center"
                style={{
                  background:
                    'radial-gradient(circle at 50% 0%, rgba(217,38,110,0.09) 0%, transparent 65%), linear-gradient(180deg, #FFFDF9 0%, #FAF5EE 100%)',
                }}
              >
                <motion.div
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.08 }}
                  className="flex flex-col items-center gap-2"
                >
                  <Logo width={205} interaction="brand" />
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E5D3B3] bg-white px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#830283] shadow-sm">
                    <Sparkles className="h-3 w-3 text-[#D9266E]" />
                    {isBn ? 'মেম্বার সাইন ইন' : 'Member Sign In'}
                  </span>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#EAD4F5] bg-[#FAF5FF] px-2 py-0.5 text-[10px] font-bold text-[#4B004B]">
                      <Coins className="h-3 w-3 text-[#D97706]" />
                      {isBn ? 'ব্লুম পয়েন্টস' : 'Bloom Points'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FBCFE8] bg-[#FFF1F7] px-2 py-0.5 text-[10px] font-bold text-[#9D174D]">
                      <Gift className="h-3 w-3 text-[#D9266E]" />
                      {isBn ? 'এক্সক্লুসিভ কুপন' : 'VIP Coupons'}
                    </span>
                  </div>
                </motion.div>
              </div>

              <div className="p-5 sm:p-6">
                <AnimatePresence mode="wait">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mb-4 overflow-hidden rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700"
                    >
                      {error}
                    </motion.div>
                  )}
                </AnimatePresence>

                {step === 'method' && (
                  <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="space-y-3.5">
                    {/* 1-Click Google CTA */}
                    <button
                      type="button"
                      onClick={() => handleSocialLogin('google')}
                      disabled={!!socialLoading}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#E7DCC8] bg-white px-4 py-2.5 text-sm font-extrabold text-[#1E1326] shadow-sm transition-all hover:border-[#830283] hover:bg-[#FAF5FF] disabled:opacity-50"
                    >
                      {socialLoading === 'google' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#830283]" />
                      ) : (
                        <svg className="h-4 w-4" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                      )}
                      <span>{isBn ? 'গুগল দিয়ে ১ ক্লিকে সাইন ইন' : 'Continue with Google (1-Click)'}</span>
                    </button>

                    <div className="relative py-0.5">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[#EFE3CE]" />
                      </div>
                      <div className="relative mx-auto w-fit bg-white px-3 text-[10px] font-bold uppercase tracking-wider text-[#8C7A96]">
                        {t('orContinueWith')}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#E7DCC8] bg-[#FAF6F0] p-1">
                      {(['email', 'phone', 'password'] as Method[]).map((m) => {
                        const Icon = METHOD_ICONS[m];
                        const phoneSoon = m === 'phone';
                        const active = method === m && !phoneSoon;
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
                            className={cn(
                              'flex min-h-[40px] items-center justify-center gap-1 rounded-xl py-2 text-xs font-extrabold transition-all',
                              phoneSoon
                                ? 'cursor-not-allowed text-[#9B8BA6] opacity-65'
                                : active
                                  ? 'text-white shadow-sm'
                                  : 'text-[#5E4863] hover:bg-white hover:text-[#4B004B]',
                            )}
                            style={
                              active
                                ? { background: 'linear-gradient(95deg, #4B004B 0%, #830283 55%, #D9266E 100%)' }
                                : undefined
                            }
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {m === 'email' ? (
                              t('email').split(' ')[0]
                            ) : m === 'phone' ? (
                              <span className="flex flex-col items-center leading-none gap-0.5">
                                <span>{t('phone').split(' ')[0]}</span>
                                <span className="text-[8px] font-semibold opacity-80">{t('comingSoon')}</span>
                              </span>
                            ) : (
                              t('password')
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
                        className="min-h-[48px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] pl-10 pr-4 py-2.5 text-sm font-medium text-[#1E1326] placeholder:text-[#9A8CA6] focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                      />
                    </div>

                    {method === 'password' && (
                      <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="space-y-1.5">
                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#830283]" />
                          <input
                            type="password"
                            placeholder={t('password')}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="min-h-[48px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] pl-10 pr-4 py-2.5 text-sm font-medium text-[#1E1326] placeholder:text-[#9A8CA6] focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                          />
                        </div>
                        <div className="flex justify-end">
                          <Link
                            href={`/${locale}/auth/forgot-password`}
                            onClick={() => setLoginDialogOpen(false)}
                            className="text-xs font-bold text-[#830283] hover:underline"
                          >
                            {t('forgotPassword')}
                          </Link>
                        </div>
                      </motion.div>
                    )}

                    <button
                      type="button"
                      onClick={method === 'password' ? handlePasswordLogin : handleSendOtp}
                      disabled={loading || !target}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 py-3 text-sm font-black text-white shadow-[0_14px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-55"
                      style={{
                        background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)',
                      }}
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      <span>{loading ? tc('loading') : method === 'password' ? t('login') : t('sendOtp')}</span>
                      {!loading ? <ArrowRight className="h-4 w-4 text-[#FDE047]" /> : null}
                    </button>

                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title={t('facebookComingSoon')}
                      className="flex min-h-[40px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl border border-[#EFE3CE] bg-[#FAF8F4] py-2 text-xs font-semibold text-[#8C7A96] opacity-75"
                    >
                      <svg className="h-4 w-4 opacity-70" viewBox="0 0 24 24" fill="#1877F2" aria-hidden>
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                      <span>{t('facebookComingSoon')}</span>
                    </button>

                    <div className="rounded-2xl border border-[#F0E4CE] bg-[#FFFDF8] px-3 py-2.5 text-center">
                      <p className="text-xs font-medium text-[#5E4863]">
                        {t('dontHaveAccount')}{' '}
                        <Link
                          href={`/${locale}/auth/register`}
                          onClick={() => setLoginDialogOpen(false)}
                          className="font-extrabold text-[#830283] underline decoration-[#D9266E]/60 underline-offset-4 hover:text-[#4B004B]"
                        >
                          {t('register')}
                        </Link>
                      </p>
                    </div>

                    <p className="flex items-center justify-center gap-1 text-[10px] font-semibold text-[#7A6685]">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {isBn ? '১০০% নিরাপদ সাইন ইন' : '100% Secure Sign In'}
                    </p>
                  </motion.div>
                )}

                {step === 'otp' && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                    <div className="rounded-2xl border border-[#EAD4F5] bg-[#FAF5FF] px-4 py-3 text-center">
                      <p className="text-sm font-semibold text-[#4B004B]">{t('otpSent')}</p>
                    </div>
                    <input
                      type="text"
                      placeholder={t('otpPlaceholder')}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      maxLength={6}
                      className="min-h-[54px] w-full rounded-2xl border-2 border-[#E7DCC8] bg-[#FFFDF9] px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.35em] text-[#4B004B] focus:border-[#830283] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#830283]/10"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={loading || otp.length !== 6}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl border border-[#F2E4C6]/60 py-3 text-sm font-black text-white shadow-[0_14px_28px_-10px_rgba(131,2,131,0.55)] transition-all hover:brightness-110 disabled:opacity-55"
                      style={{
                        background: 'linear-gradient(95deg, #4B004B 0%, #830283 48%, #D9266E 100%)',
                      }}
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {loading ? tc('loading') : t('verifyOtp')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('method')}
                      className="w-full rounded-xl py-2 text-center text-sm font-bold text-[#6E5A7A] hover:bg-[#FAF5EE]"
                    >
                      ← {tc('back')}
                    </button>
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
