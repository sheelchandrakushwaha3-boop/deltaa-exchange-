import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#f59e0b] px-4 py-2 text-xs font-semibold text-[#1c1917] shadow-lg pt-safe">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline — showing cached data</span>
    </div>
  );
};
