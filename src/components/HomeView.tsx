import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  Check,
  Copy,
  Cpu,
  Gift,
  Headphones,
  LogOut,
  MessageCircle,
  MoreVertical,
  ScanLine,
  Search,
  Share2,
  Shield,
  TrendingUp,
  UserCircle2,
  Wallet,
  X,
} from 'lucide-react';
import { formatINR, formatPrice } from '../lib/markets';
import { KYC_AUTO_VERIFY_MS, type MarketAsset, type NavTab, type UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  markets: MarketAsset[];
  profile: UserProfile | null;
  isAdmin: boolean;
  onOpenSearch: () => void;
  onOpenLogin: () => void;
  onSelectContract: (symbol: string, mode?: 'futures' | 'options') => void;
  onNavigate: (tab: NavTab) => void;
  onSignOut: () => void;
}

type HomeGroup = 'futures' | 'opt_btc' | 'opt_eth' | 'opt_xaut' | 'rwa_comdty' | 'rwa_stocks' | 'rwa_indices';
type SortTab = 'new' | 'gainers' | 'volume' | 'oi';

const parseVolScore = (label: string): number => {
  const clean = label.replace(/[$₹,\s]/g, '').toUpperCase();
  const num = parseFloat(clean) || 0;
  if (clean.endsWith('B')) return num * 1e9;
  if (clean.endsWith('M')) return num * 1e6;
  if (clean.endsWith('K')) return num * 1e3;
  return num;
};

const TickerAreaChart: React.FC<{ data: number[]; positive: boolean; id: string }> = ({
  data,
  positive,
  id,
}) => {
  const w = 110;
  const h = 44;
  const safe = data.length >= 2 ? data : [1, 1];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = Math.max(max - min, 0.0001);
  const pts = safe.map((v, i) => ({
    x: (i / (safe.length - 1)) * w,
    y: h - ((v - min) / span) * (h - 10) - 4,
  }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;
  const color = positive ? '#00c076' : '#e5484d';

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="w-full h-full block"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`tk-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.42" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#tk-${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const HomeView: React.FC<Props> = ({
  markets,
  profile,
  isAdmin,
  onOpenSearch,
  onOpenLogin,
  onSelectContract,
  onNavigate,
  onSignOut,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeGroup, setActiveGroup] = useState<HomeGroup>('futures');
  const [sortTab, setSortTab] = useState<SortTab>('gainers');
  const [sortDesc, setSortDesc] = useState(true);
  const [sheet, setSheet] = useState<'offers' | 'chat' | 'more' | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [kycLeft, setKycLeft] = useState<string | null>(null);

  // Rotate promo carousel gently every 6s
  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveSlide((s) => (s + 1) % 3);
    }, 6000);
    return () => window.clearInterval(id);
  }, []);

  // Compute remaining KYC countdown if PENDING
  useEffect(() => {
    if (!profile || profile.kycStatus !== 'PENDING' || !profile.kycSubmittedAt?.toMillis) {
      setKycLeft(null);
      return;
    }
    const update = () => {
      const target = profile.kycSubmittedAt!.toMillis() + KYC_AUTO_VERIFY_MS;
      const diff = Math.max(0, target - Date.now());
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setKycLeft(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    };
    update();
    const t = window.setInterval(update, 1000);
    return () => window.clearInterval(t);
  }, [profile]);

  const handleCopyLink = async () => {
    try {
      const origin = window.location.origin;
      const shareUrl = origin.includes('ais-dev-')
        ? origin.replace('ais-dev-', 'ais-pre-')
        : origin;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  // Top ticker cards matching screenshot: BTC, ETH, XAUT, SOL
  const tickerCards = useMemo(() => {
    const preferred = ['BTCUSDT', 'ETHUSDT', 'XAUUSD', 'SOLUSDT', 'BNBUSDT'];
    const found: MarketAsset[] = [];
    for (const sym of preferred) {
      const m = markets.find((x) => x.symbol === sym);
      if (m) found.push(m);
    }
    return found.length > 0 ? found : markets.slice(0, 4);
  }, [markets]);

  // Price Change Distribution (live ratio)
  const distribution = useMemo(() => {
    let adv = 0;
    let dec = 0;
    let flat = 0;
    for (const m of markets) {
      if (m.changePct24h > 0.05) adv++;
      else if (m.changePct24h < -0.05) dec++;
      else flat++;
    }
    const total = Math.max(1, adv + dec + flat);
    return {
      adv,
      dec,
      flat,
      decPct: (dec / total) * 100,
      flatPct: (flat / total) * 100,
      advPct: (adv / total) * 100,
    };
  }, [markets]);

  // Filtered & sorted contract rows
  const displayContracts = useMemo(() => {
    let list = [...markets];
    if (activeGroup === 'rwa_comdty') {
      list = list.filter((m) => m.category === 'Commodities');
    } else if (activeGroup === 'rwa_stocks') {
      list = list.filter((m) => m.category === 'US Stocks' || m.category === 'Equities');
    } else if (activeGroup === 'rwa_indices') {
      list = list.filter((m) => m.category === 'Indices');
    } else if (activeGroup === 'opt_btc') {
      list = list.filter((m) => m.symbol === 'BTCUSDT');
    } else if (activeGroup === 'opt_eth') {
      list = list.filter((m) => m.symbol === 'ETHUSDT');
    } else if (activeGroup === 'opt_xaut') {
      list = list.filter((m) => m.symbol === 'XAUUSD');
    }

    if (sortTab === 'gainers') {
      list.sort((a, b) => (sortDesc ? b.changePct24h - a.changePct24h : a.changePct24h - b.changePct24h));
    } else if (sortTab === 'volume' || sortTab === 'oi') {
      list.sort((a, b) =>
        sortDesc ? parseVolScore(b.volumeLabel) - parseVolScore(a.volumeLabel) : parseVolScore(a.volumeLabel) - parseVolScore(b.volumeLabel)
      );
    } else if (sortTab === 'new') {
      list.reverse();
    }
    return list;
  }, [markets, activeGroup, sortTab, sortDesc]);

  // Stepper state matching screenshot
  const kycDone = profile?.kycStatus === 'VERIFIED';
  const kycPending = profile?.kycStatus === 'PENDING';
  const hasFunds = (profile?.balance ?? 0) > 0;

  const step1State = !profile ? 'active' : kycDone ? 'done' : 'active';
  const step2State = !profile ? 'idle' : kycDone && !hasFunds ? 'active' : hasFunds ? 'done' : 'idle';
  const step3State = hasFunds ? 'done' : kycDone ? 'idle' : 'idle';

  const ctaConfig = !profile
    ? {
        label: 'Login with Mobile & Mail',
        sub: 'Instant access · No app download needed',
        action: onOpenLogin,
      }
    : kycPending
    ? {
        label: kycLeft ? `KYC Pending (${kycLeft})` : 'View KYC Status',
        sub: 'Auto-verifying your submitted documents',
        action: () => onNavigate('profile'),
      }
    : !kycDone
    ? {
        label: 'Complete KYC',
        sub: 'Takes less than 3 minutes',
        action: () => onNavigate('profile'),
      }
    : !hasFunds
    ? {
        label: 'Deposit Funds',
        sub: 'Instant UPI & QR code funding',
        action: () => onNavigate('wallet'),
      }
    : {
        label: 'Start Trading Live',
        sub: `Available balance: ${formatINR(profile.balance)}`,
        action: () => onSelectContract('BTCUSDT', 'futures'),
      };

  const renderStepCircle = (num: number, state: 'idle' | 'active' | 'done') => {
    if (state === 'done') {
      return (
        <div className="w-8 h-8 rounded-full bg-[#00c076] text-[#052e16] flex items-center justify-center shrink-0">
          <Check className="w-4 h-4 stroke-[3]" />
        </div>
      );
    }
    if (state === 'active') {
      return (
        <div className="w-8 h-8 rounded-full border-2 border-[#00c076] bg-[#181b21] text-white text-sm font-semibold flex items-center justify-center shrink-0">
          {num}
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-full border border-white/20 bg-[#181b21] text-[#6e7787] text-sm font-medium flex items-center justify-center shrink-0">
        {num}
      </div>
    );
  };

  const isOptionsGroup =
    activeGroup === 'opt_btc' || activeGroup === 'opt_eth' || activeGroup === 'opt_xaut';

  return (
    <div className="space-y-5">
      {/* Mobile Top Search & Utility Header (exact match to screenshot) */}
      <div className="lg:hidden flex items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => (profile ? onNavigate('profile') : onOpenLogin())}
          aria-label="Profile or Login"
          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#cbd5e1] hover:text-white shrink-0"
        >
          <UserCircle2 className="w-7 h-7 stroke-[1.5]" />
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex-1 min-w-0 min-h-[42px] px-3 rounded-xl bg-[#181b21] border border-white/[0.1] flex items-center gap-2 text-left"
        >
          <Search className="w-4 h-4 text-[#8b95a5] shrink-0" />
          <span className="text-sm text-[#e5e9f0] font-medium truncate">
            BTCUSD <span aria-hidden="true">🔥</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => (profile ? onNavigate('wallet') : onOpenLogin())}
          aria-label="Deposit QR"
          className="min-h-[40px] min-w-[38px] flex items-center justify-center text-[#cbd5e1] hover:text-white shrink-0"
        >
          <ScanLine className="w-5 h-5 stroke-[1.7]" />
        </button>

        <button
          type="button"
          onClick={() => (profile ? onNavigate('wallet') : onOpenLogin())}
          aria-label="Wallet"
          className="min-h-[40px] min-w-[38px] flex items-center justify-center text-[#cbd5e1] hover:text-white shrink-0"
        >
          <Wallet className="w-5 h-5 stroke-[1.7]" />
        </button>

        <button
          type="button"
          onClick={() => (isAdmin ? onNavigate('admin') : setSheet('offers'))}
          aria-label={isAdmin ? 'Admin Panel' : 'Notifications and offers'}
          className={`relative min-h-[40px] flex items-center justify-center shrink-0 transition-colors ${
            isAdmin
              ? 'px-2.5 gap-1 rounded-lg bg-[#00c076]/15 border border-[#00c076]/40 text-[#00c076] text-xs font-semibold'
              : 'min-w-[38px] text-[#cbd5e1] hover:text-white'
          }`}
        >
          {isAdmin ? (
            <>
              <Shield className="w-4 h-4" />
              <span>Admin</span>
            </>
          ) : (
            <Bell className="w-5 h-5 stroke-[1.7]" />
          )}
        </button>
      </div>

      {/* Top Row: Onboarding Stepper Card + Promo Carousel (responsive 2-col on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-4 items-stretch">
        {/* Stepper Onboarding Card */}
        <section className="rounded-2xl bg-[#181b21] border border-white/[0.08] p-5 flex flex-col justify-between gap-5">
          <div className="grid grid-cols-3 items-start relative">
            {/* Connector hairline */}
            <div className="absolute left-[16%] right-[16%] top-4 h-px bg-white/[0.12] z-0" aria-hidden="true" />

            <div className="flex flex-col items-center gap-2 relative z-10 text-center">
              {renderStepCircle(1, step1State)}
              <span className="text-xs font-medium text-white">
                {!profile ? 'Login' : kycDone ? 'KYC Approved' : kycPending ? 'KYC Pending' : 'Complete KYC'}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 relative z-10 text-center">
              {renderStepCircle(2, step2State)}
              <span className={`text-xs font-medium ${step2State === 'idle' ? 'text-[#6e7787]' : 'text-white'}`}>
                {!profile ? 'Complete KYC' : 'Add Bank'}
              </span>
            </div>

            <div className="flex flex-col items-center gap-2 relative z-10 text-center">
              {renderStepCircle(3, step3State)}
              <span className={`text-xs font-medium ${step3State === 'idle' ? 'text-[#6e7787]' : 'text-white'}`}>
                Deposit Funds
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2.5 text-center">
            <button
              type="button"
              onClick={ctaConfig.action}
              className="min-h-[48px] px-7 rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] active:scale-[0.98] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg shadow-[#ff6600]/20 whitespace-nowrap"
            >
              <span>{ctaConfig.label}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-xs text-[#9aa4b2]">{ctaConfig.sub}</p>
            <PWAInstallButton compact className="mt-0.5" />
          </div>
        </section>

        {/* Promo Carousel (matches Zero Closing Fees banner in screenshot) */}
        <section className="flex flex-col justify-center gap-2.5">
          {activeSlide === 0 && (
            <button
              type="button"
              onClick={() => onSelectContract('BTCUSDT', 'futures')}
              className="w-full text-left rounded-2xl bg-[#fdf8ec] px-4 py-4 sm:px-5 sm:py-5 flex items-center justify-between gap-3 overflow-hidden min-h-[104px] lg:min-h-[148px] transition-transform active:scale-[0.99]"
            >
              <div className="space-y-2 min-w-0">
                <h3 className="text-[19px] sm:text-2xl font-bold tracking-tight text-[#111827] leading-tight">
                  <span className="text-[#00a859]">Zero</span> Closing Fees
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-semibold text-[#1f2937]">
                  <span className="px-2 py-0.5 rounded bg-[#d96c3f] text-white whitespace-nowrap">
                    BTCUSD, ETHUSD
                  </span>
                  <span className="whitespace-nowrap">- 30m</span>
                  <span className="text-[#9ca3af]">|</span>
                  <span className="px-2 py-0.5 rounded bg-[#d96c3f] text-white whitespace-nowrap">
                    Other Futures
                  </span>
                  <span className="whitespace-nowrap">- 15m</span>
                </div>
              </div>

              {/* Clean inline SVG badge matching screenshot illustration */}
              <svg viewBox="0 0 88 74" className="w-[74px] sm:w-[88px] h-auto shrink-0" aria-hidden="true">
                <rect x="6" y="10" width="66" height="48" rx="7" fill="#fff" stroke="#1f2937" strokeWidth="2" />
                <rect x="16" y="34" width="6" height="14" rx="1" fill="#00a859" />
                <rect x="26" y="24" width="6" height="24" rx="1" fill="#e5484d" />
                <rect x="36" y="28" width="6" height="20" rx="1" fill="#00a859" />
                <rect x="46" y="18" width="6" height="30" rx="1" fill="#00a859" />
                <rect x="38" y="42" width="44" height="18" rx="4" fill="#111827" />
                <text x="60" y="54" textAnchor="middle" fill="#fff" fontSize="9.5" fontWeight="700" fontFamily="Montserrat, sans-serif">
                  0 FEE
                </text>
                <circle cx="62" cy="18" r="10" fill="#ff6600" opacity="0.18" />
                <circle cx="62" cy="18" r="6" fill="none" stroke="#ff6600" strokeWidth="2" />
                <path d="M62 15v3l2 1.5" stroke="#ff6600" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </svg>
            </button>
          )}

          {activeSlide === 1 && (
            <button
              type="button"
              onClick={() => onSelectContract('BTCUSDT', 'options')}
              className="w-full text-left rounded-2xl bg-[#112622] border border-[#00c076]/30 px-4 py-4 sm:px-5 sm:py-5 flex items-center justify-between gap-3 min-h-[104px] lg:min-h-[148px] transition-transform active:scale-[0.99]"
            >
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-[19px] sm:text-2xl font-bold tracking-tight text-white leading-tight">
                  Trade Live <span className="text-[#00c076]">Options</span>
                </h3>
                <p className="text-xs text-[#9ee8c7]">
                  BTC · ETH · SOL Calls &amp; Puts with 1D, 7D &amp; 30D expiries.
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-[#00c076] text-[#052e16] text-xs font-bold whitespace-nowrap shrink-0">
                Chain →
              </span>
            </button>
          )}

          {activeSlide === 2 && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="w-full text-left rounded-2xl bg-[#261a12] border border-[#ff6600]/30 px-4 py-4 sm:px-5 sm:py-5 flex items-center justify-between gap-3 min-h-[104px] lg:min-h-[148px] transition-transform active:scale-[0.99]"
            >
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-[19px] sm:text-2xl font-bold tracking-tight text-white leading-tight">
                  US Stocks &amp; <span className="text-[#ff7a1f]">Indices</span>
                </h3>
                <p className="text-xs text-[#fdba74]">
                  Search AAPL, TSLA, NVDA, S&amp;P 500 &amp; 350+ live coins.
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-[#ff6600] text-white text-xs font-bold whitespace-nowrap shrink-0">
                Search →
              </span>
            </button>
          )}

          {/* 3 Carousel indicator dots */}
          <div className="flex items-center justify-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`Promo slide ${i + 1}`}
                onClick={() => setActiveSlide(i)}
                className={`h-1.5 rounded-full transition-all ${
                  activeSlide === i ? 'w-4 bg-[#00c076]' : 'w-1.5 bg-white/25'
                }`}
              />
            ))}
          </div>
        </section>
      </div>

      {/* 5 Quick Actions Row (exact match to screenshot) */}
      <section className="grid grid-cols-5 gap-2 text-center">
        <button
          type="button"
          onClick={() => setSheet('offers')}
          className="flex flex-col items-center gap-2 py-1 group"
        >
          <div className="w-12 h-12 rounded-xl bg-[#181b21] border border-white/[0.06] flex items-center justify-center text-[#ff7a1f] group-hover:border-[#ff6600]/40 transition-colors">
            <Gift className="w-5 h-5" />
          </div>
          <span className="text-xs text-[#e5e9f0] font-medium leading-tight">Offers</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveGroup('rwa_stocks');
            onOpenSearch();
          }}
          className="flex flex-col items-center gap-2 py-1 group"
        >
          <div className="w-12 h-12 rounded-xl bg-[#181b21] border border-white/[0.06] flex items-center justify-center text-[#e5484d] group-hover:border-[#e5484d]/40 transition-colors">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-xs text-[#e5e9f0] font-medium">US Stocks</span>
            <span className="block text-[10px] text-[#6e7787] mt-0.5">Live Rates</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectContract('BTCUSDT', 'options')}
          className="flex flex-col items-center gap-2 py-1 group"
        >
          <div className="w-12 h-12 rounded-xl bg-[#181b21] border border-white/[0.06] flex items-center justify-center text-[#ff7a1f] group-hover:border-[#ff6600]/40 transition-colors">
            <Cpu className="w-5 h-5" />
          </div>
          <span className="text-xs text-[#e5e9f0] font-medium leading-tight">Options</span>
        </button>

        <button
          type="button"
          onClick={() => setSheet('chat')}
          className="flex flex-col items-center gap-2 py-1 group"
        >
          <div className="w-12 h-12 rounded-xl bg-[#181b21] border border-white/[0.06] flex items-center justify-center text-[#ff7a1f] group-hover:border-[#ff6600]/40 transition-colors">
            <Headphones className="w-5 h-5" />
          </div>
          <span className="text-xs text-[#e5e9f0] font-medium leading-tight">Live Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setSheet('more')}
          className="flex flex-col items-center gap-2 py-1 group"
        >
          <div className="w-12 h-12 rounded-xl bg-[#181b21] border border-white/[0.06] flex items-center justify-center text-[#ff7a1f] group-hover:border-[#ff6600]/40 transition-colors">
            <MoreVertical className="w-5 h-5" />
          </div>
          <span className="text-xs text-[#e5e9f0] font-medium leading-tight">More</span>
        </button>
      </section>

      {/* Horizontal Live Ticker Cards with Area Sparklines */}
      <section className="flex gap-3 overflow-x-auto terminal-scroll pb-1 -mx-4 px-4 lg:mx-0 lg:px-0 lg:grid lg:grid-cols-5">
        {tickerCards.map((asset) => {
          const up = asset.changePct24h >= 0;
          const displaySym = asset.symbol.endsWith('USDT')
            ? asset.symbol.replace('USDT', 'USD')
            : asset.symbol === 'XAUUSD'
            ? 'XAUTUSD'
            : asset.symbol;
          const prefix = asset.currency === 'INR' ? '₹' : '$';
          return (
            <button
              key={asset.symbol}
              type="button"
              onClick={() => onSelectContract(asset.symbol, 'futures')}
              className="relative min-w-[162px] lg:min-w-0 h-[92px] rounded-xl bg-[#181b21] border border-white/[0.08] hover:border-white/20 p-3 text-left overflow-hidden flex flex-col justify-between transition-colors shrink-0"
            >
              <div className="flex items-center justify-between gap-2 relative z-10">
                <span className="text-xs font-semibold text-[#cbd5e1] tracking-tight truncate">
                  {displaySym}
                </span>
                <span
                  className={`text-[11px] font-mono font-semibold tabular-nums whitespace-nowrap ${
                    up ? 'text-[#00c076]' : 'text-[#e5484d]'
                  }`}
                >
                  {up ? '▲ +' : '▼ '}
                  {asset.changePct24h.toFixed(2)}%
                </span>
              </div>

              <div className="font-mono text-base font-bold text-white tabular-nums relative z-10">
                {prefix}
                {formatPrice(asset.price, asset.decimals)}
              </div>

              <div className="absolute right-0 bottom-0 w-[62%] h-[46px] pointer-events-none opacity-90">
                <TickerAreaChart data={asset.sparkline} positive={up} id={asset.symbol} />
              </div>
            </button>
          );
        })}
      </section>

      {/* Price Change Distribution Bar */}
      <section className="space-y-2.5 pt-1">
        <div className="inline-block border-b border-dashed border-white/25 pb-0.5 text-sm font-medium text-[#cbd5e1]">
          Price Change Distribution
        </div>

        <div className="w-full h-2.5 rounded-full bg-[#1f242e] overflow-hidden flex gap-0.5">
          {distribution.decPct > 0 && (
            <div
              className="h-full bg-[#e5484d] transition-all duration-500"
              style={{ width: `${distribution.decPct}%` }}
            />
          )}
          {distribution.flatPct > 0 && (
            <div
              className="h-full bg-[#525b6c] transition-all duration-500"
              style={{ width: `${Math.max(2, distribution.flatPct)}%` }}
            />
          )}
          {distribution.advPct > 0 && (
            <div
              className="h-full bg-[#00c076] transition-all duration-500"
              style={{ width: `${distribution.advPct}%` }}
            />
          )}
        </div>

        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#9aa4b2]">
          <span>Decliners: {distribution.dec}</span>
          <span>Advancers: {distribution.adv}</span>
        </div>
      </section>

      {/* Grouped Futures / OPTIONS / RWA TOKENS Tabs (matches screenshot) */}
      <section className="space-y-3 pt-1">
        <div className="flex items-end gap-2.5 overflow-x-auto terminal-scroll pb-1 -mx-4 px-4 lg:mx-0 lg:px-0">
          <button
            type="button"
            onClick={() => setActiveGroup('futures')}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border ${
              activeGroup === 'futures'
                ? 'border-[#ff6600] text-[#ff7a1f] bg-[#ff6600]/[0.06]'
                : 'border-white/[0.12] text-[#cbd5e1] bg-[#181b21]'
            }`}
          >
            Futures
          </button>

          {/* Grouped OPTIONS */}
          <div className="rounded-xl border border-white/[0.12] bg-[#14171d] px-2 pb-1 pt-2 relative shrink-0 mt-2">
            <span className="absolute -top-2 left-2.5 bg-[#101216] px-1 text-[10px] font-semibold tracking-wider text-[#8b95a5]">
              OPTIONS
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'opt_btc', label: 'BTC' },
                  { id: 'opt_eth', label: 'ETH' },
                  { id: 'opt_xaut', label: 'XAUT' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveGroup(item.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeGroup === item.id
                      ? 'bg-[#ff6600]/20 text-[#ff7a1f]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grouped RWA TOKENS */}
          <div className="rounded-xl border border-white/[0.12] bg-[#14171d] px-2 pb-1 pt-2 relative shrink-0 mt-2">
            <span className="absolute -top-2 left-2.5 bg-[#101216] px-1 text-[10px] font-semibold tracking-wider text-[#8b95a5]">
              RWA TOKENS
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'rwa_comdty', label: 'Comdty' },
                  { id: 'rwa_stocks', label: 'US Stocks' },
                  { id: 'rwa_indices', label: 'Indices' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveGroup(item.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeGroup === item.id
                      ? 'bg-[#ff6600]/20 text-[#ff7a1f]'
                      : 'text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Secondary Sort Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto terminal-scroll pb-1">
          {(
            [
              { id: 'new', label: 'New' },
              { id: 'gainers', label: 'Top Gainers' },
              { id: 'volume', label: 'Top Volume' },
              { id: 'oi', label: 'Top OI' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSortTab(t.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                sortTab === t.id
                  ? 'bg-[#262b35] border-white/[0.14] text-white'
                  : 'bg-[#14171d] border-white/[0.06] text-[#8b95a5] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* Live Contract Table (solid green/red 24h change boxes matching screenshot) */}
      <section className="space-y-1">
        <div className="grid grid-cols-[1.35fr_1fr_90px] items-center px-1 pb-2 text-xs text-[#6e7787] border-b border-white/[0.06]">
          <span>Contract</span>
          <button
            type="button"
            onClick={() => {
              setSortTab('volume');
              setSortDesc((v) => !v);
            }}
            className="inline-flex items-center justify-end gap-1 hover:text-white transition-colors"
          >
            <span>Price | Vol</span>
            <ArrowUpDown className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSortTab('gainers');
              setSortDesc((v) => !v);
            }}
            className="inline-flex items-center justify-end gap-1 hover:text-white transition-colors"
          >
            <span>24h Chg.</span>
            <ArrowUpDown className="w-3 h-3" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {displayContracts.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#9aa4b2]">No US Stocks pinned yet in your quick list.</p>
              <button
                type="button"
                onClick={onOpenSearch}
                className="min-h-[44px] px-5 rounded-xl bg-[#ff6600] text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Search className="w-4 h-4" />
                <span>Search live US Stocks (AAPL, TSLA, NVDA)</span>
              </button>
            </div>
          ) : (
            displayContracts.map((asset) => {
              const up = asset.changePct24h >= 0;
              const prefix = asset.currency === 'INR' ? '₹' : '$';
              const displaySym = asset.symbol.endsWith('USDT')
                ? asset.symbol.replace('USDT', 'USD')
                : asset.symbol;
              return (
                <button
                  key={asset.symbol}
                  type="button"
                  onClick={() => onSelectContract(asset.symbol, isOptionsGroup ? 'options' : 'futures')}
                  className="w-full min-h-[68px] px-1 py-3 grid grid-cols-[1.35fr_1fr_90px] items-center gap-2 text-left hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-white tracking-tight truncate">
                      {displaySym}
                    </div>
                    <div className="text-xs text-[#6e7787] truncate mt-0.5">{asset.name}</div>
                  </div>

                  <div className="text-right font-mono tabular-nums min-w-0">
                    <div className="text-[14px] font-semibold text-white truncate">
                      {prefix}
                      {formatPrice(asset.price, asset.decimals)}
                    </div>
                    <div className="text-xs text-[#6e7787] mt-0.5 truncate">
                      ${asset.volumeLabel}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <span
                      className={`min-w-[74px] py-2 px-2.5 rounded-lg font-mono text-xs font-bold tabular-nums text-center text-white ${
                        up ? 'bg-[#00c076]' : 'bg-[#e5484d]'
                      }`}
                    >
                      {up ? '' : '-'}
                      {Math.abs(asset.changePct24h).toFixed(2)}%
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Offers / Chat / More Bottom Sheets */}
      {sheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setSheet(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#181b21] border-t sm:border border-white/[0.1] rounded-t-3xl sm:rounded-2xl p-6 pb-8 sm:pb-6 space-y-4 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-white/20 rounded-full mx-auto -mt-2 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">
                {sheet === 'offers' ? 'Active Offers' : sheet === 'chat' ? 'Live Support Desk' : 'More Actions'}
              </h3>
              <button
                type="button"
                onClick={() => setSheet(null)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/[0.06] text-[#9aa4b2] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sheet === 'offers' && (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[#fdf8ec] text-[#111827] p-4 space-y-1">
                  <p className="font-bold text-sm">Zero Closing Fees</p>
                  <p className="text-[#374151]">
                    Close BTCUSD &amp; ETHUSD trades within 30 minutes (15 minutes for other futures) with zero closing fees.
                  </p>
                </div>
                <div className="rounded-xl bg-[#101216] border border-white/[0.08] p-4 space-y-1">
                  <p className="font-semibold text-white text-sm">Instant UPI &amp; QR Deposit</p>
                  <p className="text-[#9aa4b2]">
                    Zero deposit charge. Submit your UTR reference code for rapid balance credit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSheet(null);
                    if (profile) onNavigate('wallet');
                    else onOpenLogin();
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-[#ff6600] text-white font-semibold"
                >
                  {profile ? 'Go to Wallet' : 'Login to Claim Offers'}
                </button>
              </div>
            )}

            {sheet === 'chat' && (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[#101216] border border-white/[0.08] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-white font-semibold text-sm">
                    <MessageCircle className="w-4 h-4 text-[#00c076]" />
                    <span>24×7 Client Desk</span>
                  </div>
                  <p className="text-[#9aa4b2] leading-relaxed">
                    Need help with UPI deposits, payout timing (processed within 24 hours), or KYC verification? Update your Mobile &amp; Mail ID inside Profile so our desk can reach you.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSheet(null);
                    if (profile) onNavigate('profile');
                    else onOpenLogin();
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-[#ff6600] text-white font-semibold"
                >
                  {profile ? 'Open Profile & KYC' : 'Login with Mobile & Mail'}
                </button>
              </div>
            )}

            {sheet === 'more' && (
              <div className="space-y-2.5">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#101216] border border-white/[0.08] text-sm text-white font-medium flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2.5">
                        <Share2 className="w-4 h-4 text-[#ff7a1f]" />
                        Copy Client Share Link
                      </span>
                      {copiedLink ? <Check className="w-4 h-4 text-[#00c076]" /> : <Copy className="w-4 h-4 text-[#8b95a5]" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSheet(null);
                        onNavigate('admin');
                      }}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#00c076]/15 border border-[#00c076]/40 text-sm text-[#00c076] font-semibold flex items-center gap-2.5"
                    >
                      <Shield className="w-4 h-4" />
                      Open Admin Control Panel
                    </button>
                  </>
                )}

                <PWAInstallButton />

                {profile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSheet(null);
                      onSignOut();
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#e5484d]/10 border border-[#e5484d]/30 text-sm text-[#fca5a5] font-medium flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSheet(null);
                      onOpenLogin();
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#ff6600] text-sm text-white font-semibold"
                  >
                    Login with Mobile &amp; Mail
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
