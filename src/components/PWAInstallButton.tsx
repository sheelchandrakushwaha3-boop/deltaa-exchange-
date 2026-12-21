import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false, className = '' }) => {
  const { isInstallable, isInstalled, isIOS, isIOSNonSafari, isInAppBrowser, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [copied, setCopied] = useState(false);

  // Only hide when actually launched as an installed standalone home-screen app
  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setGuideTab(isIOS ? 'ios' : 'android');
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      const origin = window.location.origin;
      const openUrl = origin.includes('ais-dev-')
        ? origin.replace('ais-dev-', 'ais-pre-')
        : origin;
      await navigator.clipboard.writeText(openUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-xl transition-colors font-semibold whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-[#ff6600]/15 border border-[#ff6600]/40 text-[#ff7a1f] hover:bg-[#ff6600]/25'
            : 'bg-[#181b21] border border-white/[0.12] text-[#e5e9f0] hover:border-[#ff6600]/50 hover:text-white'
        } ${
          compact ? 'min-h-[38px] px-3 text-xs' : 'min-h-[48px] px-4 text-sm w-full'
        } ${className}`}
      >
        <Download className="w-4 h-4 shrink-0 text-[#ff7a1f]" />
        <span>{compact ? 'Install App' : 'Install Mobile App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#14171d] border-t sm:border border-white/[0.12] p-6 pb-8 sm:pb-6 space-y-4 shadow-2xl pb-safe max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto -mt-2 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-[#ff7a1f]" />
                  Install App on Mobile
                </h3>
                <p className="text-xs text-[#9aa4b2] leading-relaxed">
                  Add <strong className="text-white">Deltaa Exchange</strong> to your Home Screen for one-tap full-screen trading.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl bg-white/[0.05] text-[#9aa4b2] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Android / iPhone Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0e1116] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setGuideTab('android')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === 'android' ? 'bg-[#ff6600] text-white' : 'text-[#9aa4b2] hover:text-white'
                }`}
              >
                Android (Chrome)
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('ios')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  guideTab === 'ios' ? 'bg-[#ff6600] text-white' : 'text-[#9aa4b2] hover:text-white'
                }`}
              >
                iPhone (Safari)
              </button>
            </div>

            {guideTab === 'ios' && (isIOSNonSafari || isInAppBrowser) && (
              <div className="rounded-xl bg-[#ff6600]/12 border border-[#ff6600]/40 p-3 flex items-start gap-2.5 text-xs text-[#fed7aa] leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-[#ff7a1f] shrink-0 mt-0.5" />
                <span>
                  iPhone par app <strong>WhatsApp / Chrome</strong> se install nahi hota. Neeche se link copy karke <strong>Safari browser</strong> me paste karein.
                </span>
              </div>
            )}

            {guideTab === 'android' && isInAppBrowser && (
              <div className="rounded-xl bg-[#ff6600]/12 border border-[#ff6600]/40 p-3 flex items-start gap-2.5 text-xs text-[#fed7aa] leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-[#ff7a1f] shrink-0 mt-0.5" />
                <span>
                  WhatsApp ke andar se install nahi hota. Upar <strong>⋮ → Open in Chrome</strong> dabayein ya link copy karke Chrome me kholein.
                </span>
              </div>
            )}

            {guideTab === 'android' ? (
              <ol className="space-y-3.5 text-sm text-[#cbd5e1]">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Open the app link in <strong className="text-white">Google Chrome</strong> (not inside WhatsApp).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-0.5"><MoreVertical className="w-3.5 h-3.5" /> 3-dot menu</strong> in the top-right corner of Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong> → <strong className="text-white">Install</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3.5 text-sm text-[#cbd5e1]">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Open this link in <strong className="text-white">Safari</strong> browser on your iPhone (if opened from WhatsApp, tap the <strong className="text-white">Safari compass icon</strong> at bottom-right).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5" /> Share</strong> button at the bottom bar of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#1e232c] text-[#ff7a1f] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Scroll down and tap <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5" /> Add to Home Screen</strong> → <strong className="text-white">Add</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="w-full min-h-[46px] rounded-xl bg-[#0e1116] border border-white/[0.12] hover:border-[#00c076]/50 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#00c076]" />
                    <span className="text-[#00c076]">
                      {guideTab === 'ios' ? 'Link Copied! Paste in Safari' : 'Link Copied! Paste in Chrome'}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#ff7a1f]" />
                    <span>
                      {guideTab === 'ios' ? 'Copy Link to Open in Safari' : 'Copy Link to Open in Chrome'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[48px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] text-white font-semibold text-sm transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
