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
    price: 45031.32,
    open24h: 47113.0,
    high24h: 47240.0,
    low24h: 44890.0,
    changePct24h: -4.42,
    volumeLabel: '4.2B',
    decimals: 2,
    maxLeverage: 100,
    sparkline: [47113, 46880, 46520, 46290, 46010, 45840, 45690, 45410, 45260, 45120, 45080, 45031.32],
  },
  {
    symbol: 'ETHUSDT',
    name: 'Ethereum Perpetual',
    category: 'Crypto',
    price: 1485.99,
    open24h: 1566.67,
    high24h: 1574.0,
    low24h: 1478.0,
    changePct24h: -5.15,
    volumeLabel: '2.1B',
    decimals: 2,
    maxLeverage: 100,
    sparkline: [1567, 1554, 1546, 1538, 1529, 1521, 1514, 1506, 1499, 1492, 1488, 1485.99],
  },
  {
    symbol: 'SOLUSDT',
    name: 'Solana Perpetual',
    category: 'Crypto',
    price: 57.75,
    open24h: 61.12,
    high24h: 61.4,
    low24h: 57.2,
    changePct24h: -5.51,
    volumeLabel: '980M',
    decimals: 2,
    maxLeverage: 50,
    sparkline: [61.12, 60.8, 60.4, 59.9, 59.6, 59.2, 58.9, 58.5, 58.2, 58.0, 57.9, 57.75],
  },
  {
    symbol: 'BNBUSDT',
    name: 'BNB Perpetual',
    category: 'Crypto',
    price: 439.0,
    open24h: 454.9,
    high24h: 456.2,
    low24h: 436.5,
    changePct24h: -3.5,
    volumeLabel: '412M',
    decimals: 2,
    maxLeverage: 50,
    sparkline: [454.9, 452.1, 450.4, 448.6, 447.2, 445.9, 444.3, 442.8, 441.5, 440.6, 439.8, 439.0],
  },
  {
    symbol: 'XRPUSDT',
    name: 'XRP Perpetual',
    category: 'Crypto',
    price: 0.7548,
    open24h: 0.7972,
    high24h: 0.801,
    low24h: 0.749,
    changePct24h: -5.32,
    volumeLabel: '760M',
    decimals: 4,
    maxLeverage: 50,
    sparkline: [0.797, 0.792, 0.788, 0.783, 0.779, 0.774, 0.769, 0.766, 0.762, 0.759, 0.756, 0.7548],
  },
  {
    symbol: 'DOGEUSDT',
    name: 'Dogecoin Perpetual',
    category: 'Crypto',
    price: 0.0479,
    open24h: 0.0509,
    high24h: 0.0512,
    low24h: 0.0474,
    changePct24h: -5.93,
    volumeLabel: '540M',
    decimals: 4,
    maxLeverage: 25,
    sparkline: [0.0509, 0.0505, 0.0501, 0.0498, 0.0495, 0.0491, 0.0488, 0.0486, 0.0483, 0.0481, 0.048, 0.0479],
  },
  {
    symbol: 'AVAXUSDT',
    name: 'Avalanche Perpetual',
    category: 'Crypto',
    price: 5.781,
    open24h: 6.095,
    high24h: 6.13,
    low24h: 5.72,
    changePct24h: -5.15,
    volumeLabel: '290M',
    decimals: 3,
    maxLeverage: 25,
    sparkline: [6.095, 6.04, 6.01, 5.96, 5.94, 5.91, 5.88, 5.86, 5.83, 5.81, 5.79, 5.781],
  },
  {
    symbol: 'ADAUSDT',
    name: 'Cardano Perpetual',
    category: 'Crypto',
    price: 0.1267,
    open24h: 0.1346,
    high24h: 0.1352,
    low24h: 0.1255,
    changePct24h: -5.87,
    volumeLabel: '310M',
    decimals: 4,
    maxLeverage: 25,
    sparkline: [0.1346, 0.1338, 0.1329, 0.1321, 0.1312, 0.1304, 0.1296, 0.1288, 0.1281, 0.1275, 0.127, 0.1267],
  },
  {
    symbol: 'LINKUSDT',
    name: 'Chainlink Perpetual',
    category: 'Crypto',
    price: 7.717,
    open24h: 8.033,
    high24h: 8.08,
    low24h: 7.65,
    changePct24h: -3.93,
    volumeLabel: '260M',
    decimals: 3,
    maxLeverage: 25,
    sparkline: [8.033, 7.99, 7.96, 7.92, 7.89, 7.85, 7.82, 7.79, 7.76, 7.74, 7.72, 7.717],
  },
  {
    symbol: 'DOTUSDT',
    name: 'Polkadot Perpetual',
    category: 'Crypto',
    price: 0.557,
    open24h: 0.598,
    high24h: 0.602,
    low24h: 0.552,
    changePct24h: -6.86,
    volumeLabel: '180M',
    decimals: 3,
    maxLeverage: 25,
    sparkline: [0.598, 0.593, 0.588, 0.584, 0.579, 0.575, 0.571, 0.568, 0.564, 0.561, 0.559, 0.557],
  },
  {
    symbol: 'NIFTY50',
    yahooSymbol: '^NSEI',
    currency: 'INR',
    name: 'NIFTY 50 Index',
    category: 'Indices',
    price: 25562.55,
    open24h: 25729.8,
    high24h: 25780.0,
    low24h: 25490.0,
    changePct24h: -0.65,
    volumeLabel: '1.8B',
    decimals: 2,
    maxLeverage: 20,
    sparkline: [25730, 25710, 25680, 25655, 25640, 25620, 25605, 25590, 25582, 25575, 25568, 25562.55],
  },
  {
    symbol: 'BANKNIFTY',
    yahooSymbol: '^NSEBANK',
    currency: 'INR',
    name: 'Bank NIFTY Futures',
    category: 'Indices',
    price: 62906.95,
    open24h: 63910.0,
    high24h: 63990.0,
    low24h: 62780.0,
    changePct24h: -1.57,
    volumeLabel: '1.1B',
    decimals: 2,
    maxLeverage: 20,
    sparkline: [63910, 63820, 63690, 63540, 63420, 63310, 63220, 63140, 63080, 62990, 62940, 62906.95],
  },
  {
    symbol: 'RELIANCE',
    yahooSymbol: 'RELIANCE.NS',
    currency: 'INR',
    name: 'Reliance Industries',
    category: 'Equities',
    price: 1235.5,
    open24h: 1245.95,
    high24h: 1252.0,
    low24h: 1229.0,
    changePct24h: -0.84,
    volumeLabel: '640M',
    decimals: 2,
    maxLeverage: 10,
    sparkline: [1246, 1244, 1243, 1241, 1240, 1239, 1238, 1237, 1236, 1235, 1236, 1235.5],
  },
  {
    symbol: 'XAUUSD',
    yahooSymbol: 'GC=F',
    currency: 'USD',
    name: 'Gold Spot (oz)',
    category: 'Commodities',
    price: 3660.7,
    open24h: 3678.0,
    high24h: 3685.0,
    low24h: 3648.0,
    changePct24h: -0.47,
    volumeLabel: '1.5B',
    decimals: 2,
    maxLeverage: 25,
    sparkline: [3678, 3675, 3673, 3671, 3669, 3667, 3665, 3664, 3662, 3661, 3660, 3660.7],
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
  // Prefer same-origin server proxy (works on all mobile ISPs including India where binance.com is blocked)
  try {
    const proxyRes = await fetch(
      `/api/market/crypto-klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
    );
    if (proxyRes.ok) {
      const json = (await proxyRes.json()) as { candles?: CandlePoint[] };
      if (Array.isArray(json.candles) && json.candles.length > 0) {
        return json.candles;
      }
    }
  } catch {
    // fallback to direct public vision endpoint
  }
  try {
    const res = await fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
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
