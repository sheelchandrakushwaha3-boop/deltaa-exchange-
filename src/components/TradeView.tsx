import React, { useMemo, useState } from 'react';
import { ChevronDown, TrendingDown, TrendingUp } from 'lucide-react';
import { placeTradeOrder } from '../lib/firestoreService';
import { formatINR, formatPrice, round2 } from '../lib/markets';
import { OptionsChainView } from './OptionsChainView';
import { PriceChart } from './PriceChart';
import { PositionsHistoryView } from './PositionsHistoryView';
import type { MarketAsset, Order, OrderSide, OrderType, Position, TradeHistory, UserProfile } from '../types';

interface Props {
  markets: MarketAsset[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  profile: UserProfile | null;
  positions: Position[];
  orders: Order[];
  trades: TradeHistory[];
  tradeMode: 'futures' | 'options';
  onTradeModeChange: (mode: 'futures' | 'options') => void;
  onOpenSearch: () => void;
  onRequireLogin?: () => void;
}

const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20, 25, 50, 100];

export const TradeView: React.FC<Props> = ({
  markets,
  selectedSymbol,
  onSelectSymbol,
  profile,
  positions,
  orders,
  trades,
  tradeMode,
  onTradeModeChange,
  onOpenSearch,
  onRequireLogin,
}) => {
  const asset = useMemo(
    () => markets.find((m) => m.symbol === selectedSymbol) ?? markets[0],
    [markets, selectedSymbol]
  );
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [marginInput, setMarginInput] = useState('1000');
  const [limitPriceInput, setLimitPriceInput] = useState('');
  const [leverage, setLeverage] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const effectiveLeverage = Math.min(leverage, asset.maxLeverage);
  const marginValue = Math.max(0, Number(marginInput) || 0);
  const execPrice =
    orderType === 'MARKET'
      ? asset.price
      : Math.max(0, Number(limitPriceInput) || asset.price);
  const notional = round2(marginValue * effectiveLeverage);
  const estQty = execPrice > 0 ? notional / execPrice : 0;
  const estLiq =
    side === 'BUY'
      ? Math.max(0.0001, execPrice * (1 - 0.9 / effectiveLeverage))
      : execPrice * (1 + 0.9 / effectiveLeverage);

  const up = asset.changePct24h >= 0;

  const setPercentMargin = (pct: number) => {
    const val = round2(((profile?.balance ?? 0) * pct) / 100);
    setMarginInput(val > 0 ? String(val) : '0');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setFeedback({ text: 'Insufficient wallet balance. Add funds to place this trade.', kind: 'error' });
      return;
    }
    if (orderType === 'LIMIT' && (!limitPriceInput || Number(limitPriceInput) <= 0)) {
      setFeedback({ text: 'Enter a valid limit trigger price.', kind: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeTradeOrder({
        targetUid: profile.uid,
        symbol: asset.symbol,
        side,
        orderType,
        margin: marginValue,
        leverage: effectiveLeverage,
        execPrice,
        placedBy: 'CLIENT',
        actorUid: profile.uid,
      });
      setFeedback({
        text:
          result.kind === 'POSITION'
            ? `Executed ${side} ${asset.symbol} (${effectiveLeverage}x) @ ${formatPrice(execPrice, asset.decimals)}`
            : `Limit ${side} order placed for ${asset.symbol} @ ${formatPrice(execPrice, asset.decimals)}`,
        kind: 'success',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Unable to execute trade.',
        kind: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Instrument Selector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setShowSymbolPicker((v) => !v)}
              className="min-h-[48px] flex items-center gap-3 rounded-xl bg-[#12161c] border border-white/[0.08] px-4 hover:border-white/20 transition-colors"
            >
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-white">{asset.symbol}</span>
                  <span className="text-[11px] font-mono text-[#6e7787]">{asset.maxLeverage}x</span>
                </div>
                <p className="text-[11px] text-[#8b95a5]">{asset.name}</p>
              </div>
              <ChevronDown className="w-4 h-4 text-[#8b95a5]" />
            </button>

            {showSymbolPicker && (
              <div className="absolute left-0 top-[56px] z-30 w-72 max-h-80 overflow-y-auto terminal-scroll rounded-xl bg-[#151a22] border border-white/15 shadow-2xl divide-y divide-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    setShowSymbolPicker(false);
                    onOpenSearch();
                  }}
                  className="w-full min-h-[46px] px-4 py-2.5 text-left text-xs font-semibold text-[#10b981] bg-[#10b981]/[0.07] hover:bg-[#10b981]/[0.14] transition-colors"
                >
                  Search all US stocks, indices &amp; coins…
                </button>
                {markets.map((m) => (
                  <button
                    key={m.symbol}
                    onClick={() => {
                      onSelectSymbol(m.symbol);
                      setLimitPriceInput(String(m.price));
                      setShowSymbolPicker(false);
                    }}
                    className={`w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between text-left hover:bg-white/[0.04] transition-colors ${
                      m.symbol === asset.symbol ? 'bg-[#10b981]/10' : ''
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{m.symbol}</div>
                      <div className="text-[11px] text-[#8b95a5]">{m.category}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs text-white">{formatPrice(m.price, m.decimals)}</div>
                      <div className={`text-[11px] ${m.changePct24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                        {m.changePct24h >= 0 ? '+' : ''}{m.changePct24h.toFixed(2)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Futures / Options Mode Toggle */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12161c] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => onTradeModeChange('futures')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tradeMode === 'futures' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
              }`}
            >
              Futures
            </button>
            <button
              type="button"
              onClick={() => onTradeModeChange('options')}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tradeMode === 'options' ? 'bg-[#f97316] text-[#0b0e11]' : 'text-[#8b95a5] hover:text-white'
              }`}
            >
              Options
            </button>
          </div>
        </div>

        <div className="flex items-center gap-5 sm:gap-7 flex-wrap">
          <div>
            <p className={`font-mono text-2xl font-semibold tabular-nums ${up ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
              {formatPrice(asset.price, asset.decimals)}
            </p>
            <p className={`text-xs font-mono tabular-nums flex items-center gap-1 ${up ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
              {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {up ? '+' : ''}{asset.changePct24h.toFixed(2)}% (24h)
            </p>
          </div>

          <div className="hidden sm:block">
            <p className="text-[11px] text-[#6e7787]">24h High</p>
            <p className="font-mono text-sm text-white tabular-nums">{formatPrice(asset.high24h, asset.decimals)}</p>
          </div>
          <div className="hidden sm:block">
            <p className="text-[11px] text-[#6e7787]">24h Low</p>
            <p className="font-mono text-sm text-white tabular-nums">{formatPrice(asset.low24h, asset.decimals)}</p>
          </div>
          <div className="hidden sm:block">
            <p className="text-[11px] text-[#6e7787]">Volume</p>
            <p className="font-mono text-sm text-white tabular-nums">{asset.volumeLabel}</p>
          </div>
        </div>
      </div>

      {/* FUTURES MODE */}
      {tradeMode === 'futures' ? (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            <PriceChart asset={asset} height={310} />
            {profile && (
              <div className="hidden xl:block">
                <PositionsHistoryView
                  markets={markets}
                  positions={positions}
                  orders={orders}
                  trades={trades}
                  actorUid={profile.uid}
                  compact
                />
              </div>
            )}
          </div>

          {/* Futures Order Ticket */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-[#12161c] border border-white/[0.08] rounded-2xl p-5 space-y-5"
          >
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0b0e11] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSide('BUY')}
                className={`min-h-[46px] rounded-lg text-sm font-semibold transition-colors ${
                  side === 'BUY'
                    ? 'bg-[#10b981] text-[#052e16]'
                    : 'text-[#8b95a5] hover:text-white'
                }`}
              >
                Buy · Long
              </button>
              <button
                type="button"
                onClick={() => setSide('SELL')}
                className={`min-h-[46px] rounded-lg text-sm font-semibold transition-colors ${
                  side === 'SELL'
                    ? 'bg-[#ef4444] text-white'
                    : 'text-[#8b95a5] hover:text-white'
                }`}
              >
                Sell · Short
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <div className="flex items-center gap-4">
                {(['MARKET', 'LIMIT'] as OrderType[]).map((ot) => (
                  <button
                    key={ot}
                    type="button"
                    onClick={() => {
                      setOrderType(ot);
                      if (ot === 'LIMIT' && !limitPriceInput) {
                        setLimitPriceInput(String(asset.price));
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
              <span className="text-xs text-[#9aa4b2] font-mono tabular-nums">
                {profile ? `Avail: ${formatINR(profile.balance)}` : 'Login to trade'}
              </span>
            </div>

            {orderType === 'LIMIT' && (
              <div className="space-y-1.5">
                <label className="text-xs text-[#9aa4b2] block">Limit Price</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  placeholder={String(asset.price)}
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
                  placeholder="1000"
                  className="w-full min-h-[48px] pl-9 pr-4 rounded-xl bg-[#0b0e11] border border-white/10 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#10b981]"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setPercentMargin(pct)}
                    className="min-h-[38px] rounded-lg bg-[#181d25] border border-white/[0.06] font-mono text-xs text-[#9aa4b2] hover:text-white hover:border-white/20 transition-colors"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9aa4b2]">Leverage</span>
                <span className="font-mono font-semibold text-white">{effectiveLeverage}x</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {LEVERAGE_OPTIONS.filter((l) => l <= asset.maxLeverage).map((lev) => (
                  <button
                    key={lev}
                    type="button"
                    onClick={() => setLeverage(lev)}
                    className={`min-h-[38px] rounded-lg font-mono text-xs font-medium transition-colors border ${
                      effectiveLeverage === lev
                        ? 'bg-[#1f2631] border-white/30 text-white'
                        : 'bg-[#0b0e11] border-white/[0.06] text-[#8b95a5] hover:text-white'
                    }`}
                  >
                    {lev}x
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/[0.06] text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Position Value</span>
                <span className="text-white">{formatINR(notional)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Order Quantity</span>
                <span className="text-white">{estQty.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6e7787] font-sans">Est. Liquidation</span>
                <span className="text-[#f59e0b]">{formatPrice(estLiq, asset.decimals)}</span>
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
                ? 'Login with Mobile & Mail to Trade'
                : submitting
                ? 'Submitting Order…'
                : `${orderType === 'MARKET' ? '' : 'Place Limit '}${side === 'BUY' ? 'Buy / Long' : 'Sell / Short'} ${asset.symbol}`}
            </button>
          </form>
        </div>
      ) : (
        /* OPTIONS MODE */
        <OptionsChainView asset={asset} profile={profile} onRequireLogin={onRequireLogin} />
      )}

      {/* Mobile / Tablet Positions below ticket */}
      {profile && (
        <div className={tradeMode === 'futures' ? 'xl:hidden' : ''}>
          <PositionsHistoryView
            markets={markets}
            positions={positions}
            orders={orders}
            trades={trades}
            actorUid={profile.uid}
            compact
          />
        </div>
      )}
    </div>
  );
};
