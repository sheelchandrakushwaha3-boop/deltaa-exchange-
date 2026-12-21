import { formatVolumeCompact } from './markets';
import type { CandlePoint, MarketAsset } from '../types';

interface Binance24hRow {
  symbol: string;
  lastPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
}

const POPULAR_GLOBAL_CATALOG: MarketAsset[] = [
  // US Stocks
  {
    symbol: 'AAPL',
    yahooSymbol: 'AAPL',
    name: 'Apple Inc.',
    category: 'US Stocks',
    price: 229.4,
    open24h: 226.8,
    high24h: 230.9,
    low24h: 225.7,
    changePct24h: 1.15,
    volumeLabel: '48M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [226.8, 227.1, 227.8, 228.0, 228.6, 228.2, 229.0, 229.4],
  },
  {
    symbol: 'TSLA',
    yahooSymbol: 'TSLA',
    name: 'Tesla Inc.',
    category: 'US Stocks',
    price: 348.2,
    open24h: 341.0,
    high24h: 352.6,
    low24h: 339.4,
    changePct24h: 2.11,
    volumeLabel: '62M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [341, 343, 342.5, 345, 346.2, 347.1, 346.8, 348.2],
  },
  {
    symbol: 'NVDA',
    yahooSymbol: 'NVDA',
    name: 'NVIDIA Corp.',
    category: 'US Stocks',
    price: 138.65,
    open24h: 135.4,
    high24h: 140.2,
    low24h: 134.8,
    changePct24h: 2.4,
    volumeLabel: '185M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [135.4, 136.0, 136.8, 137.1, 137.6, 138.0, 138.2, 138.65],
  },
  {
    symbol: 'MSFT',
    yahooSymbol: 'MSFT',
    name: 'Microsoft Corp.',
    category: 'US Stocks',
    price: 428.9,
    open24h: 425.2,
    high24h: 430.5,
    low24h: 424.1,
    changePct24h: 0.87,
    volumeLabel: '22M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [425.2, 426.0, 426.4, 427.1, 427.8, 428.2, 428.5, 428.9],
  },
  {
    symbol: 'AMZN',
    yahooSymbol: 'AMZN',
    name: 'Amazon.com Inc.',
    category: 'US Stocks',
    price: 212.5,
    open24h: 209.8,
    high24h: 213.9,
    low24h: 208.9,
    changePct24h: 1.29,
    volumeLabel: '39M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [209.8, 210.2, 210.6, 211.1, 211.4, 212.0, 211.8, 212.5],
  },
  {
    symbol: 'GOOGL',
    yahooSymbol: 'GOOGL',
    name: 'Alphabet Inc. (Google)',
    category: 'US Stocks',
    price: 184.3,
    open24h: 185.1,
    high24h: 186.2,
    low24h: 183.4,
    changePct24h: -0.43,
    volumeLabel: '26M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [185.1, 184.9, 185.2, 184.8, 184.6, 184.2, 184.4, 184.3],
  },
  {
    symbol: 'META',
    yahooSymbol: 'META',
    name: 'Meta Platforms Inc.',
    category: 'US Stocks',
    price: 592.1,
    open24h: 584.5,
    high24h: 595.0,
    low24h: 582.1,
    changePct24h: 1.3,
    volumeLabel: '16M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [584.5, 586, 587.2, 588.5, 589.1, 590.4, 591.2, 592.1],
  },
  {
    symbol: 'NFLX',
    yahooSymbol: 'NFLX',
    name: 'Netflix Inc.',
    category: 'US Stocks',
    price: 892.4,
    open24h: 880.0,
    high24h: 896.2,
    low24h: 878.5,
    changePct24h: 1.41,
    volumeLabel: '5.4M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'USD',
    sparkline: [880, 882, 885, 886, 888, 890, 891, 892.4],
  },
  // Global Indices
  {
    symbol: 'SPX',
    yahooSymbol: '^GSPC',
    name: 'S&P 500 Index',
    category: 'Indices',
    price: 5984.2,
    open24h: 5942.5,
    high24h: 5996.0,
    low24h: 5935.0,
    changePct24h: 0.7,
    volumeLabel: '3.1B',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [5942, 5950, 5958, 5964, 5970, 5976, 5980, 5984.2],
  },
  {
    symbol: 'NASDAQ',
    yahooSymbol: '^IXIC',
    name: 'NASDAQ Composite Index',
    category: 'Indices',
    price: 19248.6,
    open24h: 19085.0,
    high24h: 19290.0,
    low24h: 19040.0,
    changePct24h: 0.86,
    volumeLabel: '4.6B',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [19085, 19110, 19140, 19165, 19190, 19210, 19232, 19248.6],
  },
  {
    symbol: 'DJI',
    yahooSymbol: '^DJI',
    name: 'Dow Jones Industrial Avg',
    category: 'Indices',
    price: 43912.4,
    open24h: 43750.0,
    high24h: 43980.0,
    low24h: 43680.0,
    changePct24h: 0.37,
    volumeLabel: '380M',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [43750, 43780, 43810, 43835, 43860, 43880, 43895, 43912.4],
  },
  {
    symbol: 'SPY',
    yahooSymbol: 'SPY',
    name: 'SPDR S&P 500 ETF',
    category: 'Indices',
    price: 597.45,
    open24h: 593.2,
    high24h: 598.8,
    low24h: 592.1,
    changePct24h: 0.72,
    volumeLabel: '54M',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [593.2, 594.0, 594.8, 595.5, 596.2, 596.8, 597.1, 597.45],
  },
  {
    symbol: 'QQQ',
    yahooSymbol: 'QQQ',
    name: 'Invesco QQQ (Nasdaq 100)',
    category: 'Indices',
    price: 509.8,
    open24h: 505.4,
    high24h: 511.2,
    low24h: 504.1,
    changePct24h: 0.87,
    volumeLabel: '36M',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [505.4, 506.1, 506.9, 507.6, 508.2, 508.9, 509.3, 509.8],
  },
  {
    symbol: 'SENSEX',
    yahooSymbol: '^BSESN',
    name: 'BSE SENSEX Index',
    category: 'Indices',
    price: 81420.5,
    open24h: 81040.0,
    high24h: 81590.0,
    low24h: 80920.0,
    changePct24h: 0.47,
    volumeLabel: '1.2B',
    decimals: 2,
    maxLeverage: 20,
    currency: 'INR',
    sparkline: [81040, 81110, 81180, 81240, 81290, 81340, 81385, 81420.5],
  },
  {
    symbol: 'TCS',
    yahooSymbol: 'TCS.NS',
    name: 'Tata Consultancy Services',
    category: 'Equities',
    price: 4162.8,
    open24h: 4125.0,
    high24h: 4180.0,
    low24h: 4110.0,
    changePct24h: 0.92,
    volumeLabel: '2.4M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'INR',
    sparkline: [4125, 4132, 4138, 4145, 4150, 4154, 4158, 4162.8],
  },
  {
    symbol: 'HDFCBANK',
    yahooSymbol: 'HDFCBANK.NS',
    name: 'HDFC Bank Ltd.',
    category: 'Equities',
    price: 1748.5,
    open24h: 1732.0,
    high24h: 1756.0,
    low24h: 1726.0,
    changePct24h: 0.95,
    volumeLabel: '11M',
    decimals: 2,
    maxLeverage: 10,
    currency: 'INR',
    sparkline: [1732, 1735, 1738, 1740, 1743, 1745, 1747, 1748.5],
  },
  {
    symbol: 'XAGUSD',
    yahooSymbol: 'SI=F',
    name: 'Silver Futures (oz)',
    category: 'Commodities',
    price: 31.42,
    open24h: 31.08,
    high24h: 31.68,
    low24h: 30.92,
    changePct24h: 1.09,
    volumeLabel: '640M',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [31.08, 31.14, 31.2, 31.25, 31.3, 31.34, 31.39, 31.42],
  },
  {
    symbol: 'WTI',
    yahooSymbol: 'CL=F',
    name: 'Crude Oil WTI',
    category: 'Commodities',
    price: 70.85,
    open24h: 71.4,
    high24h: 71.95,
    low24h: 70.42,
    changePct24h: -0.77,
    volumeLabel: '520M',
    decimals: 2,
    maxLeverage: 20,
    currency: 'USD',
    sparkline: [71.4, 71.3, 71.18, 71.12, 71.05, 70.98, 70.9, 70.85],
  },
];

let cachedBinanceCoins: MarketAsset[] | null = null;
let binanceCacheTime = 0;

export async function getAllLiveBinanceCoins(): Promise<MarketAsset[]> {
  if (cachedBinanceCoins && Date.now() - binanceCacheTime < 45_000) {
    return cachedBinanceCoins;
  }
  try {
    const res = await fetch('https://api.binance.com/api/v3/ticker/24hr');
    if (!res.ok) return cachedBinanceCoins ?? [];
    const rows = (await res.json()) as Binance24hRow[];
    if (!Array.isArray(rows)) return cachedBinanceCoins ?? [];
    const parsed = rows
      .filter((r) => r.symbol.endsWith('USDT') && !r.symbol.includes('UPUSDT') && !r.symbol.includes('DOWNUSDT'))
      .map((r) => {
        const price = Number(r.lastPrice);
        const open = Number(r.openPrice) || price;
        const quoteVol = Number(r.quoteVolume) || 0;
        const base = r.symbol.replace(/USDT$/, '');
        return {
          symbol: r.symbol,
          name: `${base} / USDT Coin`,
          category: 'Crypto' as const,
          price,
          open24h: open,
          high24h: Number(r.highPrice) || price,
          low24h: Number(r.lowPrice) || price,
          changePct24h: Number(Number(r.priceChangePercent).toFixed(2)),
          volumeLabel: formatVolumeCompact(quoteVol),
          decimals: price < 0.01 ? 6 : price < 1 ? 4 : 2,
          maxLeverage: 25,
          currency: 'USD' as const,
          sparkline: [open, price],
          _vol: quoteVol,
        };
      })
      .filter((m) => Number.isFinite(m.price) && m.price > 0)
      .sort((a, b) => b._vol - a._vol)
      .slice(0, 350)
      .map(({ _vol: _ignored, ...asset }) => asset);

    cachedBinanceCoins = parsed;
    binanceCacheTime = Date.now();
    return parsed;
  } catch {
    return cachedBinanceCoins ?? [];
  }
}

export async function searchAllLiveMarkets(
  query: string,
  currentMarkets: MarketAsset[]
): Promise<MarketAsset[]> {
  const q = query.trim().toLowerCase();

  // Parallel live sources: Binance USDT coins + server proxy for US Stocks / Indices / Commodities
  const [coins, proxyResults] = await Promise.all([
    getAllLiveBinanceCoins(),
    q.length >= 1
      ? fetch(`/api/market/search?q=${encodeURIComponent(query.trim())}`)
          .then(async (r) => {
            if (!r.ok) return [] as MarketAsset[];
            const data = (await r.json()) as { results?: MarketAsset[] };
            return Array.isArray(data.results) ? data.results : [];
          })
          .catch(() => [] as MarketAsset[])
      : Promise.resolve([] as MarketAsset[]),
  ]);

  const combined = new Map<string, MarketAsset>();
  const add = (item: MarketAsset) => {
    const key = item.symbol.toUpperCase();
    if (!combined.has(key)) combined.set(key, item);
  };

  // Prioritize live API results for stocks/indices
  for (const r of proxyResults) {
    add({
      ...r,
      price: Number(r.price),
      open24h: Number(r.open24h) || Number(r.price),
      high24h: Number(r.high24h) || Number(r.price),
      low24h: Number(r.low24h) || Number(r.price),
      changePct24h: Number(r.changePct24h) || 0,
      sparkline: Array.isArray(r.sparkline) && r.sparkline.length >= 2 ? r.sparkline : [r.price, r.price],
    });
  }

  // Filter live Binance coins
  const matchingCoins = q
    ? coins.filter((c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    : coins.slice(0, 18);
  for (const c of matchingCoins.slice(0, 20)) add(c);

  // Include current watchlist matches
  for (const m of currentMarkets) {
    if (!q || m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)) {
      add(m);
    }
  }

  // Include popular US stocks / indices / India / commodities catalog fallback
  for (const p of POPULAR_GLOBAL_CATALOG) {
    if (!q || p.symbol.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)) {
      add(p);
    }
  }

  return Array.from(combined.values()).slice(0, 32);
}

export async function fetchProxyKlines(
  yahooSymbol: string,
  timeframe: string
): Promise<CandlePoint[] | null> {
  try {
    const res = await fetch(
      `/api/market/klines?symbol=${encodeURIComponent(yahooSymbol)}&tf=${encodeURIComponent(timeframe)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { candles?: CandlePoint[] };
    if (!Array.isArray(data.candles) || data.candles.length === 0) return null;
    return data.candles;
  } catch {
    return null;
  }
}

export async function refreshYahooQuotes(
  markets: MarketAsset[]
): Promise<Record<string, Partial<MarketAsset>>> {
  const yahooSymbols = Array.from(
    new Set(markets.map((m) => m.yahooSymbol).filter((s): s is string => Boolean(s)))
  );
  if (yahooSymbols.length === 0) return {};
  try {
    const res = await fetch(`/api/market/quotes?symbols=${encodeURIComponent(yahooSymbols.join(','))}`);
    if (!res.ok) return {};
    const data = (await res.json()) as {
      quotes?: Record<string, Partial<MarketAsset>>;
    };
    return data.quotes ?? {};
  } catch {
    return {};
  }
}
