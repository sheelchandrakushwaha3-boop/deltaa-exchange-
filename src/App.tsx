import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeftRight,
  BarChart2,
  BarChart3,
  CheckCircle2,
  Clock,
  Home,
  Layers,
  LogIn,
  LogOut,
  Search,
  Shield,
  TrendingUp,
  UserCircle2,
  Wallet,
  X,
} from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { ChartsView } from './components/ChartsView';
import { DeltaLogo } from './components/DeltaLogo';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { HomeView } from './components/HomeView';
import { LoginModal, PENDING_CONTACT_KEY } from './components/LoginModal';
import { MarketsView } from './components/MarketsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PortfolioView } from './components/PortfolioView';
import { PositionsHistoryView } from './components/PositionsHistoryView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TradeView } from './components/TradeView';
import { WalletView } from './components/WalletView';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { ensureUserProfile, tryAutoVerifyKyc, type ClientContactPrefill } from './lib/firestoreService';
import { refreshYahooQuotes } from './lib/globalSearch';
import {
  CRYPTO_LIVE_SYMBOLS,
  formatINR,
  formatVolumeCompact,
  INITIAL_MARKETS,
  tickMarkets,
} from './lib/markets';
import {
  ADMIN_EMAIL,
  KYC_AUTO_VERIFY_MS,
  type DepositRequest,
  type KycDocs,
  type MarketAsset,
  type NavTab,
  type Order,
  type PaymentConfig,
  type Position,
  type TradeHistory,
  type UserProfile,
  type WalletTransaction,
  type WithdrawalRequest,
} from './types';

function consumePendingContact(): ClientContactPrefill | undefined {
  try {
    const raw = sessionStorage.getItem(PENDING_CONTACT_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_CONTACT_KEY);
    const parsed = JSON.parse(raw) as ClientContactPrefill;
    if (parsed && (typeof parsed.mobile === 'string' || typeof parsed.contactEmail === 'string')) {
      return parsed;
    }
  } catch {
    // ignore malformed draft
  }
  return undefined;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [portfolioSubTab, setPortfolioSubTab] = useState<'positions' | 'wallet'>('positions');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [tradeMode, setTradeMode] = useState<'futures' | 'options'>('futures');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [markets, setMarkets] = useState<MarketAsset[]>(INITIAL_MARKETS);
  const marketsRef = React.useRef<MarketAsset[]>(markets);
  useEffect(() => {
    marketsRef.current = markets;
  }, [markets]);

  // Client live Firestore state
  const [globalPayment, setGlobalPayment] = useState<PaymentConfig | null>(null);
  const [clientPayment, setClientPayment] = useState<PaymentConfig | null>(null);
  const [kycDocs, setKycDocs] = useState<KycDocs | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [trades, setTrades] = useState<TradeHistory[]>([]);
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [kycBannerLeft, setKycBannerLeft] = useState<string>('');
  const [showKycApprovedBanner, setShowKycApprovedBanner] = useState(false);

  // Strict admin check: only verified indrashtraa@gmail.com
  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // Live server-proxied crypto quotes (works even when binance.com is blocked in India)
  // + direct Binance Vision WebSocket enhancer for instant tick updates
  useEffect(() => {
    let liveActive = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const loadCryptoFromProxy = async () => {
      try {
        const res = await fetch(
          `/api/market/crypto?symbols=${encodeURIComponent(CRYPTO_LIVE_SYMBOLS.join(','))}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          tickers?: Record<
            string,
            {
              symbol: string;
              price: number;
              open24h: number;
              high24h: number;
              low24h: number;
              changePct24h: number;
              quoteVolume: number;
            }
          >;
        };
        const tickers = json.tickers;
        if (!tickers || Object.keys(tickers).length === 0 || disposed) return;
        liveActive = true;
        setMarkets((prev) =>
          prev.map((m) => {
            const t = tickers[m.symbol];
            if (!t || !Number.isFinite(t.price) || t.price <= 0) return m;
            return {
              ...m,
              price: t.price,
              open24h: t.open24h > 0 ? t.open24h : m.open24h,
              high24h: t.high24h > 0 ? Math.max(t.high24h, t.price) : m.high24h,
              low24h: t.low24h > 0 ? Math.min(t.low24h, t.price) : m.low24h,
              changePct24h: Number.isFinite(t.changePct24h) ? t.changePct24h : m.changePct24h,
              volumeLabel: t.quoteVolume > 0 ? formatVolumeCompact(t.quoteVolume) : m.volumeLabel,
              sparkline: [...m.sparkline.slice(1), t.price],
            };
          })
        );
      } catch {
        // fallback WS / tick takes over cleanly
      }
    };

    const connectWs = () => {
      if (disposed) return;
      try {
        const streams = CRYPTO_LIVE_SYMBOLS.map((s) => `${s.toLowerCase()}@miniTicker`).join('/');
        ws = new WebSocket(`wss://data-stream.binance.vision:9443/stream?streams=${streams}`);
        ws.onopen = () => {
          liveActive = true;
        };
        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(String(evt.data)) as {
              data?: { s: string; c: string; o: string; h: string; l: string; q: string };
            };
            const d = msg.data;
            if (!d || !d.s) return;
            const price = Number(d.c);
            const open = Number(d.o);
            if (!Number.isFinite(price) || price <= 0) return;
            const changePct = open > 0 ? Number((((price - open) / open) * 100).toFixed(2)) : 0;
            setMarkets((prev) =>
              prev.map((m) =>
                m.symbol === d.s
                  ? {
                      ...m,
                      price,
                      open24h: open || m.open24h,
                      high24h: Math.max(Number(d.h) || 0, price),
                      low24h: Number(d.l) > 0 ? Math.min(Number(d.l), price) : m.low24h,
                      changePct24h: changePct,
                      volumeLabel: formatVolumeCompact(Number(d.q)),
                      sparkline: [...m.sparkline.slice(1), price],
                    }
                  : m
              )
            );
          } catch {
            // ignore malformed frame
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onclose = () => {
          if (!disposed) {
            reconnectTimer = window.setTimeout(connectWs, 6000);
          }
        };
      } catch {
        // proxy polling continues seamlessly
      }
    };

    const refreshStocks = async () => {
      const updates = await refreshYahooQuotes(marketsRef.current);
      const keys = Object.keys(updates);
      if (keys.length === 0 || disposed) return;
      setMarkets((prev) =>
        prev.map((m) => {
          if (!m.yahooSymbol || !updates[m.yahooSymbol]) return m;
          const q = updates[m.yahooSymbol];
          if (!q.price || q.price <= 0) return m;
          return {
            ...m,
            price: q.price,
            open24h: q.open24h ?? m.open24h,
            high24h: q.high24h ?? m.high24h,
            low24h: q.low24h ?? m.low24h,
            changePct24h: q.changePct24h ?? m.changePct24h,
            volumeLabel: q.volumeLabel ?? m.volumeLabel,
            sparkline: q.sparkline && q.sparkline.length >= 2 ? q.sparkline : m.sparkline,
          };
        })
      );
    };

    void loadCryptoFromProxy();
    void refreshStocks();
    connectWs();

    const cryptoPollId = window.setInterval(() => {
      void loadCryptoFromProxy();
    }, 3000);

    const stockInterval = window.setInterval(() => {
      void refreshStocks();
    }, 10000);

    const fallbackId = window.setInterval(() => {
      if (!liveActive) {
        setMarkets((prev) => tickMarkets(prev, false));
      }
    }, 3000);

    return () => {
      disposed = true;
      window.clearInterval(cryptoPollId);
      window.clearInterval(stockInterval);
      window.clearInterval(fallbackId);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser) {
        const prefill = consumePendingContact();
        await ensureUserProfile(nextUser, prefill);
      }
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Live Firestore subscriptions gated strictly on authReady + uid
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setProfile(null);
      setGlobalPayment(null);
      setClientPayment(null);
      setKycDocs(null);
      setPositions([]);
      setOrders([]);
      setTrades([]);
      setDeposits([]);
      setWithdrawals([]);
      setTransactions([]);
      return;
    }

    const uProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const uGlobalPay = onSnapshot(
      doc(db, 'payment_config', 'global'),
      (snap) => setGlobalPayment(snap.exists() ? (snap.data() as PaymentConfig) : null),
      (err) => handleFirestoreError(err, OperationType.GET, 'payment_config/global')
    );

    const uClientPay = onSnapshot(
      doc(db, 'users', uid, 'payment', 'override'),
      (snap) => setClientPayment(snap.exists() ? (snap.data() as PaymentConfig) : null),
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/payment/override`)
    );

    const uKyc = onSnapshot(
      doc(db, 'users', uid, 'kyc', 'docs'),
      (snap) => setKycDocs(snap.exists() ? (snap.data() as KycDocs) : null),
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/kyc/docs`)
    );

    const uPos = onSnapshot(
      query(collection(db, 'positions'), where('uid', '==', uid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Position);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setPositions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'positions')
    );

    const uOrd = onSnapshot(
      query(collection(db, 'orders'), where('uid', '==', uid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const uTrades = onSnapshot(
      query(collection(db, 'trades'), where('uid', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TradeHistory);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades')
    );

    const uDeps = onSnapshot(
      query(collection(db, 'deposit_requests'), where('uid', '==', uid), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DepositRequest);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setDeposits(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deposit_requests')
    );

    const uWds = onSnapshot(
      query(collection(db, 'withdrawal_requests'), where('uid', '==', uid), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WithdrawalRequest);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setWithdrawals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawal_requests')
    );

    const uTx = onSnapshot(
      query(collection(db, 'wallet_transactions'), where('uid', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WalletTransaction);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wallet_transactions')
    );

    return () => {
      uProfile();
      uGlobalPay();
      uClientPay();
      uKyc();
      uPos();
      uOrd();
      uTrades();
      uDeps();
      uWds();
      uTx();
    };
  }, [authReady, uid]);

  // Global KYC Pending countdown + auto-verify trigger + real-time KYC Approved banner
  const prevKycStatusRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!profile) {
      prevKycStatusRef.current = null;
      setShowKycApprovedBanner(false);
      setKycBannerLeft('');
      return;
    }

    const ackKey = `delta_kyc_approved_ack_${profile.uid}`;
    if (profile.kycStatus === 'VERIFIED') {
      const transitioned =
        prevKycStatusRef.current !== null && prevKycStatusRef.current !== 'VERIFIED';
      let alreadyAcked = false;
      try {
        alreadyAcked = localStorage.getItem(ackKey) === '1';
      } catch {
        alreadyAcked = false;
      }
      if (transitioned || !alreadyAcked) {
        setShowKycApprovedBanner(true);
      }
      setKycBannerLeft('');
    } else {
      setShowKycApprovedBanner(false);
      try {
        localStorage.removeItem(ackKey);
      } catch {
        // ignore storage restrictions
      }
    }

    prevKycStatusRef.current = profile.kycStatus;

    if (profile.kycStatus !== 'PENDING' || !profile.kycSubmittedAt) {
      setKycBannerLeft('');
      return;
    }

    const submittedMs = profile.kycSubmittedAt.toMillis();
    let autoTriggered = false;
    const tick = () => {
      const left = Math.max(0, submittedMs + KYC_AUTO_VERIFY_MS - Date.now());
      const mins = Math.floor(left / 60000);
      const secs = Math.floor((left % 60000) / 1000);
      setKycBannerLeft(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      if (left === 0 && !autoTriggered) {
        autoTriggered = true;
        void tryAutoVerifyKyc(profile.uid);
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [profile]);

  const dismissKycApprovedBanner = () => {
    setShowKycApprovedBanner(false);
    if (profile) {
      try {
        localStorage.setItem(`delta_kyc_approved_ack_${profile.uid}`, '1');
      } catch {
        // ignore storage restrictions
      }
    }
  };

  const handleNavigate = (tab: NavTab) => {
    const protectedTabs: NavTab[] = ['portfolio', 'positions', 'wallet', 'profile', 'admin'];
    if (!user && protectedTabs.includes(tab)) {
      setLoginOpen(true);
      return;
    }
    if (tab === 'wallet') {
      setPortfolioSubTab('wallet');
      setActiveTab('wallet');
      return;
    }
    if (tab === 'positions') {
      setPortfolioSubTab('positions');
      setActiveTab('positions');
      return;
    }
    setActiveTab(tab);
  };

  const handleSelectContract = (symbol: string, mode: 'futures' | 'options' = 'futures') => {
    setSelectedSymbol(symbol);
    setTradeMode(mode);
    setActiveTab('trade');
  };

  const handlePickSearchedAsset = (asset: MarketAsset, openMode: 'futures' | 'options' = 'futures') => {
    setMarkets((prev) => {
      const idx = prev.findIndex((m) => m.symbol.toUpperCase() === asset.symbol.toUpperCase());
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], ...asset };
        return copy;
      }
      return [asset, ...prev];
    });
    setSelectedSymbol(asset.symbol);
    setTradeMode(openMode);
    setActiveTab('trade');
  };

  // Bottom navigation bar matching the attached screenshot exactly
  const mobileNavItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'markets', label: 'Markets', icon: TrendingUp },
    { id: 'trade', label: 'Trade', icon: ArrowLeftRight },
    { id: 'charts', label: 'Charts', icon: BarChart2 },
    { id: 'portfolio', label: 'Portfolio', icon: Wallet },
  ];

  // Desktop sidebar navigation
  const desktopNavItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'markets', label: 'Markets', icon: BarChart3 },
    { id: 'trade', label: 'Trade', icon: ArrowLeftRight },
    { id: 'charts', label: 'Charts', icon: BarChart2 },
    { id: 'positions', label: 'Positions', icon: Layers },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'profile', label: 'Profile', icon: UserCircle2 },
  ];

  return (
    <div className="min-h-screen bg-[#101216] text-[#e5e9f0] flex flex-col lg:flex-row">
      <OfflineIndicator />
      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        markets={markets}
        onPickAsset={handlePickSearchedAsset}
      />
      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
      />

      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[236px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#0c0e12] border-r border-white/[0.07] p-4 justify-between">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="px-1.5 pt-1 block text-left"
          >
            <DeltaLogo compact />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-[#181b21] border border-white/[0.08] hover:border-[#ff6600]/60 text-xs text-[#9aa4b2] hover:text-white flex items-center gap-2.5 transition-colors"
          >
            <Search className="w-4 h-4 text-[#ff7a1f] shrink-0" />
            <span className="truncate">Search BTC, AAPL, NIFTY…</span>
          </button>

          <nav className="space-y-1">
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              const active =
                activeTab === item.id ||
                (item.id === 'positions' && activeTab === 'portfolio' && portfolioSubTab === 'positions') ||
                (item.id === 'wallet' && activeTab === 'portfolio' && portfolioSubTab === 'wallet');
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#ff6600]/15 text-[#ff7a1f]'
                      : 'text-[#9aa4b2] hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {isAdmin && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap mt-3 border ${
                  activeTab === 'admin'
                    ? 'bg-[#00c076] text-[#052e16] border-[#00c076]'
                    : 'bg-[#181b21] text-[#00c076] border-[#00c076]/30 hover:bg-[#00c076]/10'
                }`}
              >
                <Shield className="w-5 h-5 shrink-0" />
                <span>Admin Panel</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-white/[0.06]">
          {profile ? (
            <>
              <div className="px-2 space-y-0.5">
                <p className="text-[11px] text-[#6e7787]">Available Balance</p>
                <p className="font-mono text-sm font-semibold text-white tabular-nums">
                  {formatINR(profile.balance)}
                </p>
                <p className="font-mono text-[11px] text-[#8b95a5]">{profile.clientId}</p>
              </div>
              <PWAInstallButton />
              <button
                onClick={() => void signOut(auth)}
                className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl text-xs font-medium text-[#9aa4b2] hover:text-white hover:bg-white/[0.05] transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="w-full min-h-[46px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Client Login</span>
              </button>
              <PWAInstallButton />
            </>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Compact Top Header (shown on secondary tabs; Home has its own screenshot-exact top bar) */}
        {activeTab !== 'home' && (
          <header className="lg:hidden sticky top-0 z-30 bg-[#101216]/95 backdrop-blur-md border-b border-white/[0.07] pt-safe">
            <div className="h-[52px] px-4 flex items-center justify-between gap-3">
              <button
                onClick={() => setActiveTab('home')}
                className="flex items-center min-w-0"
              >
                <DeltaLogo compact />
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search markets"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#181b21] border border-white/[0.08] text-[#ff7a1f]"
                >
                  <Search className="w-4 h-4" />
                </button>
                {isAdmin ? (
                  <button
                    onClick={() => setActiveTab(activeTab === 'admin' ? 'home' : 'admin')}
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                      activeTab === 'admin'
                        ? 'bg-[#00c076] text-[#052e16]'
                        : 'bg-[#00c076]/15 text-[#00c076] border border-[#00c076]/30'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Admin</span>
                  </button>
                ) : !profile ? (
                  <button
                    type="button"
                    onClick={() => setLoginOpen(true)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#ff6600] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Login
                  </button>
                ) : (
                  <button
                    onClick={() => handleNavigate('wallet')}
                    className="font-mono text-xs font-semibold text-white tabular-nums px-2.5 min-h-[38px] rounded-lg bg-[#181b21] border border-white/[0.08] whitespace-nowrap"
                  >
                    {formatINR(profile.balance, 0)}
                  </button>
                )}
              </div>
            </div>
          </header>
        )}

        {/* Scrollable View Workspace */}
        <main className={`flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pb-[86px] lg:pb-10 ${activeTab === 'home' ? 'pt-3 lg:py-7 pt-safe' : 'py-5 lg:py-8'}`}>
          {profile?.accountStatus === 'SUSPENDED' && (
            <div className="mb-5 rounded-xl bg-[#e5484d]/10 border border-[#e5484d]/30 px-4 py-3 text-xs text-[#fca5a5]">
              Your account is currently suspended. New trades and withdrawals are paused.
            </div>
          )}

          {profile && !isAdmin && profile.kycStatus === 'PENDING' && activeTab !== 'profile' && (
            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className="mb-4 w-full text-left rounded-xl bg-[#f59e0b]/12 border border-[#f59e0b]/35 px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f59e0b]/18 transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Clock className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white">KYC Pending</p>
                  <p className="text-[11px] sm:text-xs text-[#fde68a] leading-snug">
                    Your KYC is under review. Auto-approval in{' '}
                    <span className="font-mono font-semibold tabular-nums">{kycBannerLeft || '10:00'}</span> or sooner once reviewed.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#f59e0b] shrink-0 whitespace-nowrap">
                View →
              </span>
            </button>
          )}

          {profile && !isAdmin && showKycApprovedBanner && profile.kycStatus === 'VERIFIED' && (
            <div className="mb-4 rounded-xl bg-[#00c076]/15 border border-[#00c076]/45 px-4 py-3.5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-[#00c076] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">KYC Approved!</p>
                  <p className="text-xs text-[#a7f3d0] mt-0.5 leading-relaxed">
                    Your KYC has been approved and your account is verified. You can now deposit, trade live, and request payouts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissKycApprovedBanner}
                aria-label="Dismiss KYC Approved message"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-white/[0.06] text-[#cbd5e1] hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'home' && (
            <HomeView
              markets={markets}
              profile={profile}
              isAdmin={isAdmin}
              onOpenSearch={() => setSearchOpen(true)}
              onOpenLogin={() => setLoginOpen(true)}
              onSelectContract={handleSelectContract}
              onNavigate={handleNavigate}
              onSignOut={() => void signOut(auth)}
            />
          )}

          {activeTab === 'markets' && (
            <MarketsView
              markets={markets}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={(sym) => handleSelectContract(sym, 'futures')}
              onOpenSearch={() => setSearchOpen(true)}
            />
          )}

          {activeTab === 'trade' && (
            <TradeView
              markets={markets}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              profile={profile}
              positions={positions}
              orders={orders}
              trades={trades}
              tradeMode={tradeMode}
              onTradeModeChange={setTradeMode}
              onOpenSearch={() => setSearchOpen(true)}
              onRequireLogin={() => setLoginOpen(true)}
            />
          )}

          {activeTab === 'charts' && (
            <ChartsView
              markets={markets}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              onOpenSearch={() => setSearchOpen(true)}
              onTrade={handleSelectContract}
            />
          )}

          {activeTab === 'portfolio' && profile && (
            <PortfolioView
              profile={profile}
              markets={markets}
              positions={positions}
              orders={orders}
              trades={trades}
              globalPayment={globalPayment}
              clientPayment={clientPayment}
              deposits={deposits}
              withdrawals={withdrawals}
              transactions={transactions}
              initialSubTab={portfolioSubTab}
            />
          )}

          {activeTab === 'positions' && profile && (
            <PositionsHistoryView
              markets={markets}
              positions={positions}
              orders={orders}
              trades={trades}
              actorUid={profile.uid}
            />
          )}

          {activeTab === 'wallet' && profile && (
            <WalletView
              profile={profile}
              markets={markets}
              positions={positions}
              globalPayment={globalPayment}
              clientPayment={clientPayment}
              deposits={deposits}
              withdrawals={withdrawals}
              transactions={transactions}
            />
          )}

          {activeTab === 'profile' && profile && (
            <ProfileView
              profile={profile}
              kycDocs={kycDocs}
              isAdmin={isAdmin}
              onOpenAdmin={() => setActiveTab('admin')}
            />
          )}

          {activeTab === 'admin' && isAdmin && profile && (
            <AdminPanelView
              adminUid={profile.uid}
              markets={markets}
              globalPayment={globalPayment}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (exact match to screenshot: Home / Markets / Trade / Charts / Portfolio) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#14171d]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe">
          <div className="grid grid-cols-5 h-[62px] items-center">
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              const active =
                activeTab === item.id ||
                (item.id === 'portfolio' && (activeTab === 'positions' || activeTab === 'wallet'));
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                    active ? 'text-[#ff7a1f]' : 'text-[#8b95a5]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-medium tracking-tight leading-none">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
