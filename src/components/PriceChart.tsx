import React, { useEffect, useMemo, useState } from 'react';
import { fetchProxyKlines } from '../lib/globalSearch';
import { fetchBinanceKlines, formatPrice, generateCandles } from '../lib/markets';
import type { CandlePoint, MarketAsset } from '../types';

interface Props {
  asset: MarketAsset;
  height?: number;
}

const TIMEFRAMES = ['1m', '5m', '15m', '1H', '1D'] as const;

export const PriceChart: React.FC<Props> = ({ asset, height = 270 }) => {
  const [timeframe, setTimeframe] = useState<(typeof TIMEFRAMES)[number]>('15m');
  const [chartMode, setChartMode] = useState<'candle' | 'area'>('candle');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [remoteCandles, setRemoteCandles] = useState<CandlePoint[] | null>(null);

  useEffect(() => {
    let active = true;
    setRemoteCandles(null);
    const loader = asset.yahooSymbol
      ? fetchProxyKlines(asset.yahooSymbol, timeframe)
      : asset.category === 'Crypto'
      ? fetchBinanceKlines(asset.symbol, timeframe, 48)
      : Promise.resolve(null);

    void loader.then((data) => {
      if (active && data && data.length > 0) {
        setRemoteCandles(data);
      }
    });
    return () => {
      active = false;
    };
  }, [asset.symbol, asset.yahooSymbol, asset.category, timeframe]);

  const fallbackCandles = useMemo(
    () => generateCandles(asset.symbol, asset.price, timeframe, 48),
    [asset.symbol, timeframe, Math.floor(asset.price * 100 / Math.max(1, asset.price * 0.008))]
  );

  const candles = remoteCandles ?? fallbackCandles;

  // Always patch final candle close with live asset price
  const liveCandles = useMemo(() => {
    if (!candles.length) return candles;
    const copy = [...candles];
    const last = { ...copy[copy.length - 1] };
    last.close = asset.price;
    last.high = Math.max(last.high, asset.price);
    last.low = Math.min(last.low, asset.price);
    copy[copy.length - 1] = last;
    return copy;
  }, [candles, asset.price]);

  const width = 760;
  const padTop = 18;
  const padBottom = 34;
  const padLeft = 10;
  const padRight = 72;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { minP, maxP, maxVol } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    let mv = 1;
    for (const c of liveCandles) {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
      if (c.volume > mv) mv = c.volume;
    }
    const spread = Math.max(max - min, asset.price * 0.002);
    return { minP: min - spread * 0.08, maxP: max + spread * 0.08, maxVol: mv };
  }, [liveCandles, asset.price]);

  const toY = (price: number) => {
    const ratio = (price - minP) / Math.max(0.0001, maxP - minP);
    return padTop + (1 - ratio) * plotH;
  };

  const stepX = plotW / Math.max(1, liveCandles.length);
  const candleW = Math.max(4, Math.min(12, stepX * 0.62));

  const areaPath = useMemo(() => {
    if (!liveCandles.length) return { line: '', fill: '' };
    const pts = liveCandles.map((c, i) => ({
      x: padLeft + i * stepX + stepX / 2,
      y: toY(c.close),
    }));
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const first = pts[0];
    const fill = `${line} L${last.x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${first.x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`;
    return { line, fill };
  }, [liveCandles, minP, maxP, stepX, plotH]);

  const activeCandle = hoverIdx !== null ? liveCandles[hoverIdx] : liveCandles[liveCandles.length - 1];
  const isUpOverall = asset.changePct24h >= 0;

  const yTicks = useMemo(() => {
    return [0, 0.25, 0.5, 0.75, 1].map((t) => minP + (maxP - minP) * (1 - t));
  }, [minP, maxP]);

  const handlePointer = (e: React.MouseEvent<SVGSVGElement> | React.TouchEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0]?.clientX ?? 0 : e.clientX;
    const relX = ((clientX - rect.left) / rect.width) * width;
    const idx = Math.floor((relX - padLeft) / stepX);
    if (idx >= 0 && idx < liveCandles.length) {
      setHoverIdx(idx);
    }
  };

  return (
    <div className="w-full space-y-2.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#12161c] p-1 rounded-lg border border-white/[0.06]">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap shrink-0 ${
                timeframe === tf
                  ? 'bg-[#1f2631] text-white'
                  : 'text-[#8b95a5] hover:text-white'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-[#12161c] p-1 rounded-lg border border-white/[0.06]">
          <button
            onClick={() => setChartMode('candle')}
            className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              chartMode === 'candle' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
            }`}
          >
            Candles
          </button>
          <button
            onClick={() => setChartMode('area')}
            className={`min-h-[34px] px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              chartMode === 'area' ? 'bg-[#1f2631] text-white' : 'text-[#8b95a5] hover:text-white'
            }`}
          >
            Line
          </button>
        </div>
      </div>

      {/* Active OHLC Readout */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[#8b95a5]">
          <span>O <strong className="text-[#e5e9f0] font-medium">{formatPrice(activeCandle.open, asset.decimals)}</strong></span>
          <span>H <strong className="text-[#10b981] font-medium">{formatPrice(activeCandle.high, asset.decimals)}</strong></span>
          <span>L <strong className="text-[#ef4444] font-medium">{formatPrice(activeCandle.low, asset.decimals)}</strong></span>
          <span>C <strong className={activeCandle.close >= activeCandle.open ? 'text-[#10b981] font-medium' : 'text-[#ef4444] font-medium'}>{formatPrice(activeCandle.close, asset.decimals)}</strong></span>
        </div>
      )}

      {/* SVG Canvas */}
      <div className="w-full rounded-xl bg-[#0e1217] border border-white/[0.06] overflow-hidden touch-pan-y">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none cursor-crosshair"
          onMouseMove={handlePointer}
          onMouseLeave={() => setHoverIdx(null)}
          onTouchMove={handlePointer}
          onTouchEnd={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`deltaa-area-${asset.symbol}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isUpOverall ? '#10b981' : '#ef4444'} stopOpacity="0.28" />
              <stop offset="100%" stopColor={isUpOverall ? '#10b981' : '#ef4444'} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid */}
          {yTicks.map((val, i) => {
            const y = toY(val);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 4"
                />
                <text
                  x={width - padRight + 8}
                  y={y + 4}
                  fill="#6e7787"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatPrice(val, asset.decimals)}
                </text>
              </g>
            );
          })}

          {/* Volume bars */}
          {liveCandles.map((c, i) => {
            const x = padLeft + i * stepX + stepX / 2;
            const vh = (c.volume / maxVol) * 28;
            const up = c.close >= c.open;
            return (
              <rect
                key={`v-${i}`}
                x={x - candleW / 2}
                y={padTop + plotH - vh}
                width={candleW}
                height={vh}
                fill={up ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.18)'}
                rx="1"
              />
            );
          })}

          {/* Candles or Area */}
          {chartMode === 'candle' ? (
            liveCandles.map((c, i) => {
              const x = padLeft + i * stepX + stepX / 2;
              const up = c.close >= c.open;
              const color = up ? '#10b981' : '#ef4444';
              const yHigh = toY(c.high);
              const yLow = toY(c.low);
              const yOpen = toY(c.open);
              const yClose = toY(c.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(2, Math.abs(yClose - yOpen));
              return (
                <g key={i}>
                  <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1.2" />
                  <rect
                    x={x - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={bodyH}
                    fill={color}
                    rx="1"
                  />
                </g>
              );
            })
          ) : (
            <g>
              <path d={areaPath.fill} fill={`url(#deltaa-area-${asset.symbol})`} />
              <path
                d={areaPath.line}
                fill="none"
                stroke={isUpOverall ? '#10b981' : '#ef4444'}
                strokeWidth="2"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Live Price Tag */}
          {(() => {
            const liveY = toY(asset.price);
            const tagColor = isUpOverall ? '#10b981' : '#ef4444';
            return (
              <g>
                <line
                  x1={padLeft}
                  y1={liveY}
                  x2={width - padRight}
                  y2={liveY}
                  stroke={tagColor}
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <rect x={width - padRight + 2} y={liveY - 10} width={padRight - 4} height={20} rx="4" fill={tagColor} />
                <text
                  x={width - padRight + padRight / 2}
                  y={liveY + 3.5}
                  textAnchor="middle"
                  fill="#0b0e11"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatPrice(asset.price, asset.decimals)}
                </text>
              </g>
            );
          })()}

          {/* Crosshair */}
          {hoverIdx !== null && liveCandles[hoverIdx] && (() => {
            const cx = padLeft + hoverIdx * stepX + stepX / 2;
            const cy = toY(liveCandles[hoverIdx].close);
            return (
              <g>
                <line x1={cx} y1={padTop} x2={cx} y2={padTop + plotH} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 3" />
                <line x1={padLeft} y1={cy} x2={width - padRight} y2={cy} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 3" />
                <circle cx={cx} cy={cy} r="3.5" fill="#fff" />
              </g>
            );
          })()}
        </svg>
      </div>
    </div>
  );
};
