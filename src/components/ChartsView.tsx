import React from 'react';
import { Search, TrendingDown, TrendingUp } from 'lucide-react';
import { formatPrice } from '../lib/markets';
import type { MarketAsset } from '../types';
import { PriceChart } from './PriceChart';

interface Props {
  markets: MarketAsset[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onOpenSearch: () => void;
  onTrade: (symbol: string, mode: 'futures' | 'options') => void;
}

export const ChartsView: React.FC<Props> = ({
  markets,
  selectedSymbol,
  onSelectSymbol,
  onOpenSearch,
  onTrade,
}) => {
  const asset = markets.find((m) => m.symbol === selectedSymbol) ?? markets[0];
  const up = asset.changePct24h >= 0;
  const prefix = asset.currency === 'INR' ? '₹' : '$';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-white tracking-tight">{asset.symbol}</h1>
            <span
              className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                up ? 'text-[#00c076]' : 'text-[#e5484d]'
              }`}
            >
              {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {up ? '+' : ''}
              {asset.changePct24h.toFixed(2)}%
            </span>
          </div>
          <p className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
            {prefix}
            {formatPrice(asset.price, asset.decimals)}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="min-h-[44px] px-4 rounded-xl bg-[#181b21] border border-white/[0.1] hover:border-[#ff6600]/60 text-xs font-medium text-[#cbd5e1] flex items-center gap-2 transition-colors"
        >
          <Search className="w-4 h-4 text-[#ff7a1f]" />
          <span>Switch Symbol</span>
        </button>
      </div>

      {/* Quick Symbol Strip */}
      <div className="flex gap-2 overflow-x-auto terminal-scroll pb-1">
        {markets.slice(0, 12).map((m) => (
          <button
            key={m.symbol}
            type="button"
            onClick={() => onSelectSymbol(m.symbol)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
              m.symbol === asset.symbol
                ? 'bg-[#ff6600]/15 border-[#ff6600] text-[#ff7a1f]'
                : 'bg-[#181b21] border-white/[0.08] text-[#9aa4b2] hover:text-white'
            }`}
          >
            {m.symbol}
          </button>
        ))}
      </div>

      <PriceChart asset={asset} height={380} />

      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onTrade(asset.symbol, 'futures')}
          className="min-h-[48px] rounded-xl bg-[#00c076] hover:bg-[#05a86a] text-[#052e16] font-bold text-sm transition-colors"
        >
          Buy / Long
        </button>
        <button
          type="button"
          onClick={() => onTrade(asset.symbol, 'futures')}
          className="min-h-[48px] rounded-xl bg-[#e5484d] hover:bg-[#cf3c41] text-white font-bold text-sm transition-colors"
        >
          Sell / Short
        </button>
        <button
          type="button"
          onClick={() => onTrade(asset.symbol, 'options')}
          className="min-h-[48px] rounded-xl bg-[#ff6600] hover:bg-[#ff7a1f] text-white font-bold text-sm transition-colors"
        >
          Options
        </button>
      </div>
    </div>
  );
};
