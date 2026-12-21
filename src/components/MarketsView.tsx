import React, { useMemo, useState } from 'react';
import { Search, TrendingDown, TrendingUp } from 'lucide-react';
import { formatPrice } from '../lib/markets';
import type { MarketAsset, MarketCategory } from '../types';

interface Props {
  markets: MarketAsset[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onOpenSearch: () => void;
}

const CATEGORIES: Array<'All' | MarketCategory> = ['All', 'Crypto', 'US Stocks', 'Indices', 'Equities', 'Commodities'];

const MiniSparkline: React.FC<{ data: number[]; positive: boolean }> = ({ data, positive }) => {
  const w = 78;
  const h = 28;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(max - min, 0.0001);
  const points = data
    .map((v, i) => {
      const x = (i / Math.max(1, data.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke={positive ? '#10b981' : '#ef4444'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const MarketsView: React.FC<Props> = ({ markets, selectedSymbol, onSelectSymbol, onOpenSearch }) => {
  const [query] = useState('');
  const [category, setCategory] = useState<'All' | MarketCategory>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (!q) return true;
      return m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
    });
  }, [markets, query, category]);

  const gainers = markets.filter((m) => m.changePct24h >= 0).length;
  const losers = markets.length - gainers;

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Markets</h1>
          <p className="text-sm text-[#9aa4b2] mt-1">
            {markets.length} active pairs · {gainers} advancing · {losers} declining
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full sm:w-80 min-h-[48px] px-4 rounded-xl bg-[#12161c] border border-white/[0.1] hover:border-[#10b981]/60 transition-colors flex items-center gap-2.5 text-left text-sm text-[#8b95a5]"
        >
          <Search className="w-4 h-4 text-[#10b981] shrink-0" />
          <span className="truncate">Search US stocks, indices, coins (live)…</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto terminal-scroll pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
              category === cat
                ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]'
                : 'bg-[#12161c] border-white/[0.07] text-[#9aa4b2] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Watchlist Table / Rows */}
      <div className="bg-[#12161c] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="hidden md:grid grid-cols-[1.4fr_120px_1fr_110px_100px] items-center px-5 py-3 text-xs text-[#6e7787] border-b border-white/[0.06]">
          <span>Instrument</span>
          <span className="text-center">Trend</span>
          <span className="text-right">Last Price</span>
          <span className="text-right">24h Change</span>
          <span className="text-right">Max Lev.</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#9aa4b2]">
            No instruments matched &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filtered.map((asset) => {
              const up = asset.changePct24h >= 0;
              const isSelected = asset.symbol === selectedSymbol;
              return (
                <button
                  key={asset.symbol}
                  onClick={() => onSelectSymbol(asset.symbol)}
                  className={`w-full text-left px-4 sm:px-5 py-3.5 min-h-[64px] flex md:grid md:grid-cols-[1.4fr_120px_1fr_110px_100px] items-center justify-between gap-3 transition-colors hover:bg-white/[0.03] ${
                    isSelected ? 'bg-[#10b981]/[0.05]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white text-sm tracking-tight">
                        {asset.symbol}
                      </span>
                      <span className="text-[11px] text-[#6e7787] hidden sm:inline">
                        · {asset.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#8b95a5] truncate mt-0.5">{asset.name}</p>
                  </div>

                  <div className="hidden md:flex justify-center">
                    <MiniSparkline data={asset.sparkline} positive={up} />
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-medium text-white tabular-nums">
                      {formatPrice(asset.price, asset.decimals)}
                    </div>
                    <div className="text-[11px] text-[#6e7787] md:hidden mt-0.5 tabular-nums">
                      Vol {asset.volumeLabel}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`inline-flex items-center justify-end gap-1 font-mono text-xs font-semibold tabular-nums ${
                        up ? 'text-[#10b981]' : 'text-[#ef4444]'
                      }`}
                    >
                      {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                      {up ? '+' : ''}
                      {asset.changePct24h.toFixed(2)}%
                    </span>
                  </div>

                  <div className="hidden md:block text-right font-mono text-xs text-[#9aa4b2] tabular-nums">
                    {asset.maxLeverage}x
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
