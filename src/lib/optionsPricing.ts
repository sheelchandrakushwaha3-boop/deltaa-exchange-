import type { MarketAsset } from '../types';

export type OptionType = 'C' | 'P';
/**
 * Supports daily calendar expiries (e.g. '21DEC', '22DEC', '23DEC')
 * as well as legacy codes ('1D', '7D', '30D') for previously opened positions.
 */
export type OptionExpiry = string;

export interface ExpiryOption {
  id: string;        // e.g. '21DEC'
  label: string;     // e.g. '21 Dec'
  subLabel: string;  // e.g. 'Today', '1D', '2D', '14D', '30D'
  daysToExpiry: number;
  isDaily: boolean;
}

export interface OptionGreeks {
  premium: number;
  bid: number;
  ask: number;
  delta: number;
  gamma: number;
  theta: number;
  ivPct: number;
}

export interface OptionStrikeRow {
  strike: number;
  isAtm: boolean;
  callSymbol: string;
  putSymbol: string;
  call: OptionGreeks;
  put: OptionGreeks;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_MAP: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

function makeDateCode(d: Date): { id: string; label: string } {
  const day = String(d.getDate()).padStart(2, '0');
  const monShort = MONTHS_SHORT[d.getMonth()];
  return {
    id: `${day}${monShort.toUpperCase()}`,
    label: `${d.getDate()} ${monShort}`,
  };
}

/**
 * Generates live day-by-day expiries starting today (e.g. 21 Dec, 22 Dec, 23 Dec, ...)
 * plus bi-weekly and monthly expiries.
 */
export function getDailyOptionExpiries(dailyCount = 7): ExpiryOption[] {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Anchor expiry settlement at 17:30 local (Delta Exchange India daily expiry)
  const items: ExpiryOption[] = [];

  for (let i = 0; i < dailyCount; i++) {
    const dt = new Date(todayStart);
    dt.setDate(todayStart.getDate() + i);
    const { id, label } = makeDateCode(dt);

    const expiryTime = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 17, 30, 0).getTime();
    let diffDays = (expiryTime - now.getTime()) / (1000 * 60 * 60 * 24);
    if (i === 0 && diffDays < 0.08) {
      // Keep minimum ~6h intraday time value for active 0DTE contract pricing
      diffDays = 0.25;
    } else if (diffDays < 0.15) {
      diffDays = Math.max(0.25, i + 0.5);
    }

    items.push({
      id,
      label,
      subLabel: i === 0 ? 'Today' : `${i}D`,
      daysToExpiry: Math.max(0.2, Number(diffDays.toFixed(3))),
      isDaily: true,
    });
  }

  // Add Bi-Weekly (14D) and Monthly (30D) expiries
  for (const offset of [14, 30]) {
    const dt = new Date(todayStart);
    dt.setDate(todayStart.getDate() + offset);
    const { id, label } = makeDateCode(dt);
    if (!items.some((x) => x.id === id)) {
      items.push({
        id,
        label,
        subLabel: `${offset}D`,
        daysToExpiry: offset,
        isDaily: false,
      });
    }
  }

  return items;
}

export function formatExpiryDisplay(expiry: OptionExpiry): string {
  const m = expiry.match(/^(\d{2})([A-Z]{3})$/);
  if (m) {
    const monIdx = MONTHS_MAP[m[2]];
    if (monIdx !== undefined) {
      return `${Number(m[1])} ${MONTHS_SHORT[monIdx]}`;
    }
  }
  return expiry;
}

function getExpiryYears(expiry: OptionExpiry): number {
  if (expiry === '1D') return 1 / 365;
  if (expiry === '7D') return 7 / 365;
  if (expiry === '30D') return 30 / 365;

  const match = expiry.match(/^(\d{2})([A-Z]{3})$/);
  if (match) {
    const day = Number(match[1]);
    const month = MONTHS_MAP[match[2]];
    if (month !== undefined && day >= 1 && day <= 31) {
      const now = new Date();
      let target = new Date(now.getFullYear(), month, day, 17, 30, 0);
      // Handle year rollover (e.g. Dec 21 looking at Jan 04)
      if (target.getTime() < now.getTime() - 1000 * 60 * 60 * 24 * 180) {
        target = new Date(now.getFullYear() + 1, month, day, 17, 30, 0);
      }
      const diffDays = (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      return Math.max(0.22 / 365, diffDays / 365);
    }
  }

  return 1 / 365;
}

function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + p * absX);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export function getBaseTicker(symbol: string): string {
  return symbol.replace(/USDT$/i, '').replace(/USD$/i, '').toUpperCase();
}

export function getStrikeStep(spot: number): number {
  if (spot >= 50000) return 1000;
  if (spot >= 20000) return 500;
  if (spot >= 10000) return 250;
  if (spot >= 2000) return 50;
  if (spot >= 1000) return 25;
  if (spot >= 500) return 10;
  if (spot >= 100) return 5;
  if (spot >= 25) return 1;
  if (spot >= 5) return 0.25;
  if (spot >= 1) return 0.05;
  if (spot >= 0.2) return 0.02;
  if (spot >= 0.05) return 0.005;
  return 0.002;
}

export function formatStrikeShort(strike: number): string {
  if (strike >= 10) return String(Math.round(strike));
  if (strike >= 1) return Number(strike.toFixed(2)).toString();
  return Number(strike.toFixed(4)).toString();
}

/**
 * Generates compact option contract symbol strictly <= 24 chars for Firestore validation.
 * Examples: BTC-C-45000-21DEC, ETH-P-1500-22DEC, DOGE-C-0.05-23DEC
 */
export function buildOptionSymbol(
  underlyingSymbol: string,
  type: OptionType,
  strike: number,
  expiry: OptionExpiry
): string {
  const base = getBaseTicker(underlyingSymbol).slice(0, 6);
  const s = formatStrikeShort(strike);
  return `${base}-${type}-${s}-${expiry}`.slice(0, 24);
}

export function parseOptionSymbol(
  symbol: string
): { base: string; type: OptionType; strike: number; expiry: OptionExpiry } | null {
  const match = symbol.match(/^([A-Z0-9]+)-([CP])-([0-9.]+)-((?:1D|7D|30D)|\d{2}[A-Z]{3})$/);
  if (!match) return null;
  const strike = Number(match[3]);
  if (!Number.isFinite(strike) || strike <= 0) return null;
  return {
    base: match[1],
    type: match[2] as OptionType,
    strike,
    expiry: match[4] as OptionExpiry,
  };
}

export function isOptionSymbol(symbol: string): boolean {
  return parseOptionSymbol(symbol) !== null;
}

function getBaseVolatility(symbol: string): number {
  const base = getBaseTicker(symbol);
  if (base === 'BTC') return 0.56;
  if (base === 'ETH') return 0.68;
  if (base === 'SOL' || base === 'AVAX' || base === 'LINK') return 0.85;
  if (base === 'DOGE' || base === 'XRP' || base === 'ADA' || base === 'DOT') return 0.92;
  if (base === 'BNB') return 0.62;
  if (base === 'XAU') return 0.18;
  return 0.24;
}

export function priceBlackScholesOption(
  spot: number,
  strike: number,
  expiry: OptionExpiry,
  type: OptionType,
  underlyingSymbol: string
): OptionGreeks {
  const T = getExpiryYears(expiry);
  const r = 0.05;
  const baseVol = getBaseVolatility(underlyingSymbol);
  const moneyness = Math.log(Math.max(0.0001, spot) / Math.max(0.0001, strike));
  const sigma = Math.min(1.6, Math.max(0.12, baseVol + Math.abs(moneyness) * 0.45));
  const sqrtT = Math.sqrt(T);

  const d1 = (moneyness + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const discountedStrike = strike * Math.exp(-r * T);
  const nd1 = normalCdf(d1);
  const nd2 = normalCdf(d2);

  let rawPremium: number;
  let delta: number;
  let theta: number;

  if (type === 'C') {
    rawPremium = spot * nd1 - discountedStrike * nd2;
    delta = nd1;
    theta =
      (-(spot * normalPdf(d1) * sigma) / (2 * sqrtT) - r * discountedStrike * nd2) / 365;
  } else {
    rawPremium = discountedStrike * normalCdf(-d2) - spot * normalCdf(-d1);
    delta = nd1 - 1;
    theta =
      (-(spot * normalPdf(d1) * sigma) / (2 * sqrtT) + r * discountedStrike * normalCdf(-d2)) / 365;
  }

  const gamma = normalPdf(d1) / Math.max(0.0001, spot * sigma * sqrtT);
  const minFloor = spot < 0.2 ? 0.0002 : spot < 1 ? 0.0005 : spot < 50 ? 0.01 : 0.25;
  const premium = Math.max(minFloor, rawPremium);
  const decimals = spot < 1 ? 4 : spot < 100 ? 3 : 2;
  const round = (v: number) => Number(v.toFixed(decimals));

  const spread = Math.max(minFloor * 0.2, premium * 0.012);
  return {
    premium: round(premium),
    bid: round(Math.max(minFloor * 0.5, premium - spread)),
    ask: round(premium + spread),
    delta: Number(delta.toFixed(2)),
    gamma: Number(gamma.toFixed(5)),
    theta: Number(theta.toFixed(spot < 1 ? 4 : 2)),
    ivPct: Number((sigma * 100).toFixed(1)),
  };
}

export function buildOptionChain(
  asset: MarketAsset,
  expiry: OptionExpiry,
  strikesEachSide = 4
): OptionStrikeRow[] {
  const step = getStrikeStep(asset.price);
  const atmStrike = Math.round(asset.price / step) * step;
  const rows: OptionStrikeRow[] = [];

  for (let i = -strikesEachSide; i <= strikesEachSide; i++) {
    const rawStrike = atmStrike + i * step;
    if (rawStrike <= 0) continue;
    const strike = asset.price < 1 ? Number(rawStrike.toFixed(4)) : Number(rawStrike.toFixed(2));
    rows.push({
      strike,
      isAtm: i === 0,
      callSymbol: buildOptionSymbol(asset.symbol, 'C', strike, expiry),
      putSymbol: buildOptionSymbol(asset.symbol, 'P', strike, expiry),
      call: priceBlackScholesOption(asset.price, strike, expiry, 'C', asset.symbol),
      put: priceBlackScholesOption(asset.price, strike, expiry, 'P', asset.symbol),
    });
  }

  return rows;
}

/**
 * Resolves the live mark price for either a spot/perp symbol (e.g. BTCUSDT)
 * OR an option contract symbol (e.g. BTC-C-45000-21DEC) anchored to live underlying spot.
 */
export function resolveMarkPrice(
  symbol: string,
  markets: MarketAsset[],
  fallbackPrice = 1
): number {
  const direct = markets.find((m) => m.symbol === symbol);
  if (direct) return direct.price;

  const parsed = parseOptionSymbol(symbol);
  if (parsed) {
    const underlying = markets.find((m) => getBaseTicker(m.symbol) === parsed.base);
    if (underlying) {
      return priceBlackScholesOption(
        underlying.price,
        parsed.strike,
        parsed.expiry,
        parsed.type,
        underlying.symbol
      ).premium;
    }
  }
  return fallbackPrice;
}
