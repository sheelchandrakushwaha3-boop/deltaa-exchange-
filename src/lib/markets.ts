import type { CandlePoint, MarketAsset, OrderSide, Position } from '../types';
import { resolveMarkPrice } from './optionsPricing';

export const CRYPTO_LIVE_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'BNBUSDT',
  'XRPUSDT',
  'DOGEUSDT',
  'AVAXUSDT',
  'ADAUSDT',
  'LINKUSDT',
  'DOTUSDT',
] as const;

export const INITIAL_MARKETS: MarketAsset[] = [
  {
    symbol: 'BTCUSDT',
    name: 'Bitcoin Perpetual',
    category: 'Crypto',
    price: 89425.5,
    open24h: 87310.0,
    high24h: 90180.0,
    low24h: 86940.0,
    changePct24h: 2.42,
    volumeLabel: '4.2B',
    decimals: 2,
    maxLeverage: 100,
    sparkline: [87310, 87580, 87420, 87890, 88150, 87940, 88460, 88890, 88720, 89110, 89350, 89425.5],
  },
  {
    symbol: 'ETHUSDT',
    name: 'Ethereum Perpetual',
    category: 'Crypto',
    price: 3142.8,
    open24h: 3198.4,
    high24h: 3224.0,
    low24h: 3102.5,
    changePct24h: -1.74,
    volumeLabel: '2.1B',
    decimals: 2,
    maxLeverage: 100,
    sparkline: [3198, 3212, 3190, 3176, 3182, 3164, 3150, 3161, 3138, 3122, 3135, 3142.8],
  },
  {
    symbol: 'SOLUSDT',
    name: 'Solana Perpetual',
    category: 'Crypto',
    price: 196.45,
    open24h: 185.1,
    high24h: 199.8,
    low24h: 183.9,
    changePct24h: 6.13,
    volumeLabel: '980M',
    decimals: 2,
    maxLeverage: 50,
    sparkline: [185.1, 186.4, 188.0, 187.2, 189.9, 191.5, 190.8, 193.2, 194.1, 195.8, 195.2, 196.45],
  },
  {
    symbol: 'BNBUSDT',
    name: 'BNB Perpetual',
    category: 'Crypto',
    price: 684.2,
    open24h: 676.8,
    high24h: 691.5,
    low24h: 671.0,
    changePct24h: 1.09,
    volumeLabel: '412M',
    decimals: 2,
    maxLeverage: 50,
    sparkline: [676.8, 678.0, 675.5, 679.2, 681.0, 680.4, 682.1, 683.9, 682.7, 685.1, 683.8, 684.2],
  },
  {
    symbol: 'XRPUSDT',
    name: 'XRP Perpetual',
    category: 'Crypto',
    price: 2.42,
    open24h: 2.31,
    high24h: 2.48,
    low24h: 2.28,
    changePct24h: 4.76,
    volumeLabel: '760M',
    decimals: 4,
    maxLeverage: 50,
    sparkline: [2.31, 2.33, 2.32, 2.35, 2.36, 2.34, 2.37, 2.39, 2.40, 2.38, 2.41, 2.42],
  },
  {
    symbol: 'DOGEUSDT',
    name: 'Dogecoin Perpetual',
    category: 'Crypto',
    price: 0.342,
    open24h: 0.328,
    high24h: 0.351,
    low24h: 0.321,
    changePct24h: 4.27,
    volumeLabel: '540M',
    decimals: 4,
    maxLeverage: 25,
    sparkline: [0.328, 0.33, 0.329, 0.333, 0.335, 0.332, 0.337, 0.339, 0.338, 0.341, 0.340, 0.342],
  },
  {
    symbol: 'AVAXUSDT',
    name: 'Avalanche Perpetual',
    category: 'Crypto',
    price: 41.85,
    open24h: 42.4,
    high24h: 43.1,
    low24h: 40.9,
    changePct24h: -1.3,
    volumeLabel: '290M',
    decimals: 2,
    maxLeverage: 25,
    sparkline: [42.4, 42.6, 42.1, 42.3, 41.9, 41.7, 41.5, 41.9, 41.6, 41.4, 41.7, 41.85],
  },
  {
    symbol: 'ADAUSDT',
    name: 'Cardano Perpetual',
    category: 'Crypto',
    price: 0.914,
    open24h: 0.885,
    high24h: 0.932,
    low24h: 0.876,
    changePct24h: 3.28,
    volumeLabel: '310M',
    decimals: 4,
    maxLeverage: 25,
    sparkline: [0.885, 0.89, 0.888, 0.894, 0.899, 0.897, 0.903, 0.908, 0.906, 0.911, 0.912, 0.914],
  },
  {
    symbol: 'LINKUSDT',
    name: 'Chainlink Perpetual',
    category: 'Crypto',
    price: 23.64,
    open24h: 22.9,
    high24h: 24.05,
    low24h: 22.6,
    changePct24h: 3.23,
    volumeLabel: '260M',
    decimals: 3,
    maxLeverage: 25,
    sparkline: [22.9, 23.0, 22.85, 23.1, 23.22, 23.15, 23.34, 23.48, 23.4, 23.56, 23.61, 23.64],
  },
  {
    symbol: 'DOTUSDT',
    name: 'Polkadot Perpetual',
    category: 'Crypto',
    price: 7.42,
    open24h: 7.58,
    high24h: 7.69,
    low24h: 7.31,
    changePct24h: -2.11,
    volumeLabel: '180M',
    decimals: 3,
    maxLeverage: 25,
    sparkline: [7.58, 7.61, 7.55, 7.52, 7.49, 7.51, 7.46, 7.44, 7.48, 7.41, 7.40, 7.42],
  },
  {
    symbol: 'NIFTY50',
    yahooSymbol: '^NSEI',
    currency: 'INR',
    name: 'NIFTY 50 Index',
    category: 'Indices',
    price: 24862.4,
    open24h: 24610.0,
    high24h: 24910.0,
    low24h: 24575.0,
    changePct24h: 1.03,
    volumeLabel: '1.8B',
    decimals: 2,
    maxLeverage: 20,
    sparkline: [24610, 24645, 24620, 24680, 24715, 24740, 24722, 24790, 24810, 24845, 24830, 24862.4],
  },
  {
    symbol: 'BANKNIFTY',
    yahooSymbol: '^NSEBANK',
    currency: 'INR',
    name: 'Bank NIFTY Futures',
    category: 'Indices',
    price: 53184.75,
    open24h: 53520.0,
    high24h: 53640.0,
    low24h: 52980.0,
    changePct24h: -0.63,
    volumeLabel: '1.1B',
    decimals: 2,
    maxLeverage: 20,
    sparkline: [53520, 53480, 53540, 53410, 53320, 53380, 53260, 53190, 53240, 53150, 53172, 53184.75],
  },
  {
    symbol: 'RELIANCE',
    yahooSymbol: 'RELIANCE.NS',
    currency: 'INR',
    name: 'Reliance Industries',
    category: 'Equities',
    price: 2948.6,
    open24h: 2912.0,
    high24h: 2964.0,
    low24h: 2904.5,
    changePct24h: 1.26,
    volumeLabel: '640M',
    decimals: 2,
    maxLeverage: 10,
    sparkline: [2912, 2918, 2915, 2926, 2931, 2928, 2938, 2944, 2939, 2946, 2951, 2948.6],
  },
  {
    symbol: 'XAUUSD',
    yahooSymbol: 'GC=F',
    currency: 'USD',
    name: 'Gold Spot (oz)',
    category: 'Commodities',
    price: 2684.35,
    open24h: 2662.1,
    high24h: 2691.0,
    low24h: 2658.4,
    changePct24h: 0.84,
    volumeLabel: '1.5B',
    decimals: 2,
    maxLeverage: 25,
    sparkline: [2662, 2665, 2664, 2668, 2672, 2670, 2675, 2678, 2676, 2681, 2683, 2684.35],
  },
];

export function formatVolumeCompact(quoteVol: number): string {
  if (!Number.isFinite(quoteVol) || quoteVol <= 0) return '—';
  if (quoteVol >= 1e9) return `${(quoteVol / 1e9).toFixed(2)}B`;
  if (quoteVol >= 1e6) return `${(quoteVol / 1e6).toFixed(0)}M`;
  if (quoteVol >= 1e3) return `${(quoteVol / 1e3).toFixed(0)}K`;
  return quoteVol.toFixed(0);
}

/**
 * Fallback micro-tick updater for non-crypto markets or when live WebSocket is unavailable.
 */
export function tickMarkets(prev: MarketAsset[], liveCryptoActive: boolean): MarketAsset[] {
  return prev.map((asset) => {
    if (liveCryptoActive && asset.category === 'Crypto') {
      return asset;
    }
    const vol = asset.category === 'Crypto' ? 0.0016 : 0.0006;
    const drift = (Math.random() - 0.496) * vol;
    const rawNext = asset.price * (1 + drift);
    const factor = Math.pow(10, asset.decimals);
    const price = Math.max(0.0001, Math.round(rawNext * factor) / factor);
    const high24h = Math.max(asset.high24h, price);
    const low24h = Math.min(asset.low24h, price);
    const changePct24h = Number((((price - asset.open24h) / asset.open24h) * 100).toFixed(2));
    const sparkline = [...asset.sparkline.slice(1), price];
    return { ...asset, price, high24h, low24h, changePct24h, sparkline };
  });
}

export async function fetchBinanceKlines(
  symbol: string,
  timeframe: string,
  limit = 48
): Promise<CandlePoint[] | null> {
  if (!symbol.endsWith('USDT')) return null;
  const intervalMap: Record<string, string> = {
    '1m': '1m',
    '5m': '5m',
    '15m': '15m',
    '1H': '1h',
    '1D': '1d',
  };
  const interval = intervalMap[timeframe] ?? '15m';
  try {
    const res = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
    );
    if (!res.ok) return null;
    const raw = (await res.json()) as Array<[number, string, string, string, string, string]>;
    if (!Array.isArray(raw) || raw.length === 0) return null;
    return raw.map((row) => ({
      time: row[0],
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[5]),
    }));
  } catch {
    return null;
  }
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateCandles(
  symbol: string,
  currentPrice: number,
  timeframe: string,
  count = 48
): CandlePoint[] {
  const stepMsMap: Record<string, number> = {
    '1m': 60_000,
    '5m': 5 * 60_000,
    '15m': 15 * 60_000,
    '1H': 60 * 60_000,
    '1D': 24 * 60 * 60_000,
  };
  const stepMs = stepMsMap[timeframe] ?? 5 * 60_000;
  const volScale =
    timeframe === '1m' ? 0.0022 : timeframe === '5m' ? 0.004 : timeframe === '15m' ? 0.006 : timeframe === '1H' ? 0.01 : 0.018;

  let seed = hashSeed(symbol + timeframe);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const rawPoints: number[] = [currentPrice];
  for (let i = 1; i <= count; i++) {
    const delta = (rand() - 0.5) * volScale * 2;
    rawPoints.unshift(rawPoints[0] / (1 + delta));
  }

  const now = Date.now();
  const candles: CandlePoint[] = [];
  for (let i = 0; i < count; i++) {
    const open = rawPoints[i];
    const close = i === count - 1 ? currentPrice : rawPoints[i + 1];
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickUp = bodyMax * rand() * volScale * 0.55;
    const wickDown = bodyMin * rand() * volScale * 0.55;
    candles.push({
      time: now - (count - 1 - i) * stepMs,
      open,
      high: bodyMax + wickUp,
      low: Math.max(0.0001, bodyMin - wickDown),
      close,
      volume: Math.round(40 + rand() * 180),
    });
  }
  return candles;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatINR(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatPrice(price: number, decimals = 2): string {
  const safe = Number.isFinite(price) ? price : 0;
  const effectiveDec = safe > 0 && safe < 1 ? Math.max(decimals, 4) : decimals;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: effectiveDec,
    maximumFractionDigits: effectiveDec,
  }).format(safe);
}

export function formatSignedINR(value: number): string {
  const prefix = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${prefix}${formatINR(Math.abs(value))}`;
}

export function computeUnrealizedPnl(
  side: OrderSide,
  entryPrice: number,
  markPrice: number,
  quantity: number
): number {
  if (!entryPrice || !markPrice || !quantity) return 0;
  const diff = side === 'BUY' ? markPrice - entryPrice : entryPrice - markPrice;
  return round2(diff * quantity);
}

export function computePositionMetrics(position: Position, marketsOrPrice: MarketAsset[] | number) {
  const markPrice =
    typeof marketsOrPrice === 'number'
      ? marketsOrPrice
      : resolveMarkPrice(position.symbol, marketsOrPrice, position.entryPrice);
  const pnl = computeUnrealizedPnl(position.side, position.entryPrice, markPrice, position.quantity);
  const roePct = position.margin > 0 ? round2((pnl / position.margin) * 100) : 0;
  const liqPrice =
    position.side === 'BUY'
      ? Math.max(0.0001, position.entryPrice * (1 - 0.9 / position.leverage))
      : position.entryPrice * (1 + 0.9 / position.leverage);
  return { markPrice, pnl, roePct, liqPrice };
}
