# Security Specification — Al Atawla (العتاولة) Firestore Rules

## 1. Data Invariants
1. **Default Deny**: Every unmatched path is denied (`read, write: if false`).
2. **Admin Identity**: Admin status requires either a verified Firebase Auth token matching the bootstrapped owner email (`nbhkhnvgjtg@gmail.com` with `email_verified == true`) OR existence of `/admins/{request.auth.uid}`.
3. **Public Catalog, Admin Writes**: `/settings/restaurant`, `/categories/{categoryId}`, and `/menuItems/{itemId}` are publicly readable (`get`/`list`) but strictly writable (`create`/`update`/`delete`) only by verified admins.
4. **Menu Item Referential Integrity**: Creating a `MenuItem` requires `categoryId` to exist at `/categories/{categoryId}` (enforced via `exists()` when creating via admin tools; batched seeds use `existsAfter()`).
5. **Order PII Isolation**: `/orders/{orderId}` stores customer name, phone, and address. Public `get` and `list` are strictly forbidden. Only admins or the authenticated order owner (`resource.data.ownerUid == request.auth.uid`) may read orders.
6. **Order Financial & Status Integrity**: Newly created orders must have `status == 'new'`, `total == subtotal + deliveryFee`, `subtotal >= 0`, `deliveryFee >= 0`, `pickup => deliveryFee == 0`, `1 <= items.size() <= 40`, `createdAt == request.time`, and `updatedAt == request.time`. Guest orders cannot include `ownerUid`; signed-in orders must set `ownerUid == request.auth.uid`.
7. **Order Terminal State & Immutability**: Only admins may update orders, and only `['status', 'updatedAt']` may change while preserving all customer, item, and monetary fields.
8. **Private Favorites**: `/users/{userId}/preferences/favorites` is readable/writable strictly by the matching `request.auth.uid == userId`, bounded to `itemIds.size() <= 150`.
9. **No Self-Assigned Admin**: Only existing verified admins can create, update, or delete `/admins/{adminUid}`.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Shadow Field on Order Create**: `{ ..., status: 'new', isPaid: true }` -> rejected by `hasOnly(...)`.
2. **Price Tampering on Order Create**: `{ ..., subtotal: 100, deliveryFee: 20, total: 1 }` -> rejected by `total == subtotal + deliveryFee`.
3. **Pre-Confirmed Order Create**: `{ ..., status: 'completed' }` -> rejected by `status == 'new'`.
4. **Guest Spoofing Owner UID**: unauthenticated create with `ownerUid: 'victim-uid'` -> rejected.
5. **Unauthenticated Order List Scraping**: `list /orders` without auth -> rejected.
6. **Non-Admin User Reading Another Customer's Order**: `get /orders/order-123` where `ownerUid != auth.uid` -> rejected.
7. **Email Spoofing Attack**: token `{ email: 'nbhkhnvgjtg@gmail.com', email_verified: false }` trying to write `/menuItems/x` -> rejected.
8. **Self-Admin Privilege Escalation**: non-admin writing `/admins/{ownUid}` -> rejected.
9. **Oversized ID Poisoning**: creating `/menuItems/` with 200-char ID or invalid chars (`../bad`) -> rejected by `isValidId()`.
10. **Ghost Field on MenuItem Update**: admin or user updating `/menuItems/grill-1` with `{ price: 1, __proto_flag: true }` -> rejected by `hasOnly(...)`.
11. **Client-Spoofed Timestamp**: creating an order or favorite with `createdAt: '2020-01-01'` -> rejected by `== request.time`.
12. **Unbounded Array / DoW Payload**: updating `/users/{uid}/preferences/favorites` with `itemIds` containing 500 elements or non-string first element -> rejected.
