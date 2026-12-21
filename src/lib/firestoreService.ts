import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeUnrealizedPnl, round2 } from './markets';
import type {
  AccountStatus,
  DepositRequest,
  KycStatus,
  Order,
  OrderSide,
  OrderType,
  PaymentConfig,
  Position,
  UserProfile,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function makeClientId(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const code = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `DLT-${code}`;
}

export interface ClientContactPrefill {
  mobile?: string;
  contactEmail?: string;
}

export async function ensureUserProfile(user: User, prefill?: ClientContactPrefill): Promise<void> {
  const path = `users/${user.uid}`;
  const cleanMobile = (prefill?.mobile || '').trim().slice(0, 24);
  const cleanContactEmail = (prefill?.contactEmail || '').trim().slice(0, 160);
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const email = (user.email || '').slice(0, 160);
      await setDoc(ref, {
        uid: user.uid,
        clientId: makeClientId(user.uid),
        email,
        contactEmail: cleanContactEmail || email,
        displayName: (user.displayName || email.split('@')[0] || 'Trader').slice(0, 120),
        mobile: cleanMobile,
        photoURL: (user.photoURL || '').slice(0, 512),
        balance: 0,
        accountStatus: 'ACTIVE',
        kycStatus: 'NOT_SUBMITTED',
        lastTxKind: 'NONE',
        lastRefId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (cleanMobile || cleanContactEmail) {
      const existing = snap.data() as Partial<UserProfile>;
      const nextMobile = cleanMobile || existing.mobile || '';
      const nextEmail = cleanContactEmail || existing.contactEmail || existing.email || '';
      if (nextMobile !== (existing.mobile || '') || nextEmail !== (existing.contactEmail || '')) {
        await updateDoc(ref, {
          mobile: nextMobile.slice(0, 24),
          contactEmail: nextEmail.slice(0, 160),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateClientContactProfile(
  uid: string,
  mobile: string,
  contactEmail: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      mobile: mobile.trim().slice(0, 24),
      contactEmail: contactEmail.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitClientKyc(params: {
  uid: string;
  mobile: string;
  contactEmail: string;
  idDocDataUrl: string;
  selfieDataUrl: string;
  idDocName: string;
  selfieName: string;
}): Promise<void> {
  const { uid, mobile, contactEmail, idDocDataUrl, selfieDataUrl, idDocName, selfieName } = params;
  try {
    // 1. Save contact profile first if modified
    await updateDoc(doc(db, 'users', uid), {
      mobile: mobile.trim().slice(0, 24),
      contactEmail: contactEmail.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
    // 2. Store compressed KYC docs in private subcollection
    await setDoc(doc(db, 'users', uid, 'kyc', 'docs'), {
      uid,
      idDocDataUrl,
      selfieDataUrl,
      idDocName: idDocName.slice(0, 120),
      selfieName: selfieName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    // 3. Mark KYC PENDING with server timestamp (enforces 10-minute lock in rules)
    await updateDoc(doc(db, 'users', uid), {
      kycStatus: 'PENDING',
      kycSubmittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/kyc/docs`);
  }
}

export async function tryAutoVerifyKyc(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      kycStatus: 'VERIFIED',
      kycVerifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Silently ignore if server time hasn't quite crossed 10m boundary yet
    console.warn('Auto-verify check deferred:', error instanceof Error ? error.message : String(error));
  }
}

export async function placeTradeOrder(params: {
  targetUid: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  margin: number;
  leverage: number;
  execPrice: number;
  placedBy: 'CLIENT' | 'ADMIN';
  actorUid: string;
}): Promise<{ id: string; kind: 'POSITION' | 'ORDER' }> {
  const { targetUid, symbol, side, orderType, leverage, execPrice, placedBy, actorUid } = params;
  const margin = round2(params.margin);
  if (margin <= 0 || !Number.isFinite(margin)) throw new Error('Enter a valid margin amount.');
  if (execPrice <= 0 || !Number.isFinite(execPrice)) throw new Error('Enter a valid execution price.');
  if (leverage < 1 || leverage > 100) throw new Error('Leverage must be between 1x and 100x.');

  const notional = round2(margin * leverage);
  const quantity = Number((notional / execPrice).toFixed(6));

  try {
    return await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', targetUid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Client account not found.');
      const profile = userSnap.data() as UserProfile;

      if (placedBy === 'CLIENT' && profile.accountStatus !== 'ACTIVE') {
        throw new Error('Your account is currently suspended. Contact support.');
      }
      if (profile.balance < margin) {
        throw new Error('Insufficient available balance for this margin.');
      }

      const newBalance = round2(profile.balance - margin);
      const txId = makeId('tx');

      if (orderType === 'MARKET') {
        const posId = makeId('pos');
        const tradeId = makeId('trd');

        tx.set(doc(db, 'positions', posId), {
          id: posId,
          uid: targetUid,
          clientId: profile.clientId,
          symbol: symbol.slice(0, 24),
          side,
          orderType: 'MARKET',
          margin,
          leverage,
          notional,
          quantity,
          entryPrice: execPrice,
          closePrice: 0,
          realizedPnl: 0,
          status: 'OPEN',
          placedBy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'trades', tradeId), {
          id: tradeId,
          uid: targetUid,
          clientId: profile.clientId,
          positionId: posId,
          symbol: symbol.slice(0, 24),
          side,
          action: 'OPEN',
          orderType: 'MARKET',
          price: execPrice,
          quantity,
          margin,
          leverage,
          notional,
          pnl: 0,
          executedBy: placedBy,
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'wallet_transactions', txId), {
          id: txId,
          uid: targetUid,
          type: 'TRADE_MARGIN',
          direction: 'DEBIT',
          amount: margin,
          balanceAfter: newBalance,
          note: `${side} ${symbol} ${leverage}x margin locked${placedBy === 'ADMIN' ? ' (by Admin)' : ''}`.slice(0, 240),
          createdAt: serverTimestamp(),
          createdBy: actorUid,
        });

        tx.update(userRef, {
          balance: newBalance,
          lastTxKind: 'POSITION_OPEN',
          lastRefId: posId,
          updatedAt: serverTimestamp(),
        });

        return { id: posId, kind: 'POSITION' as const };
      }

      // LIMIT order
      const ordId = makeId('ord');
      tx.set(doc(db, 'orders', ordId), {
        id: ordId,
        uid: targetUid,
        clientId: profile.clientId,
        symbol: symbol.slice(0, 24),
        side,
        orderType: 'LIMIT',
        limitPrice: execPrice,
        margin,
        leverage,
        notional,
        quantity,
        status: 'OPEN',
        placedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid: targetUid,
        type: 'TRADE_MARGIN',
        direction: 'DEBIT',
        amount: margin,
        balanceAfter: newBalance,
        note: `Limit ${side} ${symbol} @ ${execPrice} (${leverage}x)${placedBy === 'ADMIN' ? ' (by Admin)' : ''}`.slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: 'ORDER_OPEN',
        lastRefId: ordId,
        updatedAt: serverTimestamp(),
      });

      return { id: ordId, kind: 'ORDER' as const };
    });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('Insufficient') ||
      error.message.includes('suspended') ||
      error.message.includes('Enter a valid')
    )) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'positions/orders');
  }
}

export async function closePosition(params: {
  positionId: string;
  closePrice: number;
  executedBy: 'CLIENT' | 'ADMIN';
  actorUid: string;
}): Promise<number> {
  const { positionId, closePrice, executedBy, actorUid } = params;
  if (closePrice <= 0 || !Number.isFinite(closePrice)) throw new Error('Invalid close price.');

  try {
    return await runTransaction(db, async (tx) => {
      const posRef = doc(db, 'positions', positionId);
      const posSnap = await tx.get(posRef);
      if (!posSnap.exists()) throw new Error('Position not found.');
      const pos = posSnap.data() as Position;
      if (pos.status !== 'OPEN') throw new Error('Position is already closed.');

      const userRef = doc(db, 'users', pos.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Client account not found.');
      const profile = userSnap.data() as UserProfile;

      const rawPnl = computeUnrealizedPnl(pos.side, pos.entryPrice, closePrice, pos.quantity);
      const cappedPayout = Math.min(pos.margin * 20, Math.max(0, round2(pos.margin + rawPnl)));
      const realizedPnl = round2(cappedPayout - pos.margin);
      const newBalance = round2(profile.balance + cappedPayout);
      const tradeId = makeId('trd');
      const txId = makeId('tx');

      tx.update(posRef, {
        status: 'CLOSED',
        closePrice,
        realizedPnl,
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'trades', tradeId), {
        id: tradeId,
        uid: pos.uid,
        clientId: pos.clientId,
        positionId: pos.id,
        symbol: pos.symbol,
        side: pos.side,
        action: 'CLOSE',
        orderType: pos.orderType,
        price: closePrice,
        quantity: pos.quantity,
        margin: pos.margin,
        leverage: pos.leverage,
        notional: pos.notional,
        pnl: realizedPnl,
        executedBy,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid: pos.uid,
        type: 'TRADE_PNL',
        direction: 'CREDIT',
        amount: cappedPayout,
        balanceAfter: newBalance,
        note: `Closed ${pos.side} ${pos.symbol} @ ${closePrice} (PnL: ${realizedPnl >= 0 ? '+' : ''}${realizedPnl})`.slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: 'POSITION_CLOSE',
        lastRefId: pos.id,
        updatedAt: serverTimestamp(),
      });

      return realizedPnl;
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already closed') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `positions/${positionId}`);
  }
}

export async function cancelLimitOrder(params: {
  orderId: string;
  actorUid: string;
  byAdmin: boolean;
}): Promise<void> {
  const { orderId, actorUid, byAdmin } = params;
  try {
    await runTransaction(db, async (tx) => {
      const ordRef = doc(db, 'orders', orderId);
      const ordSnap = await tx.get(ordRef);
      if (!ordSnap.exists()) throw new Error('Order not found.');
      const ord = ordSnap.data() as Order;
      if (ord.status !== 'OPEN') throw new Error('Order is no longer open.');

      const userRef = doc(db, 'users', ord.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Client account not found.');
      const profile = userSnap.data() as UserProfile;

      const newBalance = round2(profile.balance + ord.margin);
      const txId = makeId('tx');

      tx.update(ordRef, {
        status: 'CANCELLED',
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid: ord.uid,
        type: 'ORDER_RELEASE',
        direction: 'CREDIT',
        amount: ord.margin,
        balanceAfter: newBalance,
        note: `Cancelled limit ${ord.side} ${ord.symbol}${byAdmin ? ' (by Admin)' : ''} margin refunded`.slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: 'ORDER_CANCEL',
        lastRefId: ord.id,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('no longer open') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function submitDepositRequest(params: {
  profile: UserProfile;
  amount: number;
  utr: string;
  upiUsed: string;
}): Promise<string> {
  const { profile, utr, upiUsed } = params;
  const amount = round2(params.amount);
  if (amount <= 0 || !Number.isFinite(amount)) throw new Error('Enter a valid deposit amount.');
  const cleanUtr = utr.trim().slice(0, 64);
  if (cleanUtr.length < 4) throw new Error('Enter a valid UTR / reference code (at least 4 characters).');

  const id = makeId('dep');
  try {
    await setDoc(doc(db, 'deposit_requests', id), {
      id,
      uid: profile.uid,
      clientId: profile.clientId,
      clientName: profile.displayName.slice(0, 120),
      clientEmail: (profile.contactEmail || profile.email).slice(0, 160),
      amount,
      utr: cleanUtr,
      upiUsed: (upiUsed || 'Custom QR').slice(0, 120),
      status: 'PENDING',
      note: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deposit_requests/${id}`);
  }
}

export async function submitWithdrawalRequest(params: {
  uid: string;
  amount: number;
  payoutMethod: 'UPI' | 'BANK';
  payoutDestination: string;
}): Promise<string> {
  const { uid, payoutMethod, payoutDestination } = params;
  const amount = round2(params.amount);
  if (amount <= 0 || !Number.isFinite(amount)) throw new Error('Enter a valid withdrawal amount.');
  const dest = payoutDestination.trim().slice(0, 200);
  if (dest.length < 3) throw new Error('Enter a valid UPI ID or bank account details.');

  const reqId = makeId('wdl');
  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Account not found.');
      const profile = userSnap.data() as UserProfile;

      if (profile.accountStatus !== 'ACTIVE') {
        throw new Error('Your account is currently suspended.');
      }
      if (profile.balance < amount) {
        throw new Error('Insufficient available balance for this payout.');
      }

      const newBalance = round2(profile.balance - amount);
      const txId = makeId('tx');

      tx.set(doc(db, 'withdrawal_requests', reqId), {
        id: reqId,
        uid,
        clientId: profile.clientId,
        clientName: profile.displayName.slice(0, 120),
        amount,
        payoutMethod,
        payoutDestination: dest,
        status: 'PENDING',
        note: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid,
        type: 'WITHDRAWAL',
        direction: 'DEBIT',
        amount,
        balanceAfter: newBalance,
        note: `Payout request via ${payoutMethod} (${dest})`.slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: uid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: 'WITHDRAWAL',
        lastRefId: reqId,
        updatedAt: serverTimestamp(),
      });
    });
    return reqId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Insufficient') || error.message.includes('suspended'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `withdrawal_requests/${reqId}`);
  }
}

// ---------------------------------------------------------------------------
// Admin Operations (strictly protected by indrashtraa@gmail.com rules)
// ---------------------------------------------------------------------------
export async function saveGlobalPaymentConfig(
  adminUid: string,
  config: Pick<PaymentConfig, 'upiId' | 'payeeName' | 'qrDataUrl'>
): Promise<void> {
  const path = 'payment_config/global';
  try {
    await setDoc(doc(db, 'payment_config', 'global'), {
      upiId: config.upiId.trim().slice(0, 120),
      payeeName: config.payeeName.trim().slice(0, 120),
      qrDataUrl: config.qrDataUrl || '',
      updatedAt: serverTimestamp(),
      updatedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGlobalPaymentConfig(): Promise<void> {
  const path = 'payment_config/global';
  try {
    await deleteDoc(doc(db, 'payment_config', 'global'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveClientPaymentOverride(
  adminUid: string,
  clientUid: string,
  config: Pick<PaymentConfig, 'upiId' | 'payeeName' | 'qrDataUrl'>
): Promise<void> {
  const path = `users/${clientUid}/payment/override`;
  try {
    await setDoc(doc(db, 'users', clientUid, 'payment', 'override'), {
      upiId: config.upiId.trim().slice(0, 120),
      payeeName: config.payeeName.trim().slice(0, 120),
      qrDataUrl: config.qrDataUrl || '',
      updatedAt: serverTimestamp(),
      updatedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteClientPaymentOverride(clientUid: string): Promise<void> {
  const path = `users/${clientUid}/payment/override`;
  try {
    await deleteDoc(doc(db, 'users', clientUid, 'payment', 'override'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function approveDepositRequest(
  adminUid: string,
  depositId: string,
  note = 'Approved'
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const depRef = doc(db, 'deposit_requests', depositId);
      const depSnap = await tx.get(depRef);
      if (!depSnap.exists()) throw new Error('Deposit request not found.');
      const dep = depSnap.data() as DepositRequest;
      if (dep.status !== 'PENDING') throw new Error('Deposit request already processed.');

      const userRef = doc(db, 'users', dep.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Client account not found.');
      const profile = userSnap.data() as UserProfile;

      const newBalance = round2(profile.balance + dep.amount);
      const txId = makeId('tx');

      tx.update(depRef, {
        status: 'APPROVED',
        note: note.trim().slice(0, 240),
        processedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid: dep.uid,
        type: 'DEPOSIT',
        direction: 'CREDIT',
        amount: dep.amount,
        balanceAfter: newBalance,
        note: `UPI Deposit Approved · UTR ${dep.utr}`.slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: adminUid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: 'DEPOSIT_APPROVED',
        lastRefId: dep.id,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `deposit_requests/${depositId}`);
  }
}

export async function rejectDepositRequest(
  depositId: string,
  note = 'UTR not matched'
): Promise<void> {
  const path = `deposit_requests/${depositId}`;
  try {
    await updateDoc(doc(db, 'deposit_requests', depositId), {
      status: 'REJECTED',
      note: note.trim().slice(0, 240),
      processedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function processWithdrawalRequest(params: {
  adminUid: string;
  withdrawalId: string;
  action: 'APPROVE' | 'REJECT';
  note: string;
}): Promise<void> {
  const { adminUid, withdrawalId, action, note } = params;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'withdrawal_requests', withdrawalId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Withdrawal request not found.');
      const w = snap.data() as {
        uid: string;
        amount: number;
        status: string;
        payoutDestination: string;
      };
      if (w.status !== 'PENDING') throw new Error('Withdrawal request already processed.');

      if (action === 'APPROVE') {
        tx.update(ref, {
          status: 'APPROVED',
          note: (note || 'Paid out').trim().slice(0, 240),
          processedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const userRef = doc(db, 'users', w.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Client account not found.');
        const profile = userSnap.data() as UserProfile;
        const newBalance = round2(profile.balance + w.amount);
        const txId = makeId('tx');

        tx.update(ref, {
          status: 'REJECTED',
          note: (note || 'Rejected — refunded to wallet').trim().slice(0, 240),
          processedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'wallet_transactions', txId), {
          id: txId,
          uid: w.uid,
          type: 'WITHDRAWAL_REFUND',
          direction: 'CREDIT',
          amount: w.amount,
          balanceAfter: newBalance,
          note: `Payout rejected & refunded (${w.payoutDestination})`.slice(0, 240),
          createdAt: serverTimestamp(),
          createdBy: adminUid,
        });
        tx.update(userRef, {
          balance: newBalance,
          lastTxKind: 'ADMIN_CREDIT',
          lastRefId: withdrawalId,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawal_requests/${withdrawalId}`);
  }
}

export async function adminAdjustBalance(params: {
  adminUid: string;
  clientUid: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  note: string;
}): Promise<void> {
  const { adminUid, clientUid, direction, note } = params;
  const amount = round2(params.amount);
  if (amount <= 0 || !Number.isFinite(amount)) throw new Error('Enter a valid positive amount.');

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', clientUid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Client account not found.');
      const profile = userSnap.data() as UserProfile;

      if (direction === 'DEBIT' && profile.balance < amount) {
        throw new Error('Cannot deduct more than client available balance.');
      }

      const newBalance = round2(
        direction === 'CREDIT' ? profile.balance + amount : profile.balance - amount
      );
      const txId = makeId('tx');

      tx.set(doc(db, 'wallet_transactions', txId), {
        id: txId,
        uid: clientUid,
        type: direction === 'CREDIT' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
        direction,
        amount,
        balanceAfter: newBalance,
        note: (note.trim() || (direction === 'CREDIT' ? 'Admin credit' : 'Admin deduction')).slice(0, 240),
        createdAt: serverTimestamp(),
        createdBy: adminUid,
      });

      tx.update(userRef, {
        balance: newBalance,
        lastTxKind: direction === 'CREDIT' ? 'ADMIN_CREDIT' : 'ADMIN_DEBIT',
        lastRefId: txId,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Cannot deduct')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${clientUid}`);
  }
}

export async function adminUpdateClientProfile(params: {
  clientUid: string;
  displayName: string;
  mobile: string;
  contactEmail: string;
  kycStatus: KycStatus;
  accountStatus: AccountStatus;
}): Promise<void> {
  const { clientUid, displayName, mobile, contactEmail, kycStatus, accountStatus } = params;
  const path = `users/${clientUid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: displayName.trim().slice(0, 120),
      mobile: mobile.trim().slice(0, 24),
      contactEmail: contactEmail.trim().slice(0, 160),
      kycStatus,
      accountStatus,
      updatedAt: serverTimestamp(),
    };
    if (kycStatus === 'VERIFIED') {
      payload.kycVerifiedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'users', clientUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetClientKycStatus(
  clientUid: string,
  kycStatus: KycStatus
): Promise<void> {
  const path = `users/${clientUid}`;
  try {
    const payload: Record<string, unknown> = {
      kycStatus,
      updatedAt: serverTimestamp(),
    };
    if (kycStatus === 'VERIFIED') {
      payload.kycVerifiedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'users', clientUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

