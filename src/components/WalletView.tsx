import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowDownLeft, ArrowUpRight, Check, Copy, QrCode, Wallet } from 'lucide-react';
import { submitDepositRequest, submitWithdrawalRequest } from '../lib/firestoreService';
import { isSafeImageSrc } from '../lib/imageUtils';
import { computePositionMetrics, formatINR, formatSignedINR } from '../lib/markets';
import type {
  DepositRequest,
  MarketAsset,
  PaymentConfig,
  Position,
  UserProfile,
  WalletTransaction,
  WithdrawalRequest,
} from '../types';

interface Props {
  profile: UserProfile;
  markets: MarketAsset[];
  positions: Position[];
  globalPayment: PaymentConfig | null;
  clientPayment: PaymentConfig | null;
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  transactions: WalletTransaction[];
}

export const WalletView: React.FC<Props> = ({
  profile,
  markets,
  positions,
  globalPayment,
  clientPayment,
  deposits,
  withdrawals,
  transactions,
}) => {
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'ledger'>('deposit');

  // Deposit form state
  const [depAmount, setDepAmount] = useState('');
  const [utr, setUtr] = useState('');
  const [depLoading, setDepLoading] = useState(false);
  const [depMsg, setDepMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);
  const [copied, setCopied] = useState(false);

  // Withdrawal form state
  const [wdAmount, setWdAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'UPI' | 'BANK'>('UPI');
  const [payoutDest, setPayoutDest] = useState('');
  const [wdLoading, setWdLoading] = useState(false);
  const [wdMsg, setWdMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Resolve effective payment config: per-client override takes priority per field over global
  const effectiveUpiId = (clientPayment?.upiId || '').trim() || (globalPayment?.upiId || '').trim();
  const effectivePayeeName =
    (clientPayment?.payeeName || '').trim() || (globalPayment?.payeeName || '').trim() || 'Deltaa Exchange';
  const effectiveQrImage =
    (clientPayment?.qrDataUrl && isSafeImageSrc(clientPayment.qrDataUrl) ? clientPayment.qrDataUrl : '') ||
    (globalPayment?.qrDataUrl && isSafeImageSrc(globalPayment.qrDataUrl) ? globalPayment.qrDataUrl : '');

  const usingCustomClientUpi = Boolean((clientPayment?.upiId || '').trim());
  const usingCustomClientQr = Boolean(clientPayment?.qrDataUrl && isSafeImageSrc(clientPayment.qrDataUrl));

  const upiUri = useMemo(() => {
    if (!effectiveUpiId) return '';
    const params = new URLSearchParams({
      pa: effectiveUpiId,
      pn: effectivePayeeName,
      cu: 'INR',
    });
    const amtNum = Number(depAmount);
    if (Number.isFinite(amtNum) && amtNum > 0) {
      params.set('am', amtNum.toFixed(2));
    }
    return `upi://pay?${params.toString()}`;
  }, [effectiveUpiId, effectivePayeeName, depAmount]);

  const unrealizedPnl = useMemo(() => {
    return positions
      .filter((p) => p.status === 'OPEN')
      .reduce((sum, p) => sum + computePositionMetrics(p, markets).pnl, 0);
  }, [markets, positions]);

  const lockedMargin = useMemo(
    () => positions.filter((p) => p.status === 'OPEN').reduce((sum, p) => sum + p.margin, 0),
    [positions]
  );

  const handleCopyUpi = async () => {
    if (!effectiveUpiId) return;
    try {
      await navigator.clipboard.writeText(effectiveUpiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepMsg(null);
    const amount = Number(depAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setDepMsg({ text: 'Please enter a valid deposit amount.', kind: 'error' });
      return;
    }
    if (utr.trim().length < 4) {
      setDepMsg({ text: 'Please enter the UTR / reference code from your UPI app.', kind: 'error' });
      return;
    }

    setDepLoading(true);
    try {
      await submitDepositRequest({
        profile,
        amount,
        utr,
        upiUsed: effectiveUpiId || 'Custom QR',
      });
      setDepAmount('');
      setUtr('');
      setDepMsg({
        text: 'Deposit request submitted. It will be credited once verified.',
        kind: 'success',
      });
    } catch (err) {
      setDepMsg({
        text: err instanceof Error ? err.message : 'Unable to submit deposit request.',
        kind: 'error',
      });
    } finally {
      setDepLoading(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWdMsg(null);
    const amount = Number(wdAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setWdMsg({ text: 'Please enter a valid payout amount.', kind: 'error' });
      return;
    }
    if (amount > profile.balance) {
      setWdMsg({ text: 'Insufficient available balance for this payout.', kind: 'error' });
      return;
    }
    if (payoutDest.trim().length < 3) {
      setWdMsg({
        text: payoutMethod === 'UPI' ? 'Enter your valid UPI ID.' : 'Enter bank account number and IFSC.',
        kind: 'error',
      });
      return;
    }

    setWdLoading(true);
    try {
      await submitWithdrawalRequest({
        uid: profile.uid,
        amount,
        payoutMethod,
        payoutDestination: payoutDest,
      });
      setWdAmount('');
      setPayoutDest('');
      setWdMsg({
        text: 'Your payout request has been received and will be processed within 24 hours.',
        kind: 'success',
      });
    } catch (err) {
      setWdMsg({
        text: err instanceof Error ? err.message : 'Unable to submit payout request.',
        kind: 'error',
      });
    } finally {
      setWdLoading(false);
    }
  };

  const formatTime = (ts?: { toDate?: () => Date }) => {
    if (!ts || typeof ts.toDate !== 'function') return 'Just now';
    return ts.toDate().toLocaleString('en-IN', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const statusTone = (status: string) => {
    if (status === 'APPROVED') return 'text-[#10b981]';
    if (status === 'REJECTED') return 'text-[#ef4444]';
    return 'text-[#f59e0b]';
  };

  return (
    <div className="space-y-6">
      {/* Balance Header */}
      <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-1">
            <p className="text-xs text-[#8b95a5] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" />
              Available Balance
            </p>
            <p className="font-mono text-3xl sm:text-4xl font-semibold text-white tabular-nums tracking-tight">
              {formatINR(profile.balance)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:gap-8 text-sm">
            <div>
              <p className="text-xs text-[#6e7787]">Locked Margin</p>
              <p className="font-mono font-medium text-white tabular-nums mt-0.5">{formatINR(lockedMargin)}</p>
            </div>
            <div>
              <p className="text-xs text-[#6e7787]">Unrealized PnL</p>
              <p
                className={`font-mono font-medium tabular-nums mt-0.5 ${
                  unrealizedPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'
                }`}
              >
                {formatSignedINR(unrealizedPnl)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#12161c] border border-white/[0.08]">
        <button
          onClick={() => setTab('deposit')}
          className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'deposit' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4 text-[#10b981]" />
          <span>Add Funds</span>
        </button>
        <button
          onClick={() => setTab('withdraw')}
          className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'withdraw' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          <ArrowUpRight className="w-4 h-4 text-[#ef4444]" />
          <span>Withdraw</span>
        </button>
        <button
          onClick={() => setTab('ledger')}
          className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-medium transition-colors ${
            tab === 'ledger' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Ledger
        </button>
      </div>

      {/* ADD FUNDS (UPI & QR) */}
      {tab === 'deposit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Payment Details & Scannable QR */}
          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-white">Scan &amp; Pay via UPI</h2>
              <p className="text-xs text-[#8b95a5] mt-1">
                {usingCustomClientUpi || usingCustomClientQr
                  ? 'Pay using your dedicated account UPI details below.'
                  : 'Transfer to the official payment details below, then submit your UTR.'}
              </p>
            </div>

            {!effectiveQrImage && !effectiveUpiId ? (
              <div className="rounded-xl bg-[#0b0e11] border border-white/[0.06] p-8 text-center space-y-2">
                <QrCode className="w-8 h-8 text-[#6e7787] mx-auto" />
                <p className="text-sm font-medium text-white">Payment details not configured</p>
                <p className="text-xs text-[#8b95a5]">
                  Please check back shortly or contact your desk administrator for an active UPI ID or QR code.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-5 max-w-[240px] mx-auto">
                  {effectiveQrImage ? (
                    <img
                      src={effectiveQrImage}
                      alt="UPI payment QR code"
                      referrerPolicy="no-referrer"
                      className="w-48 h-48 object-contain"
                    />
                  ) : (
                    <QRCodeSVG value={upiUri} size={184} level="M" includeMargin={false} />
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[#8b95a5]">Payee Name</span>
                    <span className="text-white font-medium text-right">{effectivePayeeName}</span>
                  </div>

                  {effectiveUpiId && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0b0e11] border border-white/[0.08] px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#6e7787]">UPI ID</p>
                        <p className="font-mono text-sm text-white truncate">{effectiveUpiId}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        className="min-h-[42px] px-3.5 rounded-lg bg-[#181d25] border border-white/10 text-xs font-medium text-[#10b981] hover:bg-[#10b981]/15 transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Deposit Submission Form & Tracker */}
          <div className="space-y-6">
            <form
              onSubmit={(e) => void handleDepositSubmit(e)}
              className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-lg font-semibold text-white">Submit Deposit Reference</h2>

              <div className="space-y-1.5">
                <label className="text-xs text-[#9aa4b2] block">Amount Paid (INR)</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={depAmount}
                  onChange={(e) => setDepAmount(e.target.value)}
                  placeholder="5000"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
                />
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {[1000, 5000, 10000, 25000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepAmount(String(amt))}
                      className="min-h-[38px] rounded-lg bg-[#181d25] border border-white/[0.06] font-mono text-xs text-[#9aa4b2] hover:text-white"
                    >
                      ₹{amt >= 1000 ? `${amt / 1000}k` : amt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#9aa4b2] block">UTR / Reference Code</label>
                <input
                  type="text"
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="e.g. 429183746512"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-[#10b981]"
                />
              </div>

              {depMsg && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs border ${
                    depMsg.kind === 'success'
                      ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                      : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                  }`}
                >
                  {depMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={depLoading}
                className="w-full min-h-[50px] rounded-xl bg-[#10b981] text-[#052e16] font-semibold text-sm hover:bg-[#0ea572] transition-colors disabled:opacity-50"
              >
                {depLoading ? 'Submitting…' : 'Submit Deposit Request'}
              </button>
            </form>

            {/* Deposit Status Tracker */}
            <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06]">
                <h3 className="text-sm font-semibold text-white">Recent Deposit Requests</h3>
              </div>
              {deposits.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8b95a5]">No deposit requests yet.</div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {deposits.map((d) => (
                    <div key={d.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-medium text-white tabular-nums">
                          {formatINR(d.amount)}
                        </p>
                        <p className="text-[11px] font-mono text-[#8b95a5] truncate">
                          UTR {d.utr} · {formatTime(d.createdAt)}
                        </p>
                        {d.note && <p className="text-[11px] text-[#9aa4b2] mt-0.5">{d.note}</p>}
                      </div>
                      <span className={`text-xs font-semibold shrink-0 ${statusTone(d.status)}`}>
                        {d.status === 'PENDING' ? 'Pending' : d.status === 'APPROVED' ? 'Approved' : 'Rejected'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* WITHDRAWAL / PAYOUT */}
      {tab === 'withdraw' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={(e) => void handleWithdrawSubmit(e)}
            className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-white">Request Payout</h2>
              <p className="text-xs text-[#8b95a5] mt-1">
                Funds are reserved immediately when you submit a withdrawal request.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0e11] border border-white/[0.06]">
              {(['UPI', 'BANK'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayoutMethod(m)}
                  className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                    payoutMethod === m ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
                  }`}
                >
                  {m === 'UPI' ? 'UPI Transfer' : 'Bank Account'}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label className="text-[#9aa4b2]">Amount (INR)</label>
                <span className="font-mono text-[#8b95a5] tabular-nums">Max {formatINR(profile.balance)}</span>
              </div>
              <input
                type="number"
                step="any"
                min="1"
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                placeholder="2000"
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[#9aa4b2] block">
                {payoutMethod === 'UPI' ? 'Your UPI ID' : 'Bank Account Number & IFSC'}
              </label>
              <input
                type="text"
                value={payoutDest}
                onChange={(e) => setPayoutDest(e.target.value)}
                placeholder={payoutMethod === 'UPI' ? 'name@okaxis' : 'Account No. / IFSC Code'}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>

            {wdMsg && (
              <div
                className={`rounded-xl px-4 py-3.5 text-sm leading-relaxed border ${
                  wdMsg.kind === 'success'
                    ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                    : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                }`}
              >
                {wdMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={wdLoading || profile.accountStatus !== 'ACTIVE'}
              className="w-full min-h-[50px] rounded-xl bg-white text-[#0b0e11] font-semibold text-sm hover:bg-[#e5e9f0] transition-colors disabled:opacity-50"
            >
              {wdLoading ? 'Processing Request…' : 'Submit Payout Request'}
            </button>
          </form>

          <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.06]">
              <h3 className="text-sm font-semibold text-white">Payout History</h3>
            </div>
            {withdrawals.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8b95a5]">No withdrawal requests yet.</div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {withdrawals.map((w) => (
                  <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-white tabular-nums">
                        {formatINR(w.amount)}
                      </p>
                      <p className="text-[11px] text-[#8b95a5] truncate">
                        {w.payoutMethod} · {w.payoutDestination} · {formatTime(w.createdAt)}
                      </p>
                      {w.note && <p className="text-[11px] text-[#9aa4b2] mt-0.5">{w.note}</p>}
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${statusTone(w.status)}`}>
                      {w.status === 'PENDING' ? 'Pending' : w.status === 'APPROVED' ? 'Approved' : 'Rejected'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* WALLET LEDGER */}
      {tab === 'ledger' && (
        <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#8b95a5]">
              Your wallet ledger will record every deposit, payout, margin lock, and trade settlement.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {transactions.map((tx) => {
                const isCredit = tx.direction === 'CREDIT';
                return (
                  <div key={tx.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{tx.note}</p>
                      <p className="text-[11px] text-[#6e7787] mt-0.5">
                        {tx.type.replace(/_/g, ' ')} · {formatTime(tx.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <p className={`text-sm font-semibold ${isCredit ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                        {isCredit ? '+' : '-'}{formatINR(tx.amount)}
                      </p>
                      <p className="text-[11px] text-[#6e7787]">Bal {formatINR(tx.balanceAfter)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
