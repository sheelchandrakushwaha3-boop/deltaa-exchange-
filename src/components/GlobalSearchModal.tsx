import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Search, TrendingDown, TrendingUp, X } from 'lucide-react';
import { searchAllLiveMarkets } from '../lib/globalSearch';
import { formatPrice } from '../lib/markets';
import type { MarketAsset, MarketCategory } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  markets: MarketAsset[];
  onPickAsset: (asset: MarketAsset, openMode?: 'futures' | 'options') => void;
}

const FILTER_TABS: Array<'All' | MarketCategory> = [
  'All',
  'Crypto',
  'US Stocks',
  'Indices',
  'Equities',
  'Commodities',
];

const QUICK_SUGGESTIONS = ['BTC', 'AAPL', 'TSLA', 'NVDA', 'S&P 500', 'NASDAQ', 'PEPE', 'NIFTY', 'SENSEX', 'GOLD'];

export const GlobalSearchModal: React.FC<Props> = ({ isOpen, onClose, markets, onPickAsset }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | MarketCategory>('All');
  const [results, setResults] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const list = await searchAllLiveMarkets(query, markets);
        if (active) setResults(list);
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim() ? 220 : 40);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, markets]);

  const filtered = useMemo(() => {
    if (category === 'All') return results;
    return results.filter((r) => r.category === category);
  }, [results, category]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center p-0 sm:p-4 sm:pt-12"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:h-auto sm:max-h-[82vh] sm:max-w-2xl bg-[#0f1318] sm:border border-white/15 sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl pt-safe pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Header */}
        <div className="p-4 border-b border-white/[0.08] space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8b95a5] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any US stock, index, or coin (e.g. AAPL, TSLA, SPX, PEPE)"
                className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-[#181d25] border border-white/10 text-sm text-white placeholder:text-[#6e7787] focus:outline-none focus:border-[#10b981]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#8b95a5] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-3.5 rounded-xl text-sm font-medium text-[#9aa4b2] hover:text-white hover:bg-white/[0.05] shrink-0"
            >
              Close
            </button>
          </div>

          {/* Quick Chips */}
          {!query && (
            <div className="flex items-center gap-1.5 overflow-x-auto terminal-scroll pb-0.5">
              {QUICK_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setQuery(s)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#181d25] border border-white/[0.06] text-[11px] font-medium text-[#cbd5e1] hover:border-[#10b981]/50 hover:text-white whitespace-nowrap shrink-0"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Category Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto terminal-scroll">
            {FILTER_TABS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  category === cat
                    ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981]'
                    : 'bg-transparent border-white/[0.06] text-[#8b95a5] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Live Search Results */}
        <div className="flex-1 overflow-y-auto terminal-scroll divide-y divide-white/[0.06]">
          {loading && results.length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#9aa4b2]">
              <Loader2 className="w-4 h-4 animate-spin text-[#10b981]" />
              <span>Fetching live rates…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 px-6 text-center text-sm text-[#8b95a5]">
              No matching US stock, index, or coin found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((asset) => {
              const up = asset.changePct24h >= 0;
              return (
                <div
                  key={`${asset.symbol}-${asset.yahooSymbol || 'bin'}`}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onPickAsset(asset, 'futures');
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 min-h-[48px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">{asset.symbol}</span>
                        <span className="text-[11px] text-[#6e7787] shrink-0">· {asset.category}</span>
                      </div>
                      <p className="text-xs text-[#8b95a5] truncate mt-0.5">{asset.name}</p>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-sm font-semibold text-white">
                        {asset.currency === 'INR' ? '₹' : '$'}
                        {formatPrice(asset.price, asset.decimals)}
                      </div>
                      <div
                        className={`text-[11px] inline-flex items-center gap-0.5 ${
                          up ? 'text-[#10b981]' : 'text-[#ef4444]'
                        }`}
                      >
                        {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {up ? '+' : ''}
                        {asset.changePct24h.toFixed(2)}%
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onPickAsset(asset, 'options');
                      onClose();
                    }}
                    className="min-h-[38px] px-2.5 rounded-lg bg-[#f97316]/15 border border-[#f97316]/40 text-[#fb923c] text-[11px] font-semibold hover:bg-[#f97316]/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    Options
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
