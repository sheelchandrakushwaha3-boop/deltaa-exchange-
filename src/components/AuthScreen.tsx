import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Mail, Phone, ShieldCheck, Smartphone, TrendingUp } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { ADMIN_EMAIL } from '../types';
import { PENDING_CONTACT_KEY } from './LoginModal';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthScreen: React.FC = () => {
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClientLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = mobile.replace(/\D/g, '');
    const cleanEmail = email.trim().toLowerCase();

    if (digits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter a valid Mail ID.');
      return;
    }
    if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
      setError('Admin login requires Google verification. Tap "Continue with Google" below.');
      return;
    }

    setLoading(true);
    try {
      sessionStorage.setItem(
        PENDING_CONTACT_KEY,
        JSON.stringify({
          mobile: mobile.trim().startsWith('+') ? mobile.trim() : `+91 ${digits}`,
          contactEmail: cleanEmail,
        })
      );
      googleProvider.setCustomParameters({ prompt: 'select_account', login_hint: cleanEmail });
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      sessionStorage.removeItem(PENDING_CONTACT_KEY);
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      setError(msg.includes('popup-closed-by-user') ? 'Sign-in was cancelled before completion.' : msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in was cancelled before completion.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101216] text-[#e5e9f0] flex flex-col lg:flex-row pt-safe pb-safe">
      {/* Left / Top Official Attached Delta Exchange Branding */}
      <div className="relative lg:w-1/2 min-h-[280px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-6 lg:p-12 bg-[#0d0d11] border-b lg:border-b-0 lg:border-r border-white/[0.08]">
        <div className="flex-1 flex flex-col items-center justify-center py-6">
          <img
            src="/assets/aistudio/images_039ade16.jpeg"
            alt="Delta Exchange India"
            referrerPolicy="no-referrer"
            className="w-full max-w-[520px] rounded-2xl object-contain"
          />
        </div>

        <div className="relative z-10 max-w-lg mx-auto lg:mx-0 space-y-3 text-center lg:text-left">
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-[1.18]"
            style={{ textWrap: 'balance' }}
          >
            Live crypto, US stocks &amp; options trading
          </h1>
          <p className="text-xs sm:text-sm text-[#9aa4b2] leading-relaxed font-light">
            Real-time pricing across Bitcoin, altcoins, US companies, and global indices with leveraged futures and options.
          </p>
        </div>
      </div>

      {/* Right / Bottom Sign-In Panel */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-white">Client Login</h2>
            <p className="text-sm text-[#9aa4b2] font-light">
              Enter your Mobile Number and Mail ID to access your trading desk and INR wallet.
            </p>
          </div>

          <form onSubmit={(e) => void handleClientLogin(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#9aa4b2] mb-1.5">Mobile Number</label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-[#6e7787] absolute left-3.5 pointer-events-none" />
                <span className="pl-10 pr-2 text-xs font-mono text-[#9aa4b2] border-r border-white/[0.1] select-none absolute left-0">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder="98765 43210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/[^\d+\s-]/g, '').slice(0, 18))}
                  className="w-full min-h-[48px] pl-[78px] pr-3.5 rounded-xl bg-[#181b21] border border-white/[0.12] focus:border-[#ff6600] text-sm text-white placeholder-[#5c6677] outline-none tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9aa4b2] mb-1.5">Mail ID</label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-[#6e7787] absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  inputMode="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl bg-[#181b21] border border-white/[0.12] focus:border-[#ff6600] text-sm text-white placeholder-[#5c6677] outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[52px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
            >
              <span>{loading ? 'Connecting…' : 'Continue with Mobile & Mail'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-3 text-[11px] text-[#6e7787]">
            <div className="h-px flex-1 bg-white/[0.08]" />
            <span>OR</span>
            <div className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <div className="space-y-4">
            <button
              onClick={() => void handleGoogleSignIn()}
              disabled={loading}
              className="w-full min-h-[50px] flex items-center justify-center gap-3 rounded-xl bg-white text-[#0b0e11] font-semibold text-sm hover:bg-[#e5e9f0] active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed px-5"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{loading ? 'Connecting Google Account…' : 'Continue with Google'}</span>
            </button>

            {error && (
              <div className="rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 px-4 py-3 text-xs text-[#fca5a5]">
                {error}
              </div>
            )}

            <PWAInstallButton />
          </div>

          <div className="pt-5 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#9aa4b2]">
            <div className="flex items-start gap-2.5">
              <TrendingUp className="w-4 h-4 text-[#00c076] shrink-0 mt-0.5" />
              <span>Live BTC, stocks &amp; options</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#00c076] shrink-0 mt-0.5" />
              <span>Private client wallets &amp; KYC</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#00c076] shrink-0 mt-0.5" />
              <span>iPhone &amp; Android PWA</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
