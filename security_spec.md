# Deltaa Exchange Security Specification

## Data Invariants
1. Only a verified Google account matching `indrashtraa@gmail.com` (`email_verified == true`) holds Admin privileges.
2. Clients can only read their own profile (`/users/{uid}`), KYC docs, payment override, deposit requests, withdrawal requests, wallet ledger, positions, orders, and trades. Cross-client listing of `/users` is strictly restricted to Admin.
3. Clients cannot modify `accountStatus`, self-approve deposit requests, mutate `wallet_transactions`, or inject arbitrary balance increases.
4. Client KYC auto-verification transition (`PENDING` -> `VERIFIED`) is time-gated server-side using `request.time >= existing().kycSubmittedAt + duration.value(10, 'm')`.
5. Client balance credits are strictly coupled via `get()`/`getAfter()` to an atomic transition of an owned `OPEN` order to `CANCELLED` (refunding exact margin) or an owned `OPEN` position to `CLOSED` (settling margin + realized PnL).
6. All string lengths, ID patterns (`^[a-zA-Z0-9_\-]+$`), numeric bounds, and `request.time` server timestamps are enforced in standalone `isValid*` helpers on both create and update.

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: `{ email: "indrashtraa@gmail.com", email_verified: false }` trying to read `/users`.
2. **Self-Balance Inflation on Profile Create**: Client creating `/users/{uid}` with `balance: 50000`.
3. **Self-Balance Inflation on Profile Update**: Client updating `/users/{uid}` with `balance: 999999` and `lastTxKind: "ADMIN_CREDIT"`.
4. **Account Suspension Bypass**: Client updating `/users/{uid}` with `accountStatus: "ACTIVE"` while suspended.
5. **Early KYC Auto-Verify Bypass**: Client transitioning `kycStatus: "VERIFIED"` only 60 seconds after `kycSubmittedAt`.
6. **Shadow Field Injection**: Client updating `/users/{uid}` with `{ mobile: "9876543210", isAdmin: true }`.
7. **Cross-Client Deposit Read**: Client A listing `/deposit_requests` without `where('uid', '==', uidA)` or reading Client B's deposit.
8. **Self-Approve Deposit**: Client creating `/deposit_requests/{id}` with `status: "APPROVED"` or updating status.
9. **Global Payment Tampering**: Non-admin client writing to `/payment_config/global`.
10. **Client Override Tampering**: Client editing their own `/users/{uid}/payment/override`.
11. **ID Poisoning**: Document ID > 128 chars or containing invalid characters (`../admin`).
12. **Immutable Ledger Tampering**: Anyone trying to update or delete `/wallet_transactions/{id}` or `/trades/{id}`.
