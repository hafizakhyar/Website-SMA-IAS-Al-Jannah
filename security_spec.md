# Security Specification — Portal Arsip SMA Negeri 1 Nusantara

## 1. Data Invariants
- Every document in `/archives/{archiveId}` must have a valid `archiveId` (`^[a-zA-Z0-9_-]+$`, length <= 128), valid `tahunAjaran` (`^\d{4}/\d{4}$`), valid `semester` (`Ganjil` | `Genap`), bounded strings matching `firebase-blueprint.json`, `kataKunci` list with at most 15 string items, `authorUid == request.auth.uid`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
- Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) with Admin privilege (`isAdmin()`, defined via `/admins/$(request.auth.uid)` or verified bootstrap admin `hafizakhyar31@guru.sma.belajar.id`) may create, update, or delete `/archives/{archiveId}` and `/portalSync/{syncId}`.
- Authenticated users (`isSignedIn()` with verified email or author/admin) can read non-PII archive catalog metadata; unauthenticated traffic is denied by default (`match /{document=**} { allow read, write: if false; }`).
- `createdAt` and `authorUid` are immutable on `/archives/{archiveId}` updates.
- PII isolation: `/admins/{adminUid}` containing admin email is readable only by the owner (`request.auth.uid == adminUid`) or an existing admin (`isAdmin()`), never by arbitrary users.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/list on `/archives` (`request.auth == null`).
2. Unauthenticated write on `/archives/arc-test`.
3. Non-admin verified user attempting `create` on `/archives/arc-test`.
4. Admin attempting `create` with spoofed `authorUid != request.auth.uid`.
5. Admin attempting `create` with shadow/ghost field `isVerified: true`.
6. Admin attempting `create` with client-forged `createdAt` (`createdAt != request.time`).
7. Admin attempting `create` with unverified email (`request.auth.token.email_verified == false`).
8. Admin attempting `create` with invalid document ID containing `/` or >128 chars.
9. Admin attempting `create` with `judul` exceeding 180 chars or `isiDokumen` > 25000 chars.
10. Admin attempting `create` with `kataKunci` exceeding 15 items or non-string first element.
11. Admin attempting `update` modifying immutable `createdAt` or `authorUid`.
12. Non-admin attempting to self-promote by creating `/admins/{uid}` with `role: 'admin'`.
