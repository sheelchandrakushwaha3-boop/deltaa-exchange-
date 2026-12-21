import React, { useMemo, useState } from 'react';
import { placeTradeOrder } from '../lib/firestoreService';
import { formatINR, formatPrice, round2 } from '../lib/markets';
import {
  buildOptionChain,
  formatExpiryDisplay,
  formatStrikeShort,
  getDailyOptionExpiries,
  type OptionExpiry,
  type OptionStrikeRow,
  type OptionType,
} from '../lib/optionsPricing';
import type { MarketAsset, OrderSide, OrderType, UserProfile } from '../types';

interface Props {
  asset: MarketAsset;
  profile: UserProfile | null;
  onRequireLogin?: () => void;
}

const OPTION_LEVERAGE = [1, 2, 5, 10, 20];

export const OptionsChainView: React.FC<Props> = ({ asset, profile, onRequireLogin }) => {
  const expiries = useMemo(() => getDailyOptionExpiries(7), []);
  const [expiry, setExpiry] = useState<OptionExpiry>(() => getDailyOptionExpiries(7)[0]?.id ?? '1D');
  const [selectedStrike, setSelectedStrike] = useState<{ strike: number; type: OptionType } | null>(null);
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [marginInput, setMarginInput] = useState('500');
  const [limitPriceInput, setLimitPriceInput] = useState('');
  const [leverage, setLeverage] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const chain: OptionStrikeRow[] = useMemo(
    () => buildOptionChain(asset, expiry, 4),
    [asset, expiry]
  );

  // Auto-select ATM Call by default if none picked
  const activeSelection = useMemo(() => {
    if (selectedStrike) {
      const row = chain.find((r) => r.strike === selectedStrike.strike);
      if (row) return { row, type: selectedStrike.type };
    }
    const atm = chain.find((r) => r.isAtm) ?? chain[Math.floor(chain.length / 2)];
    if (!atm) return null;
    return { row: atm, type: 'C' as OptionType };
  }, [chain, selectedStrike]);

  const activeGreeks = activeSelection
    ? activeSelection.type === 'C'
      ? activeSelection.row.call
      : activeSelection.row.put
    : null;

  const contractSymbol = activeSelection
    ? activeSelection.type === 'C'
      ? activeSelection.row.callSymbol
      : activeSelection.row.putSymbol
    : '';

  const marginValue = Math.max(0, Number(marginInput) || 0);
  const markPremium = activeGreeks?.premium ?? 0;
  const execPrice =
    orderType === 'MARKET'
      ? markPremium
      : Math.max(0.0001, Number(limitPriceInput) || markPremium);
  const notional = round2(marginValue * leverage);
  const estContracts = execPrice > 0 ? notional / execPrice : 0;

  const breakeven = activeSelection && activeGreeks
    ? activeSelection.type === 'C'
      ? activeSelection.row.strike + execPrice
      : Math.max(0, activeSelection.row.strike - execPrice)
    : 0;

  const pickOption = (strike: number, type: OptionType, premium: number) => {
    setSelectedStrike({ strike, type });
    setLimitPriceInput(String(premium));
    setFeedback(null);
  };

  const handlePlaceOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelection || !activeGreeks) return;
    setFeedback(null);

    if (!profile) {
      onRequireLogin?.();
      return;
    }

    if (profile.accountStatus !== 'ACTIVE') {
      setFeedback({ text: 'Your account is suspended. Trading is disabled.', kind: 'error' });
      return;
    }
    if (marginValue <= 0) {
      setFeedback({ text: 'Enter a margin amount greater than zero.', kind: 'error' });
      return;
    }
    if (marginValue > profile.balance) {
      setFeedback({ text: 'Insufficient wallet balance. Add funds to place this option trade.', kind: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await placeTradeOrder({
        targetUid: profile.uid,
        symbol: contractSymbol,
        side,
        orderType,
        margin: marginValue,
        leverage,
        execPrice,
        placedBy: 'CLIENT',
        actorUid: profile.uid,
      });
      setFeedback({
        text:
          res.kind === 'POSITION'
            ? `${side} ${contractSymbol} executed @ ${formatPrice(execPrice, asset.decimals)}`
            : `Limit ${side} ${contractSymbol} placed @ ${formatPrice(execPrice, asset.decimals)}`,
        kind: 'success',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Unable to execute option trade.',
        kind: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Day-by-Day Expiry Bar (21 Dec, 22 Dec, 23 Dec, ...) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8b95a5]">
            Expiry Date (Daily)
          </p>
          <p className="text-xs text-[#9aa4b2] font-mono tabular-nums">
            Spot {asset.symbol}: <strong className="text-white">{formatPrice(asset.price, asset.decimals)}</strong>
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {expiries.map((exp) => {
            const active = expiry === exp.id;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => {
                  setExpiry(exp.id);
                  setFeedback(null);
                }}
                className={`min-h-[48px] px-3.5 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ff6600] border-[#ff6600] text-white'
                    : 'bg-[#12161c] border-white/[0.08] text-[#cbd5e1] hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="text-xs font-semibold leading-tight">{exp.label}</span>
                <span
                  className={`text-[10px] font-mono leading-none mt-1 ${
                    active ? 'text-white/85' : exp.isDaily ? 'text-[#00c076]' : 'text-[#8b95a5]'
                  }`}
                >
                  {exp.subLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Option Chain + Option Order Ticket */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Option Chain Table */}
        <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="grid grid-cols-[1fr_88px_1fr] items-center text-[11px] font-semibold border-b border-white/[0.08] bg-[#0e1217]">
            <div className="px-3 py-2.5 text-center text-[#10b981] tracking-wide">
              CALLS (CE)
            </div>
            <div className="px-2 py-2.5 text-center text-[#9aa4b2] border-x border-white/[0.06]">
              STRIKE
            </div>
            <div className="px-3 py-2.5 text-center text-[#ef4444] tracking-wide">
              PUTS (PE)
            </div>
          </div>

          <div className="grid grid-cols-[1fr_88px_1fr] text-[10px] text-[#6e7787] border-b border-white/[0.06] px-1">
            <div className="grid grid-cols-2 px-2 py-1.5">
              <span>IV / Δ</span>
              <span className="text-right">Premium</span>
            </div>
            <div className="text-center py-1.5 border-x border-white/[0.06]">USD</div>
            <div className="grid grid-cols-2 px-2 py-1.5">
              <span>Premium</span>
              <span className="text-right">Δ / IV</span>
            </div>
          </div>

          <div className="divide-y divide-white/[0.05]">
            {chain.map((row) => {
              const callSelected =
                activeSelection?.type === 'C' && activeSelection.row.strike === row.strike;
              const putSelected =
                activeSelection?.type === 'P' && activeSelection.row.strike === row.strike;

              return (
                <div
                  key={row.strike}
                  className={`grid grid-cols-[1fr_88px_1fr] items-stretch ${
                    row.isAtm ? 'bg-white/[0.025]' : ''
                  }`}
                >
                  {/* CALL cell */}
                  <button
                    type="button"
                    onClick={() => pickOption(row.strike, 'C', row.call.premium)}
                    className={`min-h-[52px] px-2.5 sm:px-3.5 py-2 grid grid-cols-2 items-center text-left transition-colors ${
                      callSelected
                        ? 'bg-[#10b981]/20 ring-1 ring-inset ring-[#10b981]/60'
                        : 'hover:bg-[#10b981]/[0.08]'
                    }`}
                  >
                    <div className="font-mono text-[10px] sm:text-[11px] text-[#8b95a5] tabular-nums leading-tight">
                      <div>{row.call.ivPct}%</div>
                      <div>Δ {row.call.delta}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs sm:text-sm font-semibold text-[#10b981]">
                        {formatPrice(row.call.premium, asset.price < 1 ? 4 : 2)}
                      </div>
                      <div className="text-[10px] text-[#6e7787] hidden sm:block">
                        B {formatPrice(row.call.bid, asset.price < 1 ? 4 : 2)}
                      </div>
                    </div>
                  </button>

                  {/* STRIKE center */}
                  <div className="flex flex-col items-center justify-center border-x border-white/[0.06] px-1">
                    <span className={`font-mono text-xs sm:text-sm font-semibold tabular-nums ${row.isAtm ? 'text-[#f97316]' : 'text-white'}`}>
                      {formatStrikeShort(row.strike)}
                    </span>
                    {row.isAtm && (
                      <span className="text-[9px] text-[#f97316] font-medium leading-none mt-0.5">ATM</span>
                    )}
                  </div>

                  {/* PUT cell */}
                  <button
                    type="button"
                    onClick={() => pickOption(row.strike, 'P', row.put.premium)}
                    className={`min-h-[52px] px-2.5 sm:px-3.5 py-2 grid grid-cols-2 items-center text-left transition-colors ${
                      putSelected
                        ? 'bg-[#ef4444]/20 ring-1 ring-inset ring-[#ef4444]/60'
                        : 'hover:bg-[#ef4444]/[0.08]'
                    }`}
                  >
                    <div className="font-mono tabular-nums">
                      <div className="text-xs sm:text-sm font-semibold text-[#ef4444]">
                        {formatPrice(row.put.premium, asset.price < 1 ? 4 : 2)}
                      </div>
                      <div className="text-[10px] text-[#6e7787] hidden sm:block">
                        B {formatPrice(row.put.bid, asset.price < 1 ? 4 : 2)}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[10px] sm:text-[11px] text-[#8b95a5] tabular-nums leading-tight">
                      <div>Δ {row.put.delta}</div>
                      <div>{row.put.ivPct}%</div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Option Order Ticket */}
        {activeSelection && activeGreeks && (
          <form
            onSubmit={(e) => void handlePlaceOption(e)}
            className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.06]">
              <div>
                <p className={`text-xs font-semibold ${activeSelection.type === 'C' ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                  {activeSelection.type === 'C' ? 'CALL OPTION (CE)' : 'PUT OPTION (PE)'} · {formatExpiryDisplay(expiry)}
                </p>
                <h3 className="font-mono text-base font-semibold text-white mt-0.5">
                  {contractSymbol}
                </h3>
              </div>
              <div className="text-right font-mono tabular-nums">
                <p className="text-[11px] text-[#6e7787]">Mark Prem.</p>
                <p className="text-sm font-semibold text-white">
                  {formatPrice(markPremium, asset.price < 1 ? 4 : 2)}
                </p>
              </div>
            </div>

            {/* Buy / Sell Option */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0e11] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`min-h-[46px] rounded-lg text-sm font-semibold transition-colors ${
                  side === 'BUY' ? 'bg-[#10b981] text-[#052e16]' : 'text-[#8b95a5] hover:text-white'
                }`}
              >
                Buy Option
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`min-h-[46px] rounded-lg text-sm font-semibold transition-colors ${
                  side === 'SELL' ? 'bg-[#ef4444] text-white' : 'text-[#8b95a5] hover:text-white'
                }`}
              >
                Sell Option
              </button>
            </div>

            {/* Market / Limit */}
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div className="flex items-center gap-4">
                {(['MARKET', 'LIMIT'] as OrderType[]).map((ot) => (
                  <button
                    key={ot}
                    type="button"
                    onClick={() => {
                      setOrderType(ot);
                      if (ot === 'LIMIT' && !limitPriceInput) {
                        setLimitPriceInput(String(markPremium));
                      }
                    }}
                    className={`text-sm font-medium pb-1 border-b-2 transition-colors ${
                      orderType === ot
                        ? 'text-white border-[#10b981]'
                        : 'text-[#6e7787] border-transparent hover:text-[#cbd5e1]'
                    }`}
                  >
                    {ot === 'MARKET' ? 'Market' : 'Limit'}
                  </button>
                ))}
              </div>
              <span className="font-mono text-xs text-[#9aa4b2] tabular-nums">
                {profile ? `Avail: ${formatINR(profile.balance)}` : 'Login to trade'}
              </span>
            </div>

            {orderType === 'LIMIT' && (
              <div className="space-y-1.5">
                <label className="text-xs text-[#9aa4b2] block">Limit Premium</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
                />
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs text-[#9aa4b2] block">Margin (INR)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-[#6e7787]">₹</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={marginInput}
                  onChange={(e) => setMarginInput(e.target.value)}
                  className="w-full min-h-[48px] pl-9 pr-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setMarginInput(String(round2(((profile?.balance ?? 0) * pct) / 100)))}
                    className="min-h-[38px] rounded-lg bg-[#181d25] border border-white/[0.06] font-mono text-xs text-[#9aa4b2] hover:text-white"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-[#9aa4b2]">Leverage</span>
                <span className="font-mono font-semibold text-white">{leverage}x</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {OPTION_LEVERAGE.map((lev) => (
                  <button
                    key={lev}
                    type="button"
                    onClick={() => setLeverage(lev)}
                    className={`min-h-[38px] rounded-lg font-mono text-xs font-medium border ${
                      leverage === lev
                        ? 'bg-[#1f2631] border-white/30 text-white'
                        : 'bg-[#0b0e11] border-white/[0.06] text-[#8b95a5] hover:text-white'
                    }`}
                  >
                    {lev}x
                  </button>
                ))}
              </div>
            </div>

            {/* Option Greeks & Summary */}
            <div className="grid grid-cols-3 gap-2 py-3 border-y border-white/[0.06] text-center font-mono text-xs tabular-nums">
              <div>
                <p className="text-[10px] text-[#6e7787] font-sans">Delta (Δ)</p>
                <p className="text-white mt-0.5">{activeGreeks.delta}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#6e7787] font-sans">IV</p>
                <p className="text-white mt-0.5">{activeGreeks.ivPct}%</p>
              </div>
              <div>
                <p className="text-[10px] text-[#6e7787] font-sans">Theta (Θ)</p>
                <p className="text-[#ef4444] mt-0.5">{activeGreeks.theta}</p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Contracts (Est.)</span>
                <span className="text-white">{estContracts.toFixed(3)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Breakeven</span>
                <span className="text-[#f97316]">{formatPrice(breakeven, asset.decimals)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Position Value</span>
                <span className="text-white">{formatINR(notional)}</span>
              </div>
            </div>

            {feedback && (
              <div
                className={`rounded-xl px-4 py-3 text-xs border ${
                  feedback.kind === 'success'
                    ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
                    : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (profile !== null && profile.accountStatus !== 'ACTIVE')}
              className={`w-full min-h-[52px] rounded-xl font-semibold text-sm transition-all active:scale-[0.99] disabled:opacity-50 ${
                !profile
                  ? 'bg-[#ff6600] text-white hover:bg-[#ff7a1f]'
                  : side === 'BUY'
                  ? 'bg-[#10b981] text-[#052e16] hover:bg-[#0ea572]'
                  : 'bg-[#ef4444] text-white hover:bg-[#dc2626]'
              }`}
            >
              {!profile
                ? 'Login to Place Option'
                : submitting
                ? 'Placing Option…'
                : `${side === 'BUY' ? 'Buy' : 'Sell'} ${activeSelection.type === 'C' ? 'Call' : 'Put'} ${formatStrikeShort(activeSelection.row.strike)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
