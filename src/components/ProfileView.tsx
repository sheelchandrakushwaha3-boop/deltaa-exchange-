import React, { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { CheckCircle2, Clock, LogOut, Shield, Upload, UserCheck } from 'lucide-react';
import { auth } from '../lib/firebase';
import { submitClientKyc, tryAutoVerifyKyc, updateClientContactProfile } from '../lib/firestoreService';
import { compressImageToDataUrl, isSafeImageSrc } from '../lib/imageUtils';
import { PWAInstallButton } from './PWAInstallButton';
import { KYC_AUTO_VERIFY_MS, type KycDocs, type UserProfile } from '../types';

interface Props {
  profile: UserProfile;
  kycDocs: KycDocs | null;
  isAdmin: boolean;
  onOpenAdmin: () => void;
}

export const ProfileView: React.FC<Props> = ({ profile, kycDocs, isAdmin, onOpenAdmin }) => {
  const [mobile, setMobile] = useState(profile.mobile);
  const [contactEmail, setContactEmail] = useState(profile.contactEmail || profile.email);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // KYC state
  const [idDocDataUrl, setIdDocDataUrl] = useState('');
  const [idDocName, setIdDocName] = useState('');
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [selfieName, setSelfieName] = useState('');
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [kycMsg, setKycMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  useEffect(() => {
    setMobile(profile.mobile);
    setContactEmail(profile.contactEmail || profile.email);
  }, [profile.mobile, profile.contactEmail, profile.email]);

  // 10-minute pending countdown timer + automatic verification trigger
  useEffect(() => {
    if (profile.kycStatus !== 'PENDING' || !profile.kycSubmittedAt) {
      setRemainingMs(0);
      return;
    }

    const submittedMs = profile.kycSubmittedAt.toMillis();
    let autoTriggered = false;

    const updateTimer = () => {
      const target = submittedMs + KYC_AUTO_VERIFY_MS;
      const left = Math.max(0, target - Date.now());
      setRemainingMs(left);
      if (left === 0 && !autoTriggered) {
        autoTriggered = true;
        void tryAutoVerifyKyc(profile.uid);
      }
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(interval);
  }, [profile.kycStatus, profile.kycSubmittedAt, profile.uid]);

  const formatCountdown = (ms: number) => {
    const totalSec = Math.ceil(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      await updateClientContactProfile(profile.uid, mobile, contactEmail);
      setProfileMsg({ text: 'Contact details updated.', kind: 'success' });
    } catch (err) {
      setProfileMsg({
        text: err instanceof Error ? err.message : 'Unable to save contact details.',
        kind: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'id' | 'selfie'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKycMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file, 640, 0.74);
      if (kind === 'id') {
        setIdDocDataUrl(compressed);
        setIdDocName(file.name);
      } else {
        setSelfieDataUrl(compressed);
        setSelfieName(file.name);
      }
    } catch (err) {
      setKycMsg({
        text: err instanceof Error ? err.message : 'Could not process image.',
        kind: 'error',
      });
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setKycMsg(null);
    if (!mobile.trim() || !contactEmail.trim()) {
      setKycMsg({ text: 'Please fill in both your Mail ID and Mobile Number.', kind: 'error' });
      return;
    }
    if (!idDocDataUrl || !selfieDataUrl) {
      setKycMsg({ text: 'Please upload both your Aadhaar/ID document and a selfie.', kind: 'error' });
      return;
    }

    setSubmittingKyc(true);
    try {
      await submitClientKyc({
        uid: profile.uid,
        mobile,
        contactEmail,
        idDocDataUrl,
        selfieDataUrl,
        idDocName: idDocName || 'id-proof.jpg',
        selfieName: selfieName || 'selfie.jpg',
      });
      setKycMsg({
        text: 'KYC Pending — Your documents have been submitted. It will be approved automatically after 10 minutes or as soon as reviewed.',
        kind: 'success',
      });
    } catch (err) {
      setKycMsg({
        text: err instanceof Error ? err.message : 'Failed to submit KYC.',
        kind: 'error',
      });
    } finally {
      setSubmittingKyc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Summary Header */}
      <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {profile.photoURL && isSafeImageSrc(profile.photoURL) ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover ring-1 ring-white/15 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-[#181d25] border border-white/10 flex items-center justify-center text-lg font-semibold text-[#10b981] shrink-0">
              {profile.displayName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-white truncate">{profile.displayName}</h1>
            <p className="text-xs text-[#8b95a5] truncate">{profile.email}</p>
            <div className="flex items-center gap-2 mt-1.5 text-xs flex-wrap">
              <span className="font-mono text-[#cbd5e1]">{profile.clientId}</span>
              <span className="text-[#4b5563]">·</span>
              <span className={profile.accountStatus === 'ACTIVE' ? 'text-[#10b981]' : 'text-[#ef4444]'}>
                {profile.accountStatus}
              </span>
              <span className="text-[#4b5563]">·</span>
              <span
                className={
                  profile.kycStatus === 'VERIFIED'
                    ? 'text-[#10b981]'
                    : profile.kycStatus === 'PENDING'
                    ? 'text-[#f59e0b]'
                    : profile.kycStatus === 'REJECTED'
                    ? 'text-[#ef4444]'
                    : 'text-[#8b95a5]'
                }
              >
                KYC {profile.kycStatus.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          {isAdmin && (
            <button
              onClick={onOpenAdmin}
              className="min-h-[46px] px-4 rounded-xl bg-[#10b981]/15 border border-[#10b981]/40 text-[#10b981] text-sm font-semibold hover:bg-[#10b981]/25 transition-colors flex items-center justify-center gap-2"
            >
              <Shield className="w-4 h-4" />
              Admin Panel
            </button>
          )}
          <button
            onClick={() => void signOut(auth)}
            className="min-h-[46px] px-4 rounded-xl bg-[#181d25] border border-white/10 text-sm font-medium text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Contact Details */}
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">Contact Details</h2>
              <p className="text-xs text-[#8b95a5] mt-1">
                Keep your Mobile Number and Mail ID updated for payout alerts and verification.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#9aa4b2] block">Mobile Number</label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#9aa4b2] block">Mail ID</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>

            {profileMsg && (
              <div
                className={`rounded-xl px-4 py-3 text-xs border ${
                  profileMsg.kind === 'success'
                    ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                    : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full min-h-[48px] rounded-xl bg-white text-[#0b0e11] font-semibold text-sm hover:bg-[#e5e9f0] transition-colors disabled:opacity-50"
            >
              {savingProfile ? 'Saving…' : 'Save Contact Details'}
            </button>
          </form>

          {/* App Install Utility */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Home Screen App</h3>
            <p className="text-xs text-[#8b95a5]">
              Install Deltaa Exchange for instant launch on iPhone (Safari) and Android (Chrome).
            </p>
            <PWAInstallButton />
          </div>
        </div>

        {/* KYC Verification */}
        <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#10b981]" />
                KYC Verification
              </h2>
              <p className="text-xs text-[#8b95a5] mt-1">
                Upload Aadhaar/ID proof and a clear selfie to verify your account.
              </p>
            </div>
          </div>

          {profile.kycStatus === 'VERIFIED' ? (
            <div className="rounded-2xl bg-[#10b981]/10 border border-[#10b981]/30 p-6 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#10b981] mx-auto" />
              <p className="text-lg font-semibold text-white">KYC Approved</p>
              <p className="text-xs font-mono uppercase tracking-wider text-[#10b981]">VERIFIED</p>
              <p className="text-xs text-[#9aa4b2] leading-relaxed">
                Congratulations! Your KYC has been approved. Deposits, live trading, and payouts are fully active.
              </p>
            </div>
          ) : profile.kycStatus === 'PENDING' ? (
            <div className="rounded-2xl bg-[#f59e0b]/10 border border-[#f59e0b]/30 p-6 text-center space-y-3">
              <Clock className="w-9 h-9 text-[#f59e0b] mx-auto" />
              <p className="text-lg font-semibold text-white">KYC Pending</p>
              <p className="font-mono text-3xl font-semibold text-[#f59e0b] tabular-nums">
                {formatCountdown(remainingMs)}
              </p>
              <p className="text-xs text-[#cbd5e1] leading-relaxed">
                Your KYC is under review. You will receive a <strong className="text-white">KYC Approved</strong> confirmation as soon as it is approved (or automatically when the 10-minute timer completes).
              </p>
              {kycDocs && (
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
                  {isSafeImageSrc(kycDocs.idDocDataUrl) && (
                    <div className="space-y-1">
                      <img src={kycDocs.idDocDataUrl} alt="Uploaded ID" className="w-full h-24 object-cover rounded-lg" />
                      <p className="text-[11px] text-[#9aa4b2] truncate">ID Proof</p>
                    </div>
                  )}
                  {isSafeImageSrc(kycDocs.selfieDataUrl) && (
                    <div className="space-y-1">
                      <img src={kycDocs.selfieDataUrl} alt="Uploaded selfie" className="w-full h-24 object-cover rounded-lg" />
                      <p className="text-[11px] text-[#9aa4b2] truncate">Selfie</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitKyc(e)} className="space-y-4">
              {profile.kycStatus === 'REJECTED' && (
                <div className="rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 px-4 py-3 text-xs text-[#fca5a5]">
                  Previous KYC submission was rejected. Please re-upload clear images and submit again.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#0b0e11] border border-white/[0.06] px-3.5 py-2.5">
                  <p className="text-[#6e7787]">Mail ID</p>
                  <p className="text-white truncate mt-0.5">{contactEmail || 'Set on left'}</p>
                </div>
                <div className="rounded-xl bg-[#0b0e11] border border-white/[0.06] px-3.5 py-2.5">
                  <p className="text-[#6e7787]">Mobile</p>
                  <p className="font-mono text-white truncate mt-0.5">{mobile || 'Set on left'}</p>
                </div>
              </div>

              <label className="block cursor-pointer rounded-xl border border-dashed border-white/20 bg-[#0b0e11] hover:border-[#10b981]/60 transition-colors p-4">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => void handleFileChange(e, 'id')}
                />
                {idDocDataUrl ? (
                  <div className="flex items-center gap-3">
                    <img src={idDocDataUrl} alt="ID preview" className="w-16 h-12 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Aadhaar / ID attached</p>
                      <p className="text-xs text-[#10b981] truncate">{idDocName}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <Upload className="w-5 h-5 text-[#9aa4b2] shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-white">Upload Aadhaar / Government ID</p>
                      <p className="text-xs text-[#6e7787]">JPG, PNG, or WebP photo</p>
                    </div>
                  </div>
                )}
              </label>

              <label className="block cursor-pointer rounded-xl border border-dashed border-white/20 bg-[#0b0e11] hover:border-[#10b981]/60 transition-colors p-4">
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="sr-only"
                  onChange={(e) => void handleFileChange(e, 'selfie')}
                />
                {selfieDataUrl ? (
                  <div className="flex items-center gap-3">
                    <img src={selfieDataUrl} alt="Selfie preview" className="w-16 h-12 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">Selfie attached</p>
                      <p className="text-xs text-[#10b981] truncate">{selfieName}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <Upload className="w-5 h-5 text-[#9aa4b2] shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-white">Upload Selfie Photo</p>
                      <p className="text-xs text-[#6e7787]">Clear front-facing portrait</p>
                    </div>
                  </div>
                )}
              </label>

              {kycMsg && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs border ${
                    kycMsg.kind === 'success'
                      ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                      : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                  }`}
                >
                  {kycMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingKyc}
                className="w-full min-h-[50px] rounded-xl bg-[#10b981] text-[#052e16] font-semibold text-sm hover:bg-[#0ea572] transition-colors disabled:opacity-50"
              >
                {submittingKyc ? 'Uploading & Submitting…' : 'Submit KYC for Verification'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
