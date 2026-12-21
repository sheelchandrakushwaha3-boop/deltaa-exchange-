import React, { useMemo, useState } from 'react';
import { XCircle } from 'lucide-react';
import { cancelLimitOrder, closePosition } from '../lib/firestoreService';
import {
  computePositionMetrics,
  formatINR,
  formatPrice,
  formatSignedINR,
} from '../lib/markets';
import { parseOptionSymbol, resolveMarkPrice } from '../lib/optionsPricing';
import type { MarketAsset, Order, Position, TradeHistory } from '../types';

interface Props {
  markets: MarketAsset[];
  positions: Position[];
  orders: Order[];
  trades: TradeHistory[];
  actorUid: string;
  isAdminAction?: boolean;
  compact?: boolean;
  onFeedback?: (msg: string, kind: 'success' | 'error') => void;
}

export const PositionsHistoryView: React.FC<Props> = ({
  markets,
  positions,
  orders,
  trades,
  actorUid,
  isAdminAction = false,
  compact = false,
  onFeedback,
}) => {
  const [subTab, setSubTab] = useState<'positions' | 'orders' | 'history'>('positions');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localMsg, setLocalMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  const marketMap = useMemo(() => {
    const map = new Map<string, MarketAsset>();
    markets.forEach((m) => map.set(m.symbol, m));
    return map;
  }, [markets]);

  const openPositions = useMemo(() => positions.filter((p) => p.status === 'OPEN'), [positions]);
  const openOrders = useMemo(() => orders.filter((o) => o.status === 'OPEN'), [orders]);

  const totalUnrealizedPnl = useMemo(() => {
    return openPositions.reduce((sum, p) => sum + computePositionMetrics(p, markets).pnl, 0);
  }, [openPositions, markets]);

  const notify = (text: string, kind: 'success' | 'error') => {
    setLocalMsg({ text, kind });
    onFeedback?.(text, kind);
    window.setTimeout(() => setLocalMsg(null), 4000);
  };

  const handleClose = async (pos: Position) => {
    const mark = resolveMarkPrice(pos.symbol, markets, pos.entryPrice);
    setBusyId(pos.id);
    try {
      const pnl = await closePosition({
        positionId: pos.id,
        closePrice: mark,
        executedBy: isAdminAction ? 'ADMIN' : 'CLIENT',
        actorUid,
      });
      notify(`Closed ${pos.side} ${pos.symbol} · PnL ${formatSignedINR(pnl)}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to close position.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (order: Order) => {
    setBusyId(order.id);
    try {
      await cancelLimitOrder({
        orderId: order.id,
        actorUid,
        byAdmin: isAdminAction,
      });
      notify(`Cancelled limit ${order.side} ${order.symbol} · Margin refunded`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to cancel order.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const formatTime = (ts?: { toDate?: () => Date }) => {
    if (!ts || typeof ts.toDate !== 'function') return 'Just now';
    const d = ts.toDate();
    return d.toLocaleString('en-IN', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">Positions &amp; History</h1>
            <p className="text-sm text-[#9aa4b2] mt-1">
              Track live leveraged exposure, pending limit orders, and executed trades.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-[#6e7787]">Unrealized PnL</p>
            <p
              className={`font-mono text-xl font-semibold tabular-nums ${
                totalUnrealizedPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'
              }`}
            >
              {formatSignedINR(totalUnrealizedPnl)}
            </p>
          </div>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12161c] border border-white/[0.08] overflow-x-auto">
        <button
          onClick={() => setSubTab('positions')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'positions' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Open Positions ({openPositions.length})
        </button>
        <button
          onClick={() => setSubTab('orders')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'orders' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Open Orders ({openOrders.length})
        </button>
        <button
          onClick={() => setSubTab('history')}
          className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'history' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
          }`}
        >
          Trade History ({trades.length})
        </button>
      </div>

      {localMsg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs border ${
            localMsg.kind === 'success'
              ? 'bg-[#10b981]/10 border-[#10b981]/30 text-[#6ee7b7]'
              : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#fca5a5]'
          }`}
        >
          {localMsg.text}
        </div>
      )}

      {/* Content */}
      <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
        {subTab === 'positions' && (
          openPositions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#8b95a5]">
              No open positions right now. Place a market order to start trading.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {openPositions.map((pos) => {
                const asset = marketMap.get(pos.symbol);
                const parsedOpt = parseOptionSymbol(pos.symbol);
                const dec = asset?.decimals ?? (pos.entryPrice < 1 ? 4 : 2);
                const { markPrice: mark, pnl, roePct, liqPrice } = computePositionMetrics(pos, markets);
                const isProfit = pnl >= 0;
                const isBuy = pos.side === 'BUY';

                return (
                  <div key={pos.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-semibold text-xs ${isBuy ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                            {parsedOpt
                              ? `${pos.side} ${parsedOpt.type === 'C' ? 'CALL' : 'PUT'}`
                              : pos.side === 'BUY'
                              ? 'LONG · BUY'
                              : 'SHORT · SELL'}
                          </span>
                          <span className="font-semibold text-white text-base">{pos.symbol}</span>
                          <span className="font-mono text-xs text-[#9aa4b2]">{pos.leverage}x</span>
                        </div>
                        <p className="text-xs text-[#6e7787] mt-0.5">
                          Margin {formatINR(pos.margin)} · Qty {pos.quantity}
                          {parsedOpt ? ` · ${parsedOpt.expiry} Option` : ''}
                          {pos.placedBy === 'ADMIN' ? ' · Placed by Admin' : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className={`font-mono text-base font-semibold tabular-nums ${isProfit ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          {formatSignedINR(pnl)}
                        </p>
                        <p className={`font-mono text-xs tabular-nums ${isProfit ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          {isProfit ? '+' : ''}{roePct.toFixed(2)}% ROE
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.06] text-xs">
                      <div>
                        <p className="text-[#6e7787]">Entry</p>
                        <p className="font-mono text-white tabular-nums mt-0.5">{formatPrice(pos.entryPrice, dec)}</p>
                      </div>
                      <div>
                        <p className="text-[#6e7787]">Mark</p>
                        <p className="font-mono text-white tabular-nums mt-0.5">{formatPrice(mark, dec)}</p>
                      </div>
                      <div>
                        <p className="text-[#6e7787]">Est. Liq.</p>
                        <p className="font-mono text-[#f59e0b] tabular-nums mt-0.5">{formatPrice(liqPrice, dec)}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => void handleClose(pos)}
                      disabled={busyId === pos.id}
                      className="w-full min-h-[44px] rounded-xl bg-[#181d25] border border-white/10 text-sm font-medium text-white hover:bg-[#ef4444]/15 hover:border-[#ef4444]/40 hover:text-[#fca5a5] transition-colors disabled:opacity-50"
                    >
                      {busyId === pos.id ? 'Closing Position…' : `Close Position @ ${formatPrice(mark, dec)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}

        {subTab === 'orders' && (
          openOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#8b95a5]">
              No pending limit orders.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {openOrders.map((order) => {
                const asset = marketMap.get(order.symbol);
                const dec = asset?.decimals ?? 2;
                const isBuy = order.side === 'BUY';

                return (
                  <div key={order.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-semibold text-xs ${isBuy ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          LIMIT {order.side}
                        </span>
                        <span className="font-semibold text-white text-base">{order.symbol}</span>
                        <span className="font-mono text-xs text-[#9aa4b2]">{order.leverage}x</span>
                      </div>
                      <p className="text-xs text-[#8b95a5] font-mono tabular-nums">
                        Trigger {formatPrice(order.limitPrice, dec)} · Margin {formatINR(order.margin)} · Qty {order.quantity}
                      </p>
                      <p className="text-[11px] text-[#6e7787]">
                        {formatTime(order.createdAt)}{order.placedBy === 'ADMIN' ? ' · Placed by Admin' : ''}
                      </p>
                    </div>

                    <button
                      onClick={() => void handleCancel(order)}
                      disabled={busyId === order.id}
                      className="min-h-[44px] px-4 rounded-xl bg-[#181d25] border border-white/10 text-xs font-medium text-[#fca5a5] hover:bg-[#ef4444]/15 hover:border-[#ef4444]/40 transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      {busyId === order.id ? 'Cancelling…' : 'Cancel Order'}
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}

        {subTab === 'history' && (
          trades.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#8b95a5]">
              No executed trades yet. Every BUY and SELL execution will appear here.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {trades.map((trade) => {
                const isBuy = trade.side === 'BUY';
                const dec = marketMap.get(trade.symbol)?.decimals ?? 2;
                const isClose = trade.action === 'CLOSE';

                return (
                  <div key={trade.id} className="p-4 sm:p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-semibold text-xs ${isBuy ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          {trade.side}
                        </span>
                        <span className="text-xs text-[#9aa4b2]">· {trade.action}</span>
                        <span className="font-semibold text-white text-sm">{trade.symbol}</span>
                        <span className="font-mono text-xs text-[#6e7787]">{trade.leverage}x</span>
                      </div>
                      <p className="text-xs text-[#8b95a5] font-mono tabular-nums">
                        {trade.orderType} @ {formatPrice(trade.price, dec)} · Margin {formatINR(trade.margin)}
                      </p>
                      <p className="text-[11px] text-[#6e7787]">
                        {formatTime(trade.createdAt)} · Executed by {trade.executedBy === 'ADMIN' ? 'Admin' : 'Client'}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      {isClose ? (
                        <>
                          <p className={`font-mono text-sm font-semibold tabular-nums ${trade.pnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                            {formatSignedINR(trade.pnl)}
                          </p>
                          <p className="text-[11px] text-[#6e7787]">Realized PnL</p>
                        </>
                      ) : (
                        <>
                          <p className="font-mono text-sm text-white tabular-nums">
                            {formatINR(trade.notional, 0)}
                          </p>
                          <p className="text-[11px] text-[#6e7787]">Notional</p>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    </div>
  );
};
