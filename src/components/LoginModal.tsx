import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Mail, Phone, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { ADMIN_EMAIL } from '../types';
import { DeltaLogo } from './DeltaLogo';

export const PENDING_CONTACT_KEY = 'delta_pending_client_contact';
const SAVED_CONTACT_PREFILL_KEY = 'delta_client_prefill';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

export const LoginModal: React.FC<Props> = ({
  isOpen,
  onClose,
  title = 'Login to Delta Exchange',
  subtitle = 'Enter your Mobile Number and Mail ID to access live trading, wallet & KYC.',
}) => {
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem(SAVED_CONTACT_PREFILL_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { mobile?: string; contactEmail?: string };
        if (parsed.mobile && !mobile) setMobile(parsed.mobile);
        if (parsed.contactEmail && !email) setEmail(parsed.contactEmail);
      }
    } catch {
      // ignore storage issues
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const sanitizeMobile = (val: string) => val.replace(/[^\d+\s-]/g, '').slice(0, 18);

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
      setError('Admin account must verify via the "Sign in with Google" button below.');
      return;
    }

    setLoading(true);
    try {
      const contactDraft = {
        mobile: mobile.trim().startsWith('+') ? mobile.trim() : `+91 ${digits}`,
        contactEmail: cleanEmail,
      };
      sessionStorage.setItem(PENDING_CONTACT_KEY, JSON.stringify(contactDraft));
      try {
        localStorage.setItem(SAVED_CONTACT_PREFILL_KEY, JSON.stringify(contactDraft));
      } catch {
        // ignore quota/private mode errors
      }
      googleProvider.setCustomParameters({
        prompt: 'select_account',
        login_hint: cleanEmail,
      });
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      sessionStorage.removeItem(PENDING_CONTACT_KEY);
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in was cancelled. Tap again when ready.');
      } else if (msg.includes('popup-blocked')) {
        setError('Popup blocked by browser. If you opened this link in WhatsApp, tap ⋮ and open in Chrome or Safari.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDirectGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in was cancelled before completion.');
      } else if (msg.includes('popup-blocked')) {
        setError('Popup blocked. Please open this link in Chrome or Safari.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#14171d] border-t sm:border border-white/[0.1] rounded-t-3xl sm:rounded-2xl p-6 pb-8 sm:pb-6 space-y-5 shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="w-10 h-1 bg-white/20 rounded-full mx-auto -mt-2 mb-1 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <DeltaLogo compact showRegion />
            <h2 className="text-lg font-semibold text-white pt-1">{title}</h2>
            <p className="text-xs text-[#9aa4b2] leading-relaxed">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] text-[#9aa4b2] hover:text-white hover:bg-white/[0.1]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleClientLogin(e)} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#9aa4b2] mb-1.5">
              Mobile Number
            </label>
            <div className="relative flex items-center">
              <Phone className="w-4 h-4 text-[#6e7787] absolute left-3.5 pointer-events-none" />
              <span className="pl-10 pr-2 text-xs font-mono text-[#9aa4b2] border-r border-white/[0.1] select-none absolute left-0">
                +91
              </span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="98765 43210"
                value={mobile}
                onChange={(e) => setMobile(sanitizeMobile(e.target.value))}
                className="w-full min-h-[48px] pl-[78px] pr-3.5 rounded-xl bg-[#0e1116] border border-white/[0.12] focus:border-[#ff6600] text-sm text-white placeholder-[#5c6677] outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9aa4b2] mb-1.5">
              Mail ID
            </label>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-[#6e7787] absolute left-3.5 pointer-events-none" />
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl bg-[#0e1116] border border-white/[0.12] focus:border-[#ff6600] text-sm text-white placeholder-[#5c6677] outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#e5484d]/10 border border-[#e5484d]/30 px-3.5 py-2.5 text-xs text-[#fca5a5] leading-relaxed">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[50px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            <span>{loading ? 'Verifying & Signing In…' : 'Continue with Mobile & Mail'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="flex items-center gap-3 text-[11px] text-[#6e7787]">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span>OR</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        <button
          type="button"
          onClick={() => void handleDirectGoogle()}
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-white hover:bg-[#e5e9f0] text-[#0e1116] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
          <span>Sign in with Google</span>
        </button>

        <div className="flex items-start gap-2 text-[11px] text-[#6e7787] leading-relaxed">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00c076] shrink-0 mt-0.5" />
          <span>
            One-time login — once verified, your account stays logged in permanently on your mobile until you tap Sign Out.
          </span>
        </div>
      </div>
    </div>
  );
};
