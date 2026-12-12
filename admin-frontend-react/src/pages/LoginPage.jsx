import React, { useState, useEffect } from "react";
import { FiLock, FiUser, FiArrowRight, FiRefreshCw, FiShield, FiKey, FiCheck } from "react-icons/fi";
import { motion } from "framer-motion";
import { adminApi, sanitizeAdminApiStorage } from "../lib/api";
import { clearSession } from "../lib/auth";
import TwoFaSetupDisplay from "../components/TwoFaSetupDisplay";

const STEPS = {
  credentials: "credentials",
  changePassword: "changePassword",
  setup2fa: "setup2fa",
  verify2fa: "verify2fa",
  forgotStart: "forgotStart",
  forgotReset: "forgotReset",
  forgotSuccess: "forgotSuccess",
};

const fieldClass =
  "w-full h-12 rounded-xl bg-white border border-[#4B004B]/15 text-[#4B004B] placeholder:text-[#4B004B]/35 px-3 text-sm outline-none focus:border-[#830283] focus:ring-2 focus:ring-[#830283]/20";

export default function LoginPage({ onLogin, loading }) {
  const [step, setStep] = useState(STEPS.credentials);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [onboardingToken, setOnboardingToken] = useState("");
  const [tempToken, setTempToken] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [twoFaSetup, setTwoFaSetup] = useState(null);
  const [otpCheckOk, setOtpCheckOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    sanitizeAdminApiStorage();
    clearSession();

    const params = new URLSearchParams(window.location.search);
    const retiredSso = params.get("sso_error") || params.get("sso_code") || params.get("legacy");
    if (retiredSso) {
      setError("Single sign-on is no longer available. Use your username, password, and Google Authenticator.");
      window.history.replaceState({}, "", window.location.pathname);
    }
    try {
      sessionStorage.removeItem("oceanbazar_admin_sso_error");
      sessionStorage.removeItem("oceanbazar_admin_legacy_login");
      sessionStorage.removeItem("bloomingbuy_admin_sso_error");
      sessionStorage.removeItem("bloomingbuy_admin_legacy_login");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (step !== STEPS.setup2fa || !onboardingToken || twoFaSetup) return;
    let cancelled = false;
    setBusy(true);
    setError("");
    adminApi
      .onboarding2faSetup({ onboardingToken })
      .then((setup) => {
        if (!cancelled) setTwoFaSetup(setup);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.response?.data?.error || err?.message || "Could not load 2FA setup");
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [step, onboardingToken, twoFaSetup]);

  const resetToLogin = () => {
    clearSession();
    setStep(STEPS.credentials);
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setOtp("");
    setOnboardingToken("");
    setTempToken("");
    setResetToken("");
    setTwoFaSetup(null);
    setOtpCheckOk(false);
    setError("");
  };

  const test2faCode = async () => {
    if (!onboardingToken || otp.length !== 6) {
      setError("Enter a 6-digit code first");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await adminApi.onboarding2faCheck({ onboardingToken, otp });
      setOtpCheckOk(Boolean(r?.valid));
      if (r?.valid) {
        setError("");
      } else {
        setError(
          `Code does not match this setup key (ending ${r?.secretHint || twoFaSetup?.secretHint || "????"}). ` +
            "Delete the old authenticator entry, tap Regenerate QR, paste the new key, then test again."
        );
      }
    } catch (err) {
      setOtpCheckOk(false);
      setError(err?.response?.data?.error || err?.message || "Could not verify code");
    } finally {
      setBusy(false);
    }
  };

  const refresh2faSetup = async () => {
    if (!onboardingToken) return;
    setBusy(true);
    setError("");
    setOtp("");
    setOtpCheckOk(false);
    try {
      const setup = await adminApi.onboarding2faRefresh({ onboardingToken });
      setTwoFaSetup(setup);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not regenerate 2FA setup");
    } finally {
      setBusy(false);
    }
  };

  const finishSession = async (res) => {
    if (!res?.token || !res?.admin?.id) {
      throw new Error(res?.error || "Login failed: server did not return a session token.");
    }
    await onLogin({ session: res });
  };

  const handlePostLoginResponse = async (res) => {
    if (res?.requiresPasswordChange) {
      setOnboardingToken(res.onboardingToken);
      setStep(STEPS.changePassword);
      setNewPassword("");
      setConfirmPassword("");
      return;
    }
    if (res?.requires2faSetup) {
      setOnboardingToken(res.onboardingToken);
      setStep(STEPS.setup2fa);
      setTwoFaSetup(null);
      setOtp("");
      setOtpCheckOk(false);
      return;
    }
    if (res?.requires2fa) {
      setTempToken(res.tempToken);
      setStep(STEPS.verify2fa);
      setOtp("");
      return;
    }
    await finishSession(res);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (step === STEPS.credentials) {
        const res = await onLogin({ username, password });
        await handlePostLoginResponse(res);
        return;
      }

      if (step === STEPS.changePassword) {
        if (newPassword.length < 8) {
          setError("Password must be at least 8 characters");
          return;
        }
        if (newPassword !== confirmPassword) {
          setError("Passwords do not match");
          return;
        }
        const res = await adminApi.onboardingChangePassword({ onboardingToken, newPassword });
        await handlePostLoginResponse(res);
        return;
      }

      if (step === STEPS.setup2fa) {
        if (!twoFaSetup) {
          setError("Loading QR code… try again in a moment");
          return;
        }
        if (otp.length !== 6) {
          setError("Enter the 6-digit code from your authenticator app");
          return;
        }
        const res = await adminApi.onboarding2faEnable({
          onboardingToken,
          setupToken: twoFaSetup.setupToken,
          otp,
        });
        await finishSession(res);
        return;
      }

      if (step === STEPS.verify2fa) {
        const res = await onLogin({ tempToken, otp });
        await finishSession(res);
        return;
      }

      if (step === STEPS.forgotStart) {
        if (!username.trim()) {
          setError("Enter your username or email");
          return;
        }
        const res = await adminApi.forgotPasswordStart({ username: username.trim() });
        if (res?.resetToken) {
          setResetToken(res.resetToken);
          setNewPassword("");
          setConfirmPassword("");
          setOtp("");
          setStep(STEPS.forgotReset);
        }
        return;
      }

      if (step === STEPS.forgotReset) {
        if (newPassword.length < 8) {
          setError("Password must be at least 8 characters");
          return;
        }
        if (newPassword !== confirmPassword) {
          setError("Passwords do not match");
          return;
        }
        if (otp.length !== 6) {
          setError("Enter the 6-digit code from your authenticator app");
          return;
        }
        await adminApi.forgotPasswordReset({ resetToken, otp, newPassword });
        setStep(STEPS.forgotSuccess);
      }
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const isLoading = loading || busy;

  const titles = {
    [STEPS.credentials]: {
      heading: "Sign in",
      sub: "Username and password, then the code from Google Authenticator.",
    },
    [STEPS.changePassword]: { heading: "Set your password", sub: "Choose a new password before continuing." },
    [STEPS.setup2fa]: {
      heading: "Set up Google Authenticator",
      sub: "Scan the QR code or enter the setup key, then confirm with the 6-digit code.",
    },
    [STEPS.verify2fa]: {
      heading: "Google Authenticator",
      sub: "Enter the 6-digit code currently shown in the app. If it just changed, wait for the next one.",
    },
    [STEPS.forgotStart]: { heading: "Reset password", sub: "Enter your username or email to begin." },
    [STEPS.forgotReset]: {
      heading: "Verify and set a new password",
      sub: "Confirm with Google Authenticator, then choose a new password.",
    },
    [STEPS.forgotSuccess]: {
      heading: "Password updated",
      sub: "Your password has been reset. Sign in with the new password.",
    },
  };

  const { heading, sub } = titles[step];

  return (
    <div className="relative h-[100dvh] overflow-x-hidden overflow-y-auto bg-[#FAF8F4] text-[#4B004B]">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 70% 48% at 0% -10%, rgba(216,180,254,0.55), transparent 55%), radial-gradient(ellipse 55% 40% at 100% 0%, rgba(230,194,122,0.35), transparent 46%)",
        }}
      />

      <div className="relative z-10 grid min-h-[100dvh] lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
        <aside className="hidden lg:flex flex-col justify-between bg-[#4B004B] text-[#FAF8F4] px-14 py-12">
          <div className="space-y-10">
            <span className="inline-flex rounded-2xl bg-[#FAF8F4] px-3 py-2 ring-1 ring-[#E6C27A]">
              <img
                src="/brand/blooming-buy-logo-960.png?v=bb2"
                alt="Blooming Buy"
                className="h-14 w-auto object-contain"
              />
            </span>
            <div className="space-y-4 max-w-md">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#E6C27A]">Quality & Integrity</p>
              <h1 className="font-display text-5xl leading-[1.05] text-[#FAF8F4]">
                The Blooming Buy workspace
              </h1>
              <p className="text-base leading-relaxed text-[#FAF8F4]/80">
                Orders, catalog, customers, and loyalty — one calm place for the team that keeps the shop authentic.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#FAF8F4]/75">
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E6C27A]" />
              Username and password
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E6C27A]" />
              Google Authenticator
            </span>
          </div>
        </aside>

        <main className="flex items-center justify-center px-6 py-12 sm:px-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md space-y-6"
          >
            <div className="lg:hidden space-y-4">
              <span className="inline-flex rounded-2xl bg-white px-3 py-2 ring-1 ring-[#E6C27A] shadow-sm">
                <img
                  src="/brand/blooming-buy-logo-480.png?v=bb2"
                  alt="Blooming Buy"
                  className="h-12 w-auto object-contain"
                />
              </span>
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#830283]">Quality & Integrity</p>
            </div>

            <div className="rounded-3xl border border-[#4B004B]/10 bg-white/90 p-6 sm:p-8 shadow-[0_18px_40px_rgba(75,0,75,0.08)] space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-3xl text-[#4B004B]">{heading}</h2>
                <p className="text-sm text-[#4B004B]/70 leading-relaxed">{sub}</p>
              </div>

              {error && (
                <div className="text-xs font-medium text-red-800 bg-red-50 p-3 rounded-xl border border-red-200">
                  {error}
                </div>
              )}

              {step === STEPS.forgotSuccess ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-50 p-4">
                    <FiCheck className="text-emerald-700 flex-shrink-0" size={20} />
                    <p className="text-sm text-emerald-900 font-medium">Password reset successful</p>
                  </div>
                  <button
                    type="button"
                    onClick={resetToLogin}
                    className="w-full h-12 rounded-xl bg-[#830283] hover:bg-[#4D0078] text-white text-sm font-semibold"
                  >
                    Back to sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={submit} className="space-y-4">
                  {step === STEPS.credentials && (
                    <>
                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                          Username
                        </label>
                        <div className="relative">
                          <FiUser className="absolute left-3 top-1/2 -translate-y-1/2 text-[#830283]" />
                          <input
                            type="text"
                            required
                            autoComplete="username"
                            placeholder="Your username or email"
                            className={`${fieldClass} pl-10`}
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setStep(STEPS.forgotStart);
                              setError("");
                              setPassword("");
                            }}
                            className="text-[12px] text-[#830283] hover:text-[#4D0078] hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <FiLock className="absolute left-3 top-1/2 -translate-y-1/2 text-[#830283]" />
                          <input
                            type="password"
                            required
                            autoComplete="current-password"
                            placeholder="Your password"
                            className={`${fieldClass} pl-10`}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                        </div>
                      </div>
                      <p className="text-[12px] text-[#4B004B]/70 flex items-start gap-2">
                        <FiShield className="mt-0.5 shrink-0 text-[#830283]" size={14} />
                        After your password, sign-in asks for the 6-digit code from Google Authenticator.
                      </p>
                    </>
                  )}

                  {step === STEPS.forgotStart && (
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                        Username or email
                      </label>
                      <div className="relative">
                        <FiUser className="absolute left-3 top-1/2 -translate-y-1/2 text-[#830283]" />
                        <input
                          type="text"
                          required
                          placeholder="Username or email"
                          className={`${fieldClass} pl-10`}
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          autoFocus
                        />
                      </div>
                      <p className="text-[12px] text-[#4B004B]/70">
                        You will need Google Authenticator to confirm it is you.
                      </p>
                    </div>
                  )}

                  {(step === STEPS.changePassword || step === STEPS.forgotReset) && (
                    <>
                      {step === STEPS.forgotReset && (
                        <div className="space-y-2">
                          <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                            Authenticator code
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            required
                            maxLength={6}
                            placeholder="123456"
                            className={`${fieldClass} tracking-[0.3em] text-center font-semibold`}
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                            autoFocus
                          />
                        </div>
                      )}
                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                          New password
                        </label>
                        <div className="relative">
                          <FiKey className="absolute left-3 top-1/2 -translate-y-1/2 text-[#830283]" />
                          <input
                            type="password"
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="At least 8 characters"
                            className={`${fieldClass} pl-10`}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                          Confirm password
                        </label>
                        <div className="relative">
                          <FiKey className="absolute left-3 top-1/2 -translate-y-1/2 text-[#830283]" />
                          <input
                            type="password"
                            required
                            minLength={8}
                            autoComplete="new-password"
                            placeholder="Repeat the new password"
                            className={`${fieldClass} pl-10`}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {step === STEPS.setup2fa && (
                    <>
                      {!twoFaSetup ? (
                        <div className="rounded-xl border border-[#4B004B]/10 bg-[#FAF8F4] p-4 text-xs text-[#4B004B]/80">
                          <FiShield className="inline mr-1 text-[#830283]" />
                          Two-factor authentication is required. Continue to generate your QR code and setup key.
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#4B004B]/10 bg-[#FAF8F4] p-3 space-y-3">
                          <TwoFaSetupDisplay
                            key={twoFaSetup.setupToken}
                            secret={twoFaSetup.secret}
                            otpauthUrl={twoFaSetup.otpauthUrl}
                            secretHint={twoFaSetup.secretHint}
                            manualEntryKey={twoFaSetup.manualEntryKey}
                            accountLabel={twoFaSetup.accountLabel}
                          >
                            <div className="flex gap-2">
                              <input
                                value={otp}
                                onChange={(e) => {
                                  setOtp(e.target.value.replace(/\D+/g, "").slice(0, 6));
                                  setOtpCheckOk(false);
                                }}
                                className={`${fieldClass} flex-1 tracking-[0.3em] text-center font-semibold`}
                                placeholder="6-digit code"
                                inputMode="numeric"
                                maxLength={6}
                                required
                              />
                              <button
                                type="button"
                                className="h-12 px-3 text-xs shrink-0 rounded-xl border border-[#4B004B]/15 text-[#4B004B] hover:bg-white"
                                disabled={busy || otp.length !== 6}
                                onClick={test2faCode}
                              >
                                Test code
                              </button>
                            </div>
                            {otpCheckOk ? (
                              <p className="text-[11px] text-emerald-800 font-medium">
                                Code matches. You can enable authenticator sign-in now.
                              </p>
                            ) : null}
                          </TwoFaSetupDisplay>
                          <button
                            type="button"
                            className="w-full h-9 text-xs rounded-xl border border-[#4B004B]/15 text-[#4B004B]/80 hover:bg-white"
                            disabled={busy}
                            onClick={refresh2faSetup}
                          >
                            Regenerate setup key
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {step === STEPS.verify2fa && (
                    <div className="space-y-2">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4B004B]/70">
                        Authenticator code
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        required
                        maxLength={6}
                        placeholder="123456"
                        className={`${fieldClass} tracking-[0.3em] text-center font-semibold`}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D+/g, "").slice(0, 6))}
                        autoFocus
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-[#830283] hover:bg-[#4D0078] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                    disabled={isLoading}
                  >
                    {isLoading ? <FiRefreshCw className="animate-spin" /> : <FiArrowRight />}
                    {isLoading
                      ? "Please wait…"
                      : step === STEPS.credentials
                        ? "Continue"
                        : step === STEPS.forgotStart
                          ? "Continue"
                          : step === STEPS.forgotReset
                            ? "Reset password"
                            : step === STEPS.changePassword
                              ? "Update password"
                              : step === STEPS.setup2fa && !twoFaSetup
                                ? "Generate authenticator key"
                                : step === STEPS.setup2fa
                                  ? "Enable authenticator and sign in"
                                  : "Verify and sign in"}
                  </button>

                  {(step === STEPS.forgotStart || step === STEPS.forgotReset) && (
                    <button
                      type="button"
                      onClick={resetToLogin}
                      className="w-full h-10 text-sm text-[#4B004B]/70 hover:text-[#4B004B]"
                    >
                      Back to sign in
                    </button>
                  )}
                </form>
              )}
            </div>

            <p className="text-[11px] uppercase tracking-[0.18em] text-[#4B004B]/45">
              © 2026 Blooming Buy · Quality & Integrity
            </p>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
