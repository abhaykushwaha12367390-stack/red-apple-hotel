import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Loader2,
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
    signInAdminWithGoogle,
  } = useHotelStore();
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const displayError = errorMessage || authError || '';

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const result = await signInAdminWithGoogle();
      if (result.success) {
        onSuccessRedirect();
      } else {
        setErrorMessage(result.error || 'Google Sign-In failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0D12] text-white flex flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-5xl flex items-center justify-between">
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
        <div className="rounded-2xl border border-[#C9A96E]/25 bg-[#13161E] p-7 sm:p-9 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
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
              Sign in with the authorized hotel owner Google account to manage
              live rooms, rates, reservations, reviews, gallery, and enquiries
              in Firebase Cloud Firestore.
            </p>
          </div>

          {/* Cloud Firestore Readiness Indicator */}
          <div className="mt-6 rounded-xl border border-[#C9A96E]/25 bg-[#C9A96E]/10 p-3.5 text-left">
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

          <div className="mt-6 space-y-4">
            {displayError && (
              <p
                role="alert"
                className="rounded-lg border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-200"
              >
                {displayError}
              </p>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleGoogleSignIn()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#C9A96E] px-6 py-3 text-sm font-semibold text-[#0A0A0B] transition-colors hover:bg-[#E2CFA4] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying Owner Account...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Sign In with Google</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] leading-relaxed text-white/45">
              Protected by Firebase Authentication &amp; Cloud Firestore
              Security Rules. Unauthorized Google accounts are automatically
              declined.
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
