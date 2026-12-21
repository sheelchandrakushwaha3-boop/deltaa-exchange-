import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; DeltaExchangeTerminal/1.0)',
  Accept: 'application/json',
};

const SAFE_SYMBOL_RE = /^[A-Za-z0-9.^=-]{1,22}$/;

function formatCompactVol(vol: number): string {
  if (!Number.isFinite(vol) || vol <= 0) return '—';
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(0)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(0)}K`;
  return String(Math.round(vol));
}

function mapQuoteCategory(quoteType: string, exchange: string, symbol: string): string {
  const qt = (quoteType || '').toUpperCase();
  const ex = (exchange || '').toUpperCase();
  const sym = (symbol || '').toUpperCase();
  if (qt === 'CRYPTOCURRENCY') return 'Crypto';
  if (qt === 'INDEX' || sym.startsWith('^') || ['SPY', 'QQQ', 'DIA', 'IWM'].includes(sym)) return 'Indices';
  if (qt === 'FUTURE' || sym.includes('=F')) return 'Commodities';
  if (ex.includes('NSI') || ex.includes('BSE') || sym.endsWith('.NS') || sym.endsWith('.BO')) return 'Equities';
  return 'US Stocks';
}

interface YahooChartResult {
  meta?: {
    symbol?: string;
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketVolume?: number;
    currency?: string;
    longName?: string;
    shortName?: string;
  };
  indicators?: {
    quote?: Array<{
      open?: Array<number | null>;
      high?: Array<number | null>;
      low?: Array<number | null>;
      close?: Array<number | null>;
      volume?: Array<number | null>;
    }>;
  };
  timestamp?: number[];
}

async function fetchYahooChartQuote(yahooSymbol: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1d&interval=15m`;
  const res = await fetch(url, {
    headers: YAHOO_HEADERS,
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { chart?: { result?: YahooChartResult[] } };
  const result = json.chart?.result?.[0];
  if (!result?.meta?.regularMarketPrice) return null;
  const m = result.meta;
  const price = Number(m.regularMarketPrice);
  const prevClose = Number(m.chartPreviousClose ?? m.previousClose ?? price);
  const changePct = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
  const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
  );
  const sparkline = closes.length >= 4 ? closes.slice(-12) : [prevClose, price];
  return {
    yahooSymbol,
    price,
    open24h: prevClose,
    high24h: Number(m.regularMarketDayHigh ?? Math.max(price, prevClose)),
    low24h: Number(m.regularMarketDayLow ?? Math.min(price, prevClose)),
    changePct24h: changePct,
    volumeLabel: formatCompactVol(Number(m.regularMarketVolume ?? 0)),
    currency: m.currency === 'INR' ? 'INR' : 'USD',
    sparkline,
    name: m.longName || m.shortName || yahooSymbol,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  // Live global search across US stocks, global indices, Indian equities, and commodities
  app.get('/api/market/search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ.slice(0, 40);
    if (q.length < 1) {
      res.json({ results: [] });
      return;
    }

    try {
      const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        q
      )}&quotesCount=14&newsCount=0&enableFuzzyQuery=false`;
      const sRes = await fetch(searchUrl, {
        headers: YAHOO_HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (!sRes.ok) {
        res.json({ results: [] });
        return;
      }
      const sData = (await sRes.json()) as {
        quotes?: Array<{
          symbol?: string;
          shortname?: string;
          longname?: string;
          quoteType?: string;
          exchange?: string;
        }>;
      };

      const candidates = (sData.quotes ?? [])
        .filter((item) => item.symbol && SAFE_SYMBOL_RE.test(item.symbol))
        .filter((item) =>
          ['EQUITY', 'INDEX', 'ETF', 'FUTURE', 'CRYPTOCURRENCY'].includes(
            (item.quoteType || '').toUpperCase()
          )
        )
        .slice(0, 10);

      // Fetch live price for top matches in parallel
      const enriched = await Promise.all(
        candidates.map(async (item) => {
          const sym = String(item.symbol);
          const category = mapQuoteCategory(item.quoteType || '', item.exchange || '', sym);
          const quote = await fetchYahooChartQuote(sym).catch(() => null);
          if (!quote) return null;
          const cleanSym = sym.replace(/^\^/, '').replace(/\.NS$/i, '').replace(/=F$/i, '').toUpperCase();
          return {
            symbol: cleanSym.slice(0, 16),
            yahooSymbol: sym,
            name: item.longname || item.shortname || quote.name || cleanSym,
            category,
            price: quote.price,
            open24h: quote.open24h,
            high24h: quote.high24h,
            low24h: quote.low24h,
            changePct24h: quote.changePct24h,
            volumeLabel: quote.volumeLabel,
            decimals: quote.price < 1 ? 4 : 2,
            maxLeverage: category === 'Crypto' ? 50 : category === 'Indices' ? 20 : 10,
            sparkline: quote.sparkline,
            currency: quote.currency,
          };
        })
      );

      res.json({ results: enriched.filter((r) => r !== null) });
    } catch {
      res.json({ results: [] });
    }
  });

  // Live quote batch endpoint for non-crypto symbols (US stocks, indices, commodities)
  app.get('/api/market/quotes', async (req, res) => {
    const raw = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const symbols = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => SAFE_SYMBOL_RE.test(s))
      .slice(0, 20);

    if (symbols.length === 0) {
      res.json({ quotes: {} });
      return;
    }

    const entries = await Promise.all(
      symbols.map(async (sym) => {
        const quote = await fetchYahooChartQuote(sym).catch(() => null);
        return quote ? ([sym, quote] as const) : null;
      })
    );

    const quotes: Record<string, NonNullable<(typeof entries)[number]>[1]> = {};
    for (const entry of entries) {
      if (entry) quotes[entry[0]] = entry[1];
    }
    res.json({ quotes });
  });

  // Live historical candles for US stocks, indices, and commodities
  app.get('/api/market/klines', async (req, res) => {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim() : '';
    const tf = typeof req.query.tf === 'string' ? req.query.tf : '15m';
    if (!SAFE_SYMBOL_RE.test(symbol)) {
      res.json({ candles: [] });
      return;
    }
    const tfMap: Record<string, { range: string; interval: string }> = {
      '1m': { range: '1d', interval: '2m' },
      '5m': { range: '1d', interval: '5m' },
      '15m': { range: '5d', interval: '15m' },
      '1H': { range: '1mo', interval: '1h' },
      '1D': { range: '3mo', interval: '1d' },
    };
    const cfg = tfMap[tf] ?? tfMap['15m'];
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?range=${cfg.range}&interval=${cfg.interval}`;
      const r = await fetch(url, { headers: YAHOO_HEADERS, signal: AbortSignal.timeout(4500) });
      if (!r.ok) {
        res.json({ candles: [] });
        return;
      }
      const data = (await r.json()) as { chart?: { result?: YahooChartResult[] } };
      const result = data.chart?.result?.[0];
      const ts = result?.timestamp ?? [];
      const q = result?.indicators?.quote?.[0];
      if (!q || !ts.length) {
        res.json({ candles: [] });
        return;
      }
      const candles = [];
      for (let i = 0; i < ts.length; i++) {
        const o = q.open?.[i];
        const h = q.high?.[i];
        const l = q.low?.[i];
        const c = q.close?.[i];
        if (
          typeof o === 'number' &&
          typeof h === 'number' &&
          typeof l === 'number' &&
          typeof c === 'number' &&
          Number.isFinite(c) &&
          c > 0
        ) {
          candles.push({
            time: ts[i] * 1000,
            open: o,
            high: h,
            low: l,
            close: c,
            volume: typeof q.volume?.[i] === 'number' ? Number(q.volume[i]) : 100,
          });
        }
      }
      res.json({ candles: candles.slice(-52) });
    } catch {
      res.json({ candles: [] });
    }
  });

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const baseIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';

    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      if (!baseIndexHtml) {
        res.sendFile(indexHtmlPath);
        return;
      }
      const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : '';
      const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
      const safeProto = rawProto === 'http' ? 'http' : 'https';
      const envAppUrl = (process.env.APP_URL || '').replace(/\/+$/, '');
      const origin = /^https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(envAppUrl)
        ? envAppUrl
        : safeHost
          ? `${safeProto}://${safeHost}`
          : '';

      let html = baseIndexHtml;
      if (origin) {
        const ogImg = `${origin}/og-banner.jpg`;
        const canonical = `${origin}/`;
        html = html
          .replace(/content="\/og-banner\.jpg"/g, `content="${ogImg}"`)
          .replace(
            '</head>',
            `  <meta property="og:url" content="${canonical}" />\n  <link rel="canonical" href="${canonical}" />\n  </head>`
          );
      }
      res.status(200).type('html').send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Delta Exchange server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
