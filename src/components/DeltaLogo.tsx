import React from 'react';

interface Props {
  compact?: boolean;
  showRegion?: boolean;
}

export const DeltaLogo: React.FC<Props> = ({ compact = false, showRegion = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <img
        src="/delta-mark.png"
        alt="Delta Exchange logo"
        referrerPolicy="no-referrer"
        className={`${compact ? 'w-7 h-7' : 'w-9 h-9'} rounded-lg object-cover shrink-0`}
      />
      <div className="flex items-baseline gap-1.5 leading-none whitespace-nowrap">
        <span className={`${compact ? 'text-[15px]' : 'text-[17px]'} font-bold tracking-tight text-white`}>
          Delta.
        </span>
        <span className={`${compact ? 'text-[14px]' : 'text-[16px]'} font-light tracking-tight text-[#e5e9f0]`}>
          Exchange
        </span>
        {showRegion && (
          <span className="text-[11px] font-light tracking-[0.12em] text-[#8b95a5] pl-1.5 border-l border-white/15">
            INDIA
          </span>
        )}
      </div>
    </div>
  );
};
