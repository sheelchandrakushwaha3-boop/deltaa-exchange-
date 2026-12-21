import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Clock,
  QrCode,
  Search,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  adminAdjustBalance,
  adminSetClientKycStatus,
  adminUpdateClientProfile,
  approveDepositRequest,
  deleteClientPaymentOverride,
  deleteGlobalPaymentConfig,
  placeTradeOrder,
  processWithdrawalRequest,
  rejectDepositRequest,
  saveClientPaymentOverride,
  saveGlobalPaymentConfig,
} from '../lib/firestoreService';
import { compressImageToDataUrl, isSafeImageSrc } from '../lib/imageUtils';
import { formatINR, formatPrice } from '../lib/markets';
import { PositionsHistoryView } from './PositionsHistoryView';
import { PWAInstallButton } from './PWAInstallButton';
import {
  KYC_AUTO_VERIFY_MS,
  type AccountStatus,
  type DepositRequest,
  type KycDocs,
  type KycStatus,
  type MarketAsset,
  type Order,
  type OrderSide,
  type OrderType,
  type PaymentConfig,
  type Position,
  type TradeHistory,
  type UserProfile,
  type WithdrawalRequest,
} from '../types';

interface Props {
  adminUid: string;
  markets: MarketAsset[];
  globalPayment: PaymentConfig | null;
}

export const AdminPanelView: React.FC<Props> = ({ adminUid, markets, globalPayment }) => {
  const [section, setSection] = useState<'payments' | 'kyc' | 'requests' | 'clients'>(
    !globalPayment?.upiId && !globalPayment?.qrDataUrl ? 'payments' : 'kyc'
  );
  const [kycDocsMap, setKycDocsMap] = useState<Record<string, KycDocs | null>>({});
  const [kycBusyUid, setKycBusyUid] = useState<string | null>(null);
  const [kycQueueMsg, setKycQueueMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);
  const [kycPreviewImg, setKycPreviewImg] = useState<{ src: string; title: string } | null>(null);
  const [kycNowMs, setKycNowMs] = useState(() => Date.now());

  // Global Payment state
  const [gUpi, setGUpi] = useState(globalPayment?.upiId || '');
  const [gPayee, setGPayee] = useState(globalPayment?.payeeName || 'Deltaa Exchange');
  const [gQr, setGQr] = useState(globalPayment?.qrDataUrl || '');
  const [gBusy, setGBusy] = useState(false);
  const [gMsg, setGMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Requests state
  const [deposits, setDeposits] = useState<DepositRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [reqNoteMap, setReqNoteMap] = useState<Record<string, string>>({});
  const [reqBusyId, setReqBusyId] = useState<string | null>(null);
  const [reqMsg, setReqMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Clients list & selection
  const [clients, setClients] = useState<UserProfile[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientUid, setSelectedClientUid] = useState<string | null>(null);
  const [clientTab, setClientTab] = useState<'funds' | 'trade' | 'profile'>('funds');

  // Selected client live sub-records
  const [cPositions, setCPositions] = useState<Position[]>([]);
  const [cOrders, setCOrders] = useState<Order[]>([]);
  const [cTrades, setCTrades] = useState<TradeHistory[]>([]);
  const [cOverride, setCOverride] = useState<PaymentConfig | null>(null);
  const [cKycDocs, setCKycDocs] = useState<KycDocs | null>(null);

  // Client Funds form
  const [fundDir, setFundDir] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [fundAmt, setFundAmt] = useState('');
  const [fundNote, setFundNote] = useState('');
  const [fundBusy, setFundBusy] = useState(false);
  const [fundMsg, setFundMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Client Trade-on-behalf form
  const [tSymbol, setTSymbol] = useState(markets[0]?.symbol || 'BTCUSDT');
  const [tSide, setTSide] = useState<OrderSide>('BUY');
  const [tType, setTType] = useState<OrderType>('MARKET');
  const [tMargin, setTMargin] = useState('1000');
  const [tLeverage, setTLeverage] = useState('10');
  const [tPrice, setTPrice] = useState('');
  const [tBusy, setTBusy] = useState(false);
  const [tMsg, setTMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Client Profile & UPI override form
  const [cpName, setCpName] = useState('');
  const [cpMobile, setCpMobile] = useState('');
  const [cpEmail, setCpEmail] = useState('');
  const [cpKyc, setCpKyc] = useState<KycStatus>('NOT_SUBMITTED');
  const [cpStatus, setCpStatus] = useState<AccountStatus>('ACTIVE');
  const [cpBusy, setCpBusy] = useState(false);
  const [cpMsg, setCpMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const [cuUpi, setCuUpi] = useState('');
  const [cuPayee, setCuPayee] = useState('');
  const [cuQr, setCuQr] = useState('');
  const [cuBusy, setCuBusy] = useState(false);
  const [cuMsg, setCuMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Sync global payment form when snapshot changes
  useEffect(() => {
    setGUpi(globalPayment?.upiId || '');
    setGPayee(globalPayment?.payeeName || 'Deltaa Exchange');
    setGQr(globalPayment?.qrDataUrl || '');
  }, [globalPayment]);

  // Admin live listeners
  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setClients(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubDeps = onSnapshot(
      query(collection(db, 'deposit_requests'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DepositRequest);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setDeposits(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deposit_requests')
    );

    const unsubWds = onSnapshot(
      query(collection(db, 'withdrawal_requests'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WithdrawalRequest);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setWithdrawals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawal_requests')
    );

    return () => {
      unsubUsers();
      unsubDeps();
      unsubWds();
    };
  }, []);

  const selectedClient = useMemo(
    () => clients.find((c) => c.uid === selectedClientUid) ?? null,
    [clients, selectedClientUid]
  );

  // Selected client detail listeners
  useEffect(() => {
    if (!selectedClientUid) {
      setCPositions([]);
      setCOrders([]);
      setCTrades([]);
      setCOverride(null);
      setCKycDocs(null);
      return;
    }

    const u1 = onSnapshot(
      query(collection(db, 'positions'), where('uid', '==', selectedClientUid), limit(80)),
      (s) => {
        const list = s.docs.map((d) => d.data() as Position);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setCPositions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'positions')
    );

    const u2 = onSnapshot(
      query(collection(db, 'orders'), where('uid', '==', selectedClientUid), limit(80)),
      (s) => {
        const list = s.docs.map((d) => d.data() as Order);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setCOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const u3 = onSnapshot(
      query(collection(db, 'trades'), where('uid', '==', selectedClientUid), limit(100)),
      (s) => {
        const list = s.docs.map((d) => d.data() as TradeHistory);
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setCTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trades')
    );

    const u4 = onSnapshot(
      doc(db, 'users', selectedClientUid, 'payment', 'override'),
      (s) => setCOverride(s.exists() ? (s.data() as PaymentConfig) : null),
      (err) => handleFirestoreError(err, OperationType.GET, `users/${selectedClientUid}/payment/override`)
    );

    const u5 = onSnapshot(
      doc(db, 'users', selectedClientUid, 'kyc', 'docs'),
      (s) => setCKycDocs(s.exists() ? (s.data() as KycDocs) : null),
      (err) => handleFirestoreError(err, OperationType.GET, `users/${selectedClientUid}/kyc/docs`)
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [selectedClientUid]);

  // Populate selected client form fields
  useEffect(() => {
    if (!selectedClient) return;
    setCpName(selectedClient.displayName);
    setCpMobile(selectedClient.mobile);
    setCpEmail(selectedClient.contactEmail || selectedClient.email);
    setCpKyc(selectedClient.kycStatus);
    setCpStatus(selectedClient.accountStatus);
  }, [selectedClient]);

  useEffect(() => {
    setCuUpi(cOverride?.upiId || '');
    setCuPayee(cOverride?.payeeName || '');
    setCuQr(cOverride?.qrDataUrl || '');
  }, [cOverride, selectedClientUid]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.clientId.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const pendingDeposits = deposits.filter((d) => d.status === 'PENDING');
  const pendingWithdrawals = withdrawals.filter((w) => w.status === 'PENDING');
  const pendingKycClients = useMemo(
    () => clients.filter((c) => c.kycStatus === 'PENDING'),
    [clients]
  );
  const reviewedKycClients = useMemo(
    () => clients.filter((c) => c.kycStatus === 'VERIFIED' || c.kycStatus === 'REJECTED'),
    [clients]
  );

  // Live clock for pending KYC 10-min countdown inside Admin queue
  useEffect(() => {
    if (section !== 'kyc' || pendingKycClients.length === 0) return;
    const t = window.setInterval(() => setKycNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [section, pendingKycClients.length]);

  // Fetch uploaded KYC docs for pending clients when viewing KYC tab
  useEffect(() => {
    if (section !== 'kyc') return;
    const missing = pendingKycClients.filter((c) => !(c.uid in kycDocsMap));
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(
      missing.map(async (c) => {
        try {
          const snap = await getDoc(doc(db, 'users', c.uid, 'kyc', 'docs'));
          return [c.uid, snap.exists() ? (snap.data() as KycDocs) : null] as const;
        } catch {
          return [c.uid, null] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      setKycDocsMap((prev) => {
        const next = { ...prev };
        for (const [id, data] of entries) {
          next[id] = data;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [section, pendingKycClients, kycDocsMap]);

  const handleQuickKycDecision = async (client: UserProfile, status: 'VERIFIED' | 'REJECTED') => {
    setKycBusyUid(client.uid);
    setKycQueueMsg(null);
    setCpMsg(null);
    try {
      await adminSetClientKycStatus(client.uid, status);
      const msgText =
        status === 'VERIFIED'
          ? `KYC Approved for ${client.displayName} (${client.clientId}). Client now sees KYC Approved message.`
          : `KYC Rejected for ${client.displayName} (${client.clientId}). Client can re-upload documents.`;
      setKycQueueMsg({ text: msgText, kind: 'success' });
      if (selectedClientUid === client.uid) {
        setCpKyc(status);
        setCpMsg({ text: msgText, kind: 'success' });
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Unable to update KYC status.';
      setKycQueueMsg({ text: errText, kind: 'error' });
      if (selectedClientUid === client.uid) {
        setCpMsg({ text: errText, kind: 'error' });
      }
    } finally {
      setKycBusyUid(null);
    }
  };

  const formatKycRemaining = (client: UserProfile) => {
    if (!client.kycSubmittedAt) return 'Ready to approve';
    const left = Math.max(0, client.kycSubmittedAt.toMillis() + KYC_AUTO_VERIFY_MS - kycNowMs);
    if (left === 0) return '10m elapsed — ready';
    const mins = Math.floor(left / 60000);
    const secs = Math.floor((left % 60000) / 1000);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
  };

  // ---------------------------------------------------------------------------
  // Global Payment Handlers
  // ---------------------------------------------------------------------------
  const handleGlobalQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGMsg(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 520, 0.8);
      setGQr(dataUrl);
      setGMsg({ text: 'QR image loaded. Click Save Global Payment to publish.', kind: 'success' });
    } catch (err) {
      setGMsg({ text: err instanceof Error ? err.message : 'Invalid QR image.', kind: 'error' });
    }
  };

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setGBusy(true);
    setGMsg(null);
    try {
      await saveGlobalPaymentConfig(adminUid, {
        upiId: gUpi,
        payeeName: gPayee || 'Deltaa Exchange',
        qrDataUrl: gQr,
      });
      setGMsg({ text: 'Global payment configuration saved.', kind: 'success' });
    } catch (err) {
      setGMsg({ text: err instanceof Error ? err.message : 'Save failed.', kind: 'error' });
    } finally {
      setGBusy(false);
    }
  };

  const handleDeleteGlobalUpiOnly = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      await saveGlobalPaymentConfig(adminUid, {
        upiId: '',
        payeeName: gPayee || 'Deltaa Exchange',
        qrDataUrl: gQr,
      });
      setGUpi('');
      setGMsg({ text: 'Global UPI ID deleted. Custom QR photo kept intact.', kind: 'success' });
    } catch (err) {
      setGMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setGBusy(false);
    }
  };

  const handleDeleteGlobalQrOnly = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      await saveGlobalPaymentConfig(adminUid, {
        upiId: gUpi,
        payeeName: gPayee || 'Deltaa Exchange',
        qrDataUrl: '',
      });
      setGQr('');
      setGMsg({ text: 'Global QR image deleted. UPI ID kept intact.', kind: 'success' });
    } catch (err) {
      setGMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setGBusy(false);
    }
  };

  const handleDeleteGlobalBoth = async () => {
    setGBusy(true);
    setGMsg(null);
    try {
      await deleteGlobalPaymentConfig();
      setGUpi('');
      setGQr('');
      setGMsg({ text: 'Both Global UPI ID and QR image deleted.', kind: 'success' });
    } catch (err) {
      setGMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setGBusy(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Request Approval Handlers
  // ---------------------------------------------------------------------------
  const handleDepositDecision = async (dep: DepositRequest, action: 'APPROVE' | 'REJECT') => {
    setReqBusyId(dep.id);
    setReqMsg(null);
    try {
      const note = reqNoteMap[dep.id] || (action === 'APPROVE' ? 'Approved' : 'UTR not matched');
      if (action === 'APPROVE') {
        await approveDepositRequest(adminUid, dep.id, note);
        setReqMsg({ text: `Approved ${formatINR(dep.amount)} for ${dep.clientId}.`, kind: 'success' });
      } else {
        await rejectDepositRequest(dep.id, note);
        setReqMsg({ text: `Rejected deposit ${dep.utr}.`, kind: 'success' });
      }
    } catch (err) {
      setReqMsg({ text: err instanceof Error ? err.message : 'Action failed.', kind: 'error' });
    } finally {
      setReqBusyId(null);
    }
  };

  const handleWithdrawalDecision = async (w: WithdrawalRequest, action: 'APPROVE' | 'REJECT') => {
    setReqBusyId(w.id);
    setReqMsg(null);
    try {
      await processWithdrawalRequest({
        adminUid,
        withdrawalId: w.id,
        action,
        note: reqNoteMap[w.id] || '',
      });
      setReqMsg({
        text:
          action === 'APPROVE'
            ? `Marked payout of ${formatINR(w.amount)} as paid.`
            : `Rejected payout of ${formatINR(w.amount)} and refunded client wallet.`,
        kind: 'success',
      });
    } catch (err) {
      setReqMsg({ text: err instanceof Error ? err.message : 'Action failed.', kind: 'error' });
    } finally {
      setReqBusyId(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Client Management Handlers
  // ---------------------------------------------------------------------------
  const handleFundAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setFundBusy(true);
    setFundMsg(null);
    try {
      await adminAdjustBalance({
        adminUid,
        clientUid: selectedClient.uid,
        direction: fundDir,
        amount: Number(fundAmt),
        note: fundNote,
      });
      setFundMsg({
        text: `${fundDir === 'CREDIT' ? 'Added' : 'Deducted'} ${formatINR(Number(fundAmt))} for ${selectedClient.clientId}.`,
        kind: 'success',
      });
      setFundAmt('');
      setFundNote('');
    } catch (err) {
      setFundMsg({ text: err instanceof Error ? err.message : 'Adjustment failed.', kind: 'error' });
    } finally {
      setFundBusy(false);
    }
  };

  const handleAdminTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    const market = markets.find((m) => m.symbol === tSymbol) ?? markets[0];
    const execPrice = Number(tPrice) > 0 ? Number(tPrice) : market.price;
    setTBusy(true);
    setTMsg(null);
    try {
      const res = await placeTradeOrder({
        targetUid: selectedClient.uid,
        symbol: market.symbol,
        side: tSide,
        orderType: tType,
        margin: Number(tMargin),
        leverage: Number(tLeverage),
        execPrice,
        placedBy: 'ADMIN',
        actorUid: adminUid,
      });
      setTMsg({
        text: `${res.kind === 'POSITION' ? 'Executed' : 'Placed limit'} ${tSide} ${market.symbol} @ ${formatPrice(execPrice, market.decimals)} for ${selectedClient.clientId}.`,
        kind: 'success',
      });
    } catch (err) {
      setTMsg({ text: err instanceof Error ? err.message : 'Trade failed.', kind: 'error' });
    } finally {
      setTBusy(false);
    }
  };

  const handleSaveClientProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setCpBusy(true);
    setCpMsg(null);
    try {
      await adminUpdateClientProfile({
        clientUid: selectedClient.uid,
        displayName: cpName,
        mobile: cpMobile,
        contactEmail: cpEmail,
        kycStatus: cpKyc,
        accountStatus: cpStatus,
      });
      setCpMsg({ text: 'Client profile & status updated.', kind: 'success' });
    } catch (err) {
      setCpMsg({ text: err instanceof Error ? err.message : 'Update failed.', kind: 'error' });
    } finally {
      setCpBusy(false);
    }
  };

  const handleClientQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCuMsg(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 520, 0.8);
      setCuQr(dataUrl);
      setCuMsg({ text: 'Client QR loaded. Click Save Client UPI / QR Override to apply immediately.', kind: 'success' });
    } catch (err) {
      setCuMsg({ text: err instanceof Error ? err.message : 'Invalid QR image.', kind: 'error' });
    }
  };

  const handleSaveClientUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setCuBusy(true);
    setCuMsg(null);
    try {
      await saveClientPaymentOverride(adminUid, selectedClient.uid, {
        upiId: cuUpi,
        payeeName: cuPayee,
        qrDataUrl: cuQr,
      });
      setCuMsg({ text: 'Client UPI & QR override saved. Live immediately on client Add Funds.', kind: 'success' });
    } catch (err) {
      setCuMsg({ text: err instanceof Error ? err.message : 'Save failed.', kind: 'error' });
    } finally {
      setCuBusy(false);
    }
  };

  const handleDeleteClientUpiOnly = async () => {
    if (!selectedClient) return;
    setCuBusy(true);
    setCuMsg(null);
    try {
      await saveClientPaymentOverride(adminUid, selectedClient.uid, {
        upiId: '',
        payeeName: cuPayee,
        qrDataUrl: cuQr,
      });
      setCuUpi('');
      setCuMsg({ text: 'Client UPI ID deleted (falls back to Global UPI). Custom QR kept.', kind: 'success' });
    } catch (err) {
      setCuMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setCuBusy(false);
    }
  };

  const handleDeleteClientQrOnly = async () => {
    if (!selectedClient) return;
    setCuBusy(true);
    setCuMsg(null);
    try {
      await saveClientPaymentOverride(adminUid, selectedClient.uid, {
        upiId: cuUpi,
        payeeName: cuPayee,
        qrDataUrl: '',
      });
      setCuQr('');
      setCuMsg({ text: 'Client QR deleted (falls back to Global QR/UPI). Client UPI ID kept.', kind: 'success' });
    } catch (err) {
      setCuMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setCuBusy(false);
    }
  };

  const handleDeleteClientBoth = async () => {
    if (!selectedClient) return;
    setCuBusy(true);
    setCuMsg(null);
    try {
      await deleteClientPaymentOverride(selectedClient.uid);
      setCuUpi('');
      setCuPayee('');
      setCuQr('');
      setCuMsg({ text: 'Both client UPI ID & QR deleted. Reverted to Global payment setup.', kind: 'success' });
    } catch (err) {
      setCuMsg({ text: err instanceof Error ? err.message : 'Delete failed.', kind: 'error' });
    } finally {
      setCuBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#00c076]" />
            Admin Control Panel
          </h1>
          <p className="text-xs text-[#9aa4b2] mt-1 font-mono">
            Admin: indrashtraa@gmail.com
          </p>
          <p className="text-sm text-[#9aa4b2] mt-0.5">
            {clients.length} clients · {pendingKycClients.length} pending KYC · {pendingDeposits.length} deposits · {pendingWithdrawals.length} payouts
          </p>
        </div>
        <PWAInstallButton compact />
      </div>

      {/* Pending KYC Alert Banner */}
      {pendingKycClients.length > 0 && section !== 'kyc' && (
        <button
          type="button"
          onClick={() => setSection('kyc')}
          className="w-full text-left rounded-2xl bg-[#f59e0b]/15 border border-[#f59e0b]/40 px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#f59e0b]/20 transition-colors"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <UserCheck className="w-5 h-5 text-[#f59e0b] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">
                {pendingKycClients.length} Pending KYC Approval{pendingKycClients.length > 1 ? 's' : ''}
              </p>
              <p className="text-xs text-[#fde68a] mt-0.5">
                Review uploaded Aadhaar/ID &amp; selfie and tap Approve KYC.
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-[#f59e0b] text-[#0b0e11] text-xs font-semibold shrink-0">
            Review →
          </span>
        </button>
      )}

      {/* Setup Reminder Banner when neither Global UPI nor QR is configured */}
      {!globalPayment?.upiId && !globalPayment?.qrDataUrl && section !== 'payments' && (
        <button
          type="button"
          onClick={() => setSection('payments')}
          className="w-full text-left rounded-2xl bg-[#ff6600]/15 border border-[#ff6600]/40 px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#ff6600]/20 transition-colors"
        >
          <div>
            <p className="text-sm font-semibold text-white">Add Deposit UPI ID &amp; QR Code</p>
            <p className="text-xs text-[#fdba74] mt-0.5">
              Clients will see your UPI &amp; QR on the Add Funds screen once added.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-[#ff6600] text-white text-xs font-semibold shrink-0">
            Add Now →
          </span>
        </button>
      )}

      {/* Main Admin Navigation */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#12161c] border border-white/[0.08]">
        <button
          onClick={() => setSection('payments')}
          className={`min-h-[46px] px-1.5 rounded-lg text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            section === 'payments' ? 'bg-[#ff6600] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          UPI &amp; QR
        </button>
        <button
          onClick={() => setSection('kyc')}
          className={`min-h-[46px] px-1.5 rounded-lg text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            section === 'kyc'
              ? 'bg-[#f59e0b] text-[#0b0e11]'
              : pendingKycClients.length > 0
              ? 'text-[#f59e0b] hover:text-white'
              : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          KYC ({pendingKycClients.length})
        </button>
        <button
          onClick={() => setSection('clients')}
          className={`min-h-[46px] px-1.5 rounded-lg text-[11px] sm:text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'clients' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Clients ({clients.length})
        </button>
        <button
          onClick={() => setSection('requests')}
          className={`min-h-[46px] px-1.5 rounded-lg text-[11px] sm:text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'requests' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Req ({pendingDeposits.length + pendingWithdrawals.length})
        </button>
      </div>

      {/* Fullscreen KYC Image Preview Modal */}
      {kycPreviewImg && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setKycPreviewImg(null)}
        >
          <div
            className="max-w-lg w-full bg-[#14171d] border border-white/15 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <p className="text-sm font-semibold text-white">{kycPreviewImg.title}</p>
              <button
                type="button"
                onClick={() => setKycPreviewImg(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black">
              <img
                src={kycPreviewImg.src}
                alt={kycPreviewImg.title}
                className="w-full max-h-[75vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* SECTION: KYC APPROVALS QUEUE */}
      {section === 'kyc' && (
        <div className="space-y-6">
          {kycQueueMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs border ${
                kycQueueMsg.kind === 'success'
                  ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                  : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
              }`}
            >
              {kycQueueMsg.text}
            </div>
          )}

          {/* Pending KYC Requests */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Pending KYC Approvals</h2>
                <p className="text-xs text-[#8b95a5] mt-0.5">
                  Review documents and tap Approve KYC anytime (or auto-verifies after 10 minutes).
                </p>
              </div>
              <span className="font-mono text-xs text-[#f59e0b] font-semibold shrink-0">
                {pendingKycClients.length} pending
              </span>
            </div>

            {pendingKycClients.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8b95a5]">
                No pending KYC requests right now.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {pendingKycClients.map((client) => {
                  const docs = kycDocsMap[client.uid];
                  const loadingDocs = !(client.uid in kycDocsMap);
                  return (
                    <div key={client.uid} className="p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">
                            {client.displayName}{' '}
                            <span className="font-mono text-xs text-[#9aa4b2] font-normal">
                              · {client.clientId}
                            </span>
                          </p>
                          <p className="text-xs text-[#9aa4b2] mt-0.5 truncate">
                            {client.contactEmail || client.email}
                            {client.mobile ? ` · ${client.mobile}` : ''}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f59e0b]/12 border border-[#f59e0b]/30 text-[#f59e0b] font-mono text-xs font-semibold shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatKycRemaining(client)}</span>
                        </div>
                      </div>

                      {loadingDocs ? (
                        <p className="text-xs text-[#8b95a5]">Loading uploaded ID &amp; selfie…</p>
                      ) : docs ? (
                        <div className="grid grid-cols-2 gap-3">
                          {isSafeImageSrc(docs.idDocDataUrl) && (
                            <button
                              type="button"
                              onClick={() =>
                                setKycPreviewImg({
                                  src: docs.idDocDataUrl,
                                  title: `${client.displayName} — Aadhaar / ID Proof`,
                                })
                              }
                              className="text-left space-y-1.5 group"
                            >
                              <img
                                src={docs.idDocDataUrl}
                                alt="Aadhaar / ID Proof"
                                className="w-full h-32 object-cover rounded-xl border border-white/10 group-hover:border-[#00c076]/60 transition-colors"
                              />
                              <p className="text-[11px] text-[#9aa4b2]">Aadhaar / ID (tap to zoom)</p>
                            </button>
                          )}
                          {isSafeImageSrc(docs.selfieDataUrl) && (
                            <button
                              type="button"
                              onClick={() =>
                                setKycPreviewImg({
                                  src: docs.selfieDataUrl,
                                  title: `${client.displayName} — Selfie`,
                                })
                              }
                              className="text-left space-y-1.5 group"
                            >
                              <img
                                src={docs.selfieDataUrl}
                                alt="Client selfie"
                                className="w-full h-32 object-cover rounded-xl border border-white/10 group-hover:border-[#00c076]/60 transition-colors"
                              />
                              <p className="text-[11px] text-[#9aa4b2]">Selfie (tap to zoom)</p>
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-[#8b95a5]">No document preview available.</p>
                      )}

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() => void handleQuickKycDecision(client, 'VERIFIED')}
                          disabled={kycBusyUid === client.uid}
                          className="min-h-[46px] flex-1 min-w-[140px] px-4 rounded-xl bg-[#00c076] text-[#052e16] text-xs sm:text-sm font-semibold hover:bg-[#0ea572] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{kycBusyUid === client.uid ? 'Updating…' : 'Approve KYC'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickKycDecision(client, 'REJECTED')}
                          disabled={kycBusyUid === client.uid}
                          className="min-h-[46px] px-4 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-[#fca5a5] text-xs sm:text-sm font-semibold hover:bg-[#ef4444]/25 transition-colors disabled:opacity-50"
                        >
                          Reject KYC
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recently Reviewed KYC Clients */}
          {reviewedKycClients.length > 0 && (
            <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06]">
                <h3 className="text-sm font-semibold text-white">Reviewed Clients</h3>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {reviewedKycClients.slice(0, 20).map((c) => (
                  <div key={c.uid} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {c.displayName}{' '}
                        <span className="font-mono text-xs text-[#8b95a5] font-normal">· {c.clientId}</span>
                      </p>
                      <p className="text-xs text-[#8b95a5] truncate">{c.contactEmail || c.email}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          c.kycStatus === 'VERIFIED' ? 'text-[#00c076]' : 'text-[#ef4444]'
                        }`}
                      >
                        {c.kycStatus === 'VERIFIED' ? 'APPROVED' : 'REJECTED'}
                      </span>
                      {c.kycStatus === 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickKycDecision(c, 'VERIFIED')}
                          disabled={kycBusyUid === c.uid}
                          className="min-h-[34px] px-3 rounded-lg bg-[#00c076]/15 border border-[#00c076]/40 text-[#00c076] text-xs font-semibold"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: PENDING REQUESTS */}
      {section === 'requests' && (
        <div className="space-y-6">
          {reqMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-xs border ${
                reqMsg.kind === 'success'
                  ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                  : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
              }`}
            >
              {reqMsg.text}
            </div>
          )}

          {/* Deposit Requests */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.06]">
              <h2 className="text-base font-semibold text-white">Deposit Requests</h2>
            </div>
            {deposits.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8b95a5]">No deposit requests submitted yet.</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {deposits.map((dep) => (
                  <div key={dep.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          {dep.clientName}{' '}
                          <span className="font-mono text-xs text-[#9aa4b2] font-normal">· {dep.clientId}</span>
                        </p>
                        <p className="text-xs text-[#8b95a5] truncate">{dep.clientEmail}</p>
                        <p className="font-mono text-xs text-[#cbd5e1] mt-1">
                          UTR: {dep.utr} · UPI: {dep.upiUsed}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-lg font-semibold text-white tabular-nums">
                          {formatINR(dep.amount)}
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            dep.status === 'APPROVED'
                              ? 'text-[#10b981]'
                              : dep.status === 'REJECTED'
                              ? 'text-[#ef4444]'
                              : 'text-[#f59e0b]'
                          }`}
                        >
                          {dep.status}
                        </p>
                      </div>
                    </div>

                    {dep.status === 'PENDING' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={reqNoteMap[dep.id] || ''}
                          onChange={(e) => setReqNoteMap((m) => ({ ...m, [dep.id]: e.target.value }))}
                          placeholder="Optional note"
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-xs text-white focus:outline-none focus:border-[#10b981]"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => void handleDepositDecision(dep, 'APPROVE')}
                            disabled={reqBusyId === dep.id}
                            className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#10b981] text-[#052e16] text-xs font-semibold hover:bg-[#0ea572] flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Check className="w-4 h-4" /> Approve
                          </button>
                          <button
                            onClick={() => void handleDepositDecision(dep, 'REJECT')}
                            disabled={reqBusyId === dep.id}
                            className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-[#fca5a5] text-xs font-semibold hover:bg-[#ef4444]/25 flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <X className="w-4 h-4" /> Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Withdrawal Requests */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.06]">
              <h2 className="text-base font-semibold text-white">Payout / Withdrawal Requests</h2>
            </div>
            {withdrawals.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8b95a5]">No payout requests yet.</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {withdrawals.map((w) => (
                  <div key={w.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">
                          {w.clientName}{' '}
                          <span className="font-mono text-xs text-[#9aa4b2] font-normal">· {w.clientId}</span>
                        </p>
                        <p className="font-mono text-xs text-[#cbd5e1] mt-1">
                          {w.payoutMethod} · {w.payoutDestination}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-lg font-semibold text-white tabular-nums">
                          {formatINR(w.amount)}
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            w.status === 'APPROVED'
                              ? 'text-[#10b981]'
                              : w.status === 'REJECTED'
                              ? 'text-[#ef4444]'
                              : 'text-[#f59e0b]'
                          }`}
                        >
                          {w.status}
                        </p>
                      </div>
                    </div>

                    {w.status === 'PENDING' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => void handleWithdrawalDecision(w, 'APPROVE')}
                          disabled={reqBusyId === w.id}
                          className="min-h-[44px] px-4 rounded-xl bg-[#10b981] text-[#052e16] text-xs font-semibold hover:bg-[#0ea572] disabled:opacity-50"
                        >
                          Mark Paid
                        </button>
                        <button
                          onClick={() => void handleWithdrawalDecision(w, 'REJECT')}
                          disabled={reqBusyId === w.id}
                          className="min-h-[44px] px-4 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-[#fca5a5] text-xs font-semibold hover:bg-[#ef4444]/25 disabled:opacity-50"
                        >
                          Reject &amp; Refund
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: GLOBAL PAYMENT SETUP */}
      {section === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSaveGlobal(e)}
            className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">Global Payment Setup</h2>
              <p className="text-xs text-[#8b95a5] mt-1">
                Default UPI ID and QR code displayed to all clients unless overridden per client.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#9aa4b2] block">Payee Name</label>
              <input
                type="text"
                value={gPayee}
                onChange={(e) => setGPayee(e.target.value)}
                placeholder="Deltaa Exchange"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-[#9aa4b2] block">Deposit UPI ID</label>
                {gUpi && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteGlobalUpiOnly()}
                    disabled={gBusy}
                    className="text-[11px] font-medium text-[#fca5a5] hover:text-[#ef4444] flex items-center gap-1 disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" /> Remove UPI
                  </button>
                )}
              </div>
              <input
                type="text"
                value={gUpi}
                onChange={(e) => setGUpi(e.target.value)}
                placeholder="yourname@okhdfcbank"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-[#ff6600]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-[#9aa4b2] block">Deposit QR Code Image</label>
                {gQr && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteGlobalQrOnly()}
                    disabled={gBusy}
                    className="text-[11px] font-medium text-[#fca5a5] hover:text-[#ef4444] flex items-center gap-1 disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" /> Remove QR
                  </button>
                )}
              </div>
              <label className="block cursor-pointer rounded-xl border border-dashed border-white/20 bg-[#0b0e11] hover:border-[#ff6600]/60 transition-colors p-4">
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleGlobalQrUpload(e)} />
                <div className="flex items-center gap-3">
                  <Upload className="w-5 h-5 text-[#ff7a1f] shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      {gQr ? 'Change Custom QR Image' : 'Add / Upload QR Image'}
                    </p>
                    <p className="text-xs text-[#6e7787]">Takes priority over auto-generated UPI QR</p>
                  </div>
                </div>
              </label>
            </div>

            {gMsg && (
              <div
                className={`rounded-xl px-4 py-3 text-xs border ${
                  gMsg.kind === 'success'
                    ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                    : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                }`}
              >
                {gMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={gBusy}
              className="w-full min-h-[50px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] text-white font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {gBusy ? 'Saving…' : 'Save UPI & QR for Add Funds'}
            </button>

            {/* Independent Delete Controls */}
            <div className="pt-4 border-t border-white/[0.06] space-y-2">
              <p className="text-xs text-[#8b95a5]">Independent Delete Actions</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleDeleteGlobalUpiOnly()}
                  disabled={gBusy || !gUpi}
                  className="min-h-[44px] px-3 rounded-xl bg-[#181d25] border border-white/10 text-xs font-medium text-[#fca5a5] hover:bg-[#ef4444]/15 hover:border-[#ef4444]/40 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete UPI Only
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteGlobalQrOnly()}
                  disabled={gBusy || !gQr}
                  className="min-h-[44px] px-3 rounded-xl bg-[#181d25] border border-white/10 text-xs font-medium text-[#fca5a5] hover:bg-[#ef4444]/15 hover:border-[#ef4444]/40 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete QR Only
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteGlobalBoth()}
                  disabled={gBusy || (!gUpi && !gQr)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/25 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Both
                </button>
              </div>
            </div>
          </form>

          {/* Live Preview */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-white">Client Add Funds Preview</h3>
            {!gQr && !gUpi ? (
              <div className="rounded-xl bg-[#0b0e11] p-8 text-center text-xs text-[#6e7787] space-y-2">
                <QrCode className="w-8 h-8 mx-auto" />
                <p>No global UPI ID or QR configured yet.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl p-4 max-w-[210px] mx-auto flex items-center justify-center">
                  {gQr && isSafeImageSrc(gQr) ? (
                    <img src={gQr} alt="Global QR" className="w-40 h-40 object-contain" />
                  ) : (
                    <QRCodeSVG
                      value={`upi://pay?pa=${encodeURIComponent(gUpi)}&pn=${encodeURIComponent(gPayee || 'Deltaa Exchange')}&cu=INR`}
                      size={160}
                    />
                  )}
                </div>
                <div className="text-center space-y-1">
                  <p className="text-sm font-medium text-white">{gPayee || 'Deltaa Exchange'}</p>
                  <p className="font-mono text-xs text-[#10b981]">{gUpi || 'No UPI ID set (QR image only)'}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: CLIENT MANAGEMENT */}
      {section === 'clients' && (
        <div className="grid grid-cols-1 xl:grid-cols-[310px_1fr] gap-6 items-start">
          {/* Client Search List */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="p-3 border-b border-white/[0.06]">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6e7787] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search Client ID, name, email"
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#0b0e11] border border-white/10 text-xs text-white placeholder:text-[#6e7787] focus:outline-none focus:border-[#10b981]"
                />
              </div>
            </div>
            <div className="max-h-[460px] overflow-y-auto terminal-scroll divide-y divide-white/[0.06]">
              {filteredClients.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8b95a5]">No matching clients.</div>
              ) : (
                filteredClients.map((c) => (
                  <button
                    key={c.uid}
                    onClick={() => setSelectedClientUid(c.uid)}
                    className={`w-full text-left px-4 py-3.5 min-h-[60px] transition-colors hover:bg-white/[0.03] ${
                      selectedClientUid === c.uid ? 'bg-[#10b981]/10' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white truncate">{c.displayName}</span>
                      <span className="font-mono text-xs text-[#10b981] tabular-nums shrink-0">
                        {formatINR(c.balance, 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px] text-[#8b95a5]">
                      <span className="font-mono">{c.clientId}</span>
                      <span className={c.accountStatus === 'ACTIVE' ? 'text-[#6e7787]' : 'text-[#ef4444]'}>
                        {c.accountStatus} · {c.kycStatus}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Selected Client Panel */}
          {!selectedClient ? (
            <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-10 text-center text-sm text-[#8b95a5]">
              Select a client from the list to manage their funds, trades, profile, and UPI/QR override.
            </div>
          ) : (
            <div className="space-y-5 min-w-0">
              {/* Header */}
              <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-semibold text-white">{selectedClient.displayName}</h2>
                    <span className="font-mono text-xs text-[#9aa4b2]">{selectedClient.clientId}</span>
                  </div>
                  <p className="text-xs text-[#8b95a5] truncate mt-0.5">
                    {selectedClient.contactEmail || selectedClient.email}
                    {selectedClient.mobile ? ` · ${selectedClient.mobile}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-[#6e7787]">Wallet Balance</p>
                  <p className="font-mono text-xl font-semibold text-white tabular-nums">
                    {formatINR(selectedClient.balance)}
                  </p>
                </div>
              </div>

              {/* 3 Client Sub-Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#12161c] border border-white/[0.08]">
                <button
                  onClick={() => setClientTab('funds')}
                  className={`min-h-[44px] rounded-lg text-xs font-medium transition-colors ${
                    clientTab === 'funds' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
                  }`}
                >
                  Funds (+/-)
                </button>
                <button
                  onClick={() => setClientTab('trade')}
                  className={`min-h-[44px] rounded-lg text-xs font-medium transition-colors ${
                    clientTab === 'trade' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
                  }`}
                >
                  Trade ID
                </button>
                <button
                  onClick={() => setClientTab('profile')}
                  className={`min-h-[44px] rounded-lg text-xs font-medium transition-colors ${
                    clientTab === 'profile' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
                  }`}
                >
                  Profile &amp; UPI
                </button>
              </div>

              {/* TAB A: FUNDS (+/-) */}
              {clientTab === 'funds' && (
                <form
                  onSubmit={(e) => void handleFundAdjust(e)}
                  className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0e11] border border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setFundDir('CREDIT')}
                      className={`min-h-[44px] rounded-lg text-sm font-semibold ${
                        fundDir === 'CREDIT' ? 'bg-[#10b981] text-[#052e16]' : 'text-[#8b95a5]'
                      }`}
                    >
                      + Add Balance
                    </button>
                    <button
                      type="button"
                      onClick={() => setFundDir('DEBIT')}
                      className={`min-h-[44px] rounded-lg text-sm font-semibold ${
                        fundDir === 'DEBIT' ? 'bg-[#ef4444] text-white' : 'text-[#8b95a5]'
                      }`}
                    >
                      - Deduct Balance
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-[#9aa4b2] block">Amount (INR)</label>
                    <input
                      type="number"
                      step="any"
                      min="1"
                      value={fundAmt}
                      onChange={(e) => setFundAmt(e.target.value)}
                      placeholder="10000"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-[#9aa4b2] block">Ledger Note</label>
                    <input
                      type="text"
                      value={fundNote}
                      onChange={(e) => setFundNote(e.target.value)}
                      placeholder="e.g. Manual adjustment / Bonus credit"
                      className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#10b981]"
                    />
                  </div>

                  {fundMsg && (
                    <div
                      className={`rounded-xl px-4 py-3 text-xs border ${
                        fundMsg.kind === 'success'
                          ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                          : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                      }`}
                    >
                      {fundMsg.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={fundBusy}
                    className={`w-full min-h-[50px] rounded-xl font-semibold text-sm disabled:opacity-50 ${
                      fundDir === 'CREDIT'
                        ? 'bg-[#10b981] text-[#052e16] hover:bg-[#0ea572]'
                        : 'bg-[#ef4444] text-white hover:bg-[#dc2626]'
                    }`}
                  >
                    {fundBusy
                      ? 'Updating Wallet…'
                      : fundDir === 'CREDIT'
                      ? 'Credit Client Wallet'
                      : 'Deduct From Client Wallet'}
                  </button>
                </form>
              )}

              {/* TAB B: TRADE ID */}
              {clientTab === 'trade' && (
                <div className="space-y-5">
                  <form
                    onSubmit={(e) => void handleAdminTrade(e)}
                    className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <h3 className="text-sm font-semibold text-white">
                      Place Trade on Behalf of {selectedClient.clientId}
                    </h3>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <select
                        value={tSymbol}
                        onChange={(e) => setTSymbol(e.target.value)}
                        className="min-h-[46px] px-3 rounded-xl bg-[#0b0e11] border border-white/10 text-xs font-semibold text-white"
                      >
                        {markets.map((m) => (
                          <option key={m.symbol} value={m.symbol}>
                            {m.symbol} ({m.currency === 'INR' ? '₹' : '$'}{formatPrice(m.price, m.decimals)})
                          </option>
                        ))}
                      </select>

                      <select
                        value={tSide}
                        onChange={(e) => setTSide(e.target.value as OrderSide)}
                        className="min-h-[46px] px-3 rounded-xl bg-[#0b0e11] border border-white/10 text-xs font-semibold text-white"
                      >
                        <option value="BUY">BUY (Long)</option>
                        <option value="SELL">SELL (Short)</option>
                      </select>

                      <select
                        value={tType}
                        onChange={(e) => setTType(e.target.value as OrderType)}
                        className="min-h-[46px] px-3 rounded-xl bg-[#0b0e11] border border-white/10 text-xs font-semibold text-white"
                      >
                        <option value="MARKET">MARKET</option>
                        <option value="LIMIT">LIMIT</option>
                      </select>

                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={tLeverage}
                        onChange={(e) => setTLeverage(e.target.value)}
                        placeholder="Lev x"
                        className="min-h-[46px] px-3 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-xs text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="number"
                        step="any"
                        min="1"
                        value={tMargin}
                        onChange={(e) => setTMargin(e.target.value)}
                        placeholder="Margin (INR)"
                        className="min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-xs text-white"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={tPrice}
                        onChange={(e) => setTPrice(e.target.value)}
                        placeholder="Exec price (blank = live mark)"
                        className="min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-xs text-white"
                      />
                    </div>

                    {tMsg && (
                      <div
                        className={`rounded-xl px-4 py-3 text-xs border ${
                          tMsg.kind === 'success'
                            ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                            : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                        }`}
                      >
                        {tMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={tBusy}
                      className={`w-full min-h-[48px] rounded-xl font-semibold text-sm disabled:opacity-50 ${
                        tSide === 'BUY'
                          ? 'bg-[#10b981] text-[#052e16] hover:bg-[#0ea572]'
                          : 'bg-[#ef4444] text-white hover:bg-[#dc2626]'
                      }`}
                    >
                      {tBusy ? 'Executing…' : `Execute ${tType} ${tSide} ${tSymbol}`}
                    </button>
                  </form>

                  <PositionsHistoryView
                    markets={markets}
                    positions={cPositions}
                    orders={cOrders}
                    trades={cTrades}
                    actorUid={adminUid}
                    isAdminAction
                    compact
                  />
                </div>
              )}

              {/* TAB C: PROFILE & UPI OVERRIDE */}
              {clientTab === 'profile' && (
                <div className="space-y-5">
                  <form
                    onSubmit={(e) => void handleSaveClientProfile(e)}
                    className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <h3 className="text-sm font-semibold text-white">Client Profile, KYC &amp; Status</h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">Full Name</label>
                        <input
                          type="text"
                          value={cpName}
                          onChange={(e) => setCpName(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">Mobile Number</label>
                        <input
                          type="tel"
                          value={cpMobile}
                          onChange={(e) => setCpMobile(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-xs text-[#8b95a5]">Mail ID</label>
                        <input
                          type="email"
                          value={cpEmail}
                          onChange={(e) => setCpEmail(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">KYC Status</label>
                        <select
                          value={cpKyc}
                          onChange={(e) => setCpKyc(e.target.value as KycStatus)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white"
                        >
                          <option value="NOT_SUBMITTED">NOT SUBMITTED</option>
                          <option value="PENDING">PENDING</option>
                          <option value="VERIFIED">VERIFIED</option>
                          <option value="REJECTED">REJECTED</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">Account Status</label>
                        <select
                          value={cpStatus}
                          onChange={(e) => setCpStatus(e.target.value as AccountStatus)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white"
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="SUSPENDED">SUSPENDED</option>
                        </select>
                      </div>
                    </div>

                    {cKycDocs && (
                      <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                        <div className="grid grid-cols-2 gap-3">
                          {isSafeImageSrc(cKycDocs.idDocDataUrl) && (
                            <button
                              type="button"
                              onClick={() =>
                                setKycPreviewImg({
                                  src: cKycDocs.idDocDataUrl,
                                  title: `${selectedClient.displayName} — Aadhaar / ID Proof`,
                                })
                              }
                              className="text-left space-y-1"
                            >
                              <img src={cKycDocs.idDocDataUrl} alt="Client ID proof" className="w-full h-28 object-cover rounded-xl" />
                              <p className="text-[11px] text-[#8b95a5]">Aadhaar / ID Proof (tap to zoom)</p>
                            </button>
                          )}
                          {isSafeImageSrc(cKycDocs.selfieDataUrl) && (
                            <button
                              type="button"
                              onClick={() =>
                                setKycPreviewImg({
                                  src: cKycDocs.selfieDataUrl,
                                  title: `${selectedClient.displayName} — Selfie`,
                                })
                              }
                              className="text-left space-y-1"
                            >
                              <img src={cKycDocs.selfieDataUrl} alt="Client selfie" className="w-full h-28 object-cover rounded-xl" />
                              <p className="text-[11px] text-[#8b95a5]">Client Selfie (tap to zoom)</p>
                            </button>
                          )}
                        </div>

                        {selectedClient.kycStatus !== 'VERIFIED' && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => void handleQuickKycDecision(selectedClient, 'VERIFIED')}
                              disabled={kycBusyUid === selectedClient.uid}
                              className="min-h-[42px] flex-1 px-3 rounded-xl bg-[#00c076] text-[#052e16] text-xs font-semibold hover:bg-[#0ea572] disabled:opacity-50"
                            >
                              {kycBusyUid === selectedClient.uid ? 'Updating…' : 'Approve KYC Now'}
                            </button>
                            {selectedClient.kycStatus === 'PENDING' && (
                              <button
                                type="button"
                                onClick={() => void handleQuickKycDecision(selectedClient, 'REJECTED')}
                                disabled={kycBusyUid === selectedClient.uid}
                                className="min-h-[42px] px-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-[#fca5a5] text-xs font-semibold disabled:opacity-50"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {cpMsg && (
                      <div
                        className={`rounded-xl px-4 py-3 text-xs border ${
                          cpMsg.kind === 'success'
                            ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                            : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                        }`}
                      >
                        {cpMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={cpBusy}
                      className="w-full min-h-[48px] rounded-xl bg-white text-[#0b0e11] font-semibold text-sm hover:bg-[#e5e9f0] disabled:opacity-50"
                    >
                      {cpBusy ? 'Saving…' : 'Save Client Profile'}
                    </button>
                  </form>

                  {/* Per-Client UPI & QR Override */}
                  <form
                    onSubmit={(e) => void handleSaveClientUpi(e)}
                    className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-white">Client-Specific UPI &amp; QR Override</h3>
                      <p className="text-xs text-[#8b95a5] mt-1">
                        Overrides Global payment setup immediately on this client&apos;s Add Funds screen. Leave blank to fall back to Global.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">Client UPI ID</label>
                        <input
                          type="text"
                          value={cuUpi}
                          onChange={(e) => setCuUpi(e.target.value)}
                          placeholder={globalPayment?.upiId || 'Fallback to global'}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-xs text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#8b95a5]">Payee Name (optional)</label>
                        <input
                          type="text"
                          value={cuPayee}
                          onChange={(e) => setCuPayee(e.target.value)}
                          placeholder={globalPayment?.payeeName || 'Deltaa Exchange'}
                          className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0b0e11] border border-white/10 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <label className="flex-1 w-full cursor-pointer rounded-xl border border-dashed border-white/20 bg-[#0b0e11] hover:border-[#10b981]/60 transition-colors p-4">
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => void handleClientQrUpload(e)}
                        />
                        <div className="flex items-center gap-3">
                          <Upload className="w-5 h-5 text-[#10b981] shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-white">
                              {cuQr ? 'Change Client QR Photo' : 'Upload Client QR Photo'}
                            </p>
                            <p className="text-[11px] text-[#6e7787]">Overrides global QR for this client only</p>
                          </div>
                        </div>
                      </label>
                      {cuQr && isSafeImageSrc(cuQr) && (
                        <img src={cuQr} alt="Client QR preview" className="w-20 h-20 rounded-xl bg-white p-1 object-contain shrink-0" />
                      )}
                    </div>

                    {cuMsg && (
                      <div
                        className={`rounded-xl px-4 py-3 text-xs border ${
                          cuMsg.kind === 'success'
                            ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                            : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                        }`}
                      >
                        {cuMsg.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={cuBusy}
                      className="w-full min-h-[48px] rounded-xl bg-[#10b981] text-[#052e16] font-semibold text-sm hover:bg-[#0ea572] disabled:opacity-50"
                    >
                      {cuBusy ? 'Saving…' : 'Save Client UPI / QR Override'}
                    </button>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => void handleDeleteClientUpiOnly()}
                        disabled={cuBusy || !cuUpi}
                        className="min-h-[44px] px-3 rounded-xl bg-[#181d25] border border-white/10 text-xs font-medium text-[#fca5a5] hover:bg-[#ef4444]/15 disabled:opacity-40 flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete UPI Only
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteClientQrOnly()}
                        disabled={cuBusy || !cuQr}
                        className="min-h-[44px] px-3 rounded-xl bg-[#181d25] border border-white/10 text-xs font-medium text-[#fca5a5] hover:bg-[#ef4444]/15 disabled:opacity-40 flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete QR Only
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteClientBoth()}
                        disabled={cuBusy || (!cuUpi && !cuQr && !cOverride)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#ef4444]/15 border border-[#ef4444]/40 text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/25 disabled:opacity-40 flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete Both
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
