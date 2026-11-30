import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { HotelLogo } from '@/src/components/HotelLogo';
import { useHotelStore } from '@/src/context/HotelStoreContext';

interface AdminLoginPageProps {
  onSuccessRedirect: () => void;
  onBackToSite: () => void;
}

export function AdminLoginPage({
  onSuccessRedirect,
  onBackToSite,
}: AdminLoginPageProps) {
  const {
    hotelInfo,
    authError,
    firestoreConnected,
    signInAdminWithEmail,
    sendAdminPasswordReset,
    signInAdminWithGoogle,
  } = useHotelStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isResetSubmitting, setIsResetSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const isBusy = isEmailSubmitting || isResetSubmitting || isGoogleSubmitting;
  const displayError = errorMessage || authError || '';

  const handleEmailSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy) return;

    setErrorMessage('');
    setResetMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid owner Email Address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your Password.');
      return;
    }

    setIsEmailSubmitting(true);
    try {
      const result = await signInAdminWithEmail(trimmedEmail, password);
      if (result.success) {
        onSuccessRedirect();
      } else {
        setErrorMessage(result.error || 'Email sign-in failed.');
      }
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (isBusy) return;
    setErrorMessage('');
    setResetMessage('');
    setIsResetSubmitting(true);
    try {
      const result = await sendAdminPasswordReset(email);
      if (result.success) {
        setResetMessage(
          `Password reset link sent to ${email.trim()}. Please check your inbox and spam folder.`
        );
      } else {
        setErrorMessage(result.error || 'Unable to send password reset email.');
      }
    } finally {
      setIsResetSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isBusy) return;
    setErrorMessage('');
    setResetMessage('');
    setIsGoogleSubmitting(true);
    try {
      const result = await signInAdminWithGoogle();
      if (result.success) {
        onSuccessRedirect();
      } else {
        setErrorMessage(result.error || 'Google Sign-In failed.');
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D12] text-white flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-5xl flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-white/80 transition-colors hover:border-[#C9A96E] hover:text-[#E2CFA4] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Return to Hotel Website</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-xs text-[#E2CFA4]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C9A96E]" aria-hidden="true" />
          <span>Protected Owner Portal</span>
        </span>
      </div>

      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-[#C9A96E]/25 bg-[#13161E] p-6 sm:p-9 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
          {/* Hotel Brand Identity */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#C9A96E]/35 bg-[#0B0D12]">
              {hotelInfo.hotelLogoUrl ? (
                <img
                  src={hotelInfo.hotelLogoUrl}
                  alt={`${hotelInfo.hotelName} logo`}
                  className="h-8 w-8 rounded-sm object-contain"
                />
              ) : (
                <HotelLogo className="h-7 w-7 text-[#C9A96E]" />
              )}
            </div>
            <p className="mt-4 text-[11px] font-semibold tracking-[0.2em] uppercase text-[#C9A96E]">
              {hotelInfo.hotelName}
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-medium text-white">
              Owner Admin Sign In
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-white/60">
              Sign in with your authorized hotel owner credentials to manage
              live rooms, rates, reservations, reviews, gallery, and enquiries
              in Firebase Cloud Firestore.
            </p>
          </div>

          {/* Cloud Firestore Readiness Indicator */}
          <div className="mt-5 rounded-xl border border-[#C9A96E]/25 bg-[#C9A96E]/10 p-3.5 text-left">
            <div className="flex items-start gap-2.5">
              <Cloud
                className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A96E]"
                aria-hidden="true"
              />
              <div className="text-[11px] leading-relaxed text-white/85">
                <p className="font-semibold text-[#E2CFA4]">
                  Firebase Cloud Database{' '}
                  {firestoreConnected === true
                    ? '· Connected'
                    : firestoreConnected === false
                    ? '· Connection Check Failed'
                    : '· Connecting...'}
                </p>
                <p className="mt-0.5 text-white/70">
                  All admin changes publish directly to Cloud Firestore and
                  synchronize across devices in real time.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {displayError && (
              <p
                role="alert"
                className="rounded-lg border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-200"
              >
                {displayError}
              </p>
            )}

            {resetMessage && (
              <p
                role="status"
                className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200"
              >
                {resetMessage}
              </p>
            )}

            {/* Email & Password Sign In Form */}
            <form onSubmit={(e) => void handleEmailSignIn(e)} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium tracking-wide uppercase text-white/80"
                >
                  Email Address
                </label>
                <div className="relative mt-2">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    disabled={isBusy}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@redapplehotel.in"
                    className="min-h-[44px] w-full rounded-lg border border-white/15 bg-[#0B0D12] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#C9A96E] focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-medium tracking-wide uppercase text-white/80"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleForgotPassword()}
                    className="text-xs font-medium text-[#E2CFA4] hover:text-[#C9A96E] hover:underline underline-offset-4 disabled:opacity-60 cursor-pointer"
                  >
                    {isResetSubmitting ? 'Sending Reset Link...' : 'Forgot Password?'}
                  </button>
                </div>
                <div className="relative mt-2">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={isBusy}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="min-h-[44px] w-full rounded-lg border border-white/15 bg-[#0B0D12] pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#C9A96E] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-white/55 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#C9A96E] px-6 py-3 text-sm font-semibold text-[#0A0A0B] transition-colors hover:bg-[#E2CFA4] disabled:opacity-60 cursor-pointer"
              >
                {isEmailSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-white/10" />
              <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-wider text-white/40">
                or
              </span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            {/* Secondary Google Sign-In Option */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGoogleSignIn()}
              className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-white/20 bg-[#0B0D12] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#C9A96E] hover:text-[#E2CFA4] disabled:opacity-60 cursor-pointer"
            >
              {isGoogleSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#C9A96E]" aria-hidden="true" />
                  <span>Verifying Google Account...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-[#C9A96E]" aria-hidden="true" />
                  <span>Sign In with Google</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] leading-relaxed text-white/45">
              Protected by Firebase Authentication &amp; Cloud Firestore
              Security Rules. Unauthorized accounts are automatically declined.
            </p>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] text-white/40">
        {hotelInfo.hotelName} · Cloud Property Management Console
      </footer>
    </div>
  );
}
