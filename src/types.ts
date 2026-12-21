import type { Timestamp } from 'firebase/firestore';

export const ADMIN_EMAIL = 'indrashtraa@gmail.com';
export const KYC_AUTO_VERIFY_MS = 10 * 60 * 1000; // 10 minutes

export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type KycStatus = 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type NavTab = 'home' | 'markets' | 'trade' | 'charts' | 'portfolio' | 'positions' | 'wallet' | 'profile' | 'admin';

export type LastTxKind =
  | 'NONE'
  | 'POSITION_OPEN'
  | 'POSITION_CLOSE'
  | 'ORDER_OPEN'
  | 'ORDER_CANCEL'
  | 'WITHDRAWAL'
  | 'DEPOSIT_APPROVED'
  | 'ADMIN_CREDIT'
  | 'ADMIN_DEBIT';

export interface UserProfile {
  uid: string;
  clientId: string;
  email: string;
  contactEmail: string;
  displayName: string;
  mobile: string;
  photoURL?: string;
  balance: number;
  accountStatus: AccountStatus;
  kycStatus: KycStatus;
  kycSubmittedAt?: Timestamp | null;
  kycVerifiedAt?: Timestamp | null;
  lastTxKind?: LastTxKind;
  lastRefId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PaymentConfig {
  upiId: string;
  payeeName: string;
  qrDataUrl: string;
  updatedAt?: Timestamp;
  updatedBy: string;
}

export interface KycDocs {
  uid: string;
  idDocDataUrl: string;
  selfieDataUrl: string;
  idDocName: string;
  selfieName: string;
  updatedAt?: Timestamp;
}

export interface DepositRequest {
  id: string;
  uid: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  amount: number;
  utr: string;
  upiUsed: string;
  status: RequestStatus;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  processedAt?: Timestamp | null;
}

export interface WithdrawalRequest {
  id: string;
  uid: string;
  clientId: string;
  clientName: string;
  amount: number;
  payoutMethod: 'UPI' | 'BANK';
  payoutDestination: string;
  status: RequestStatus;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  processedAt?: Timestamp | null;
}

export type WalletTxType =
  | 'DEPOSIT'
  | 'WITHDRAWAL'
  | 'WITHDRAWAL_REFUND'
  | 'ADMIN_CREDIT'
  | 'ADMIN_DEBIT'
  | 'TRADE_MARGIN'
  | 'TRADE_PNL'
  | 'ORDER_RELEASE';

export interface WalletTransaction {
  id: string;
  uid: string;
  type: WalletTxType;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  balanceAfter: number;
  note: string;
  createdAt?: Timestamp;
  createdBy: string;
}

export interface Position {
  id: string;
  uid: string;
  clientId: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  margin: number;
  leverage: number;
  notional: number;
  quantity: number;
  entryPrice: number;
  closePrice: number;
  realizedPnl: number;
  status: 'OPEN' | 'CLOSED';
  placedBy: 'CLIENT' | 'ADMIN';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  closedAt?: Timestamp | null;
}

export interface Order {
  id: string;
  uid: string;
  clientId: string;
  symbol: string;
  side: OrderSide;
  orderType: 'LIMIT';
  limitPrice: number;
  margin: number;
  leverage: number;
  notional: number;
  quantity: number;
  status: 'OPEN' | 'FILLED' | 'CANCELLED';
  placedBy: 'CLIENT' | 'ADMIN';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TradeHistory {
  id: string;
  uid: string;
  clientId: string;
  positionId: string;
  symbol: string;
  side: OrderSide;
  action: 'OPEN' | 'CLOSE';
  orderType: OrderType;
  price: number;
  quantity: number;
  margin: number;
  leverage: number;
  notional: number;
  pnl: number;
  executedBy: 'CLIENT' | 'ADMIN';
  createdAt?: Timestamp;
}

export type MarketCategory = 'Crypto' | 'US Stocks' | 'Indices' | 'Equities' | 'Commodities';

export interface MarketAsset {
  symbol: string;
  name: string;
  category: MarketCategory;
  price: number;
  open24h: number;
  high24h: number;
  low24h: number;
  changePct24h: number;
  volumeLabel: string;
  decimals: number;
  maxLeverage: number;
  sparkline: number[];
  yahooSymbol?: string;
  currency?: 'USD' | 'INR';
}

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
