import React, { useState } from 'react';
import { Layers, Wallet } from 'lucide-react';
import type {
  DepositRequest,
  MarketAsset,
  Order,
  PaymentConfig,
  Position,
  TradeHistory,
  UserProfile,
  WalletTransaction,
  WithdrawalRequest,
} from '../types';
import { PositionsHistoryView } from './PositionsHistoryView';
import { WalletView } from './WalletView';

interface Props {
  profile: UserProfile;
  markets: MarketAsset[];
  positions: Position[];
  orders: Order[];
  trades: TradeHistory[];
  globalPayment: PaymentConfig | null;
  clientPayment: PaymentConfig | null;
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  transactions: WalletTransaction[];
  initialSubTab?: 'positions' | 'wallet';
}

export const PortfolioView: React.FC<Props> = ({
  profile,
  markets,
  positions,
  orders,
  trades,
  globalPayment,
  clientPayment,
  deposits,
  withdrawals,
  transactions,
  initialSubTab = 'positions',
}) => {
  const [subTab, setSubTab] = useState<'positions' | 'wallet'>(initialSubTab);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#181b21] border border-white/[0.08] max-w-md">
        <button
          type="button"
          onClick={() => setSubTab('positions')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
            subTab === 'positions'
              ? 'bg-[#ff6600] text-white'
              : 'text-[#9aa4b2] hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Positions &amp; History</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('wallet')}
          className={`min-h-[44px] rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
            subTab === 'wallet'
              ? 'bg-[#ff6600] text-white'
              : 'text-[#9aa4b2] hover:text-white'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Wallet &amp; Funds</span>
        </button>
      </div>

      {subTab === 'positions' ? (
        <PositionsHistoryView
          markets={markets}
          positions={positions}
          orders={orders}
          trades={trades}
          actorUid={profile.uid}
        />
      ) : (
        <WalletView
          profile={profile}
          markets={markets}
          positions={positions}
          globalPayment={globalPayment}
          clientPayment={clientPayment}
          deposits={deposits}
          withdrawals={withdrawals}
          transactions={transactions}
        />
      )}
    </div>
  );
};
