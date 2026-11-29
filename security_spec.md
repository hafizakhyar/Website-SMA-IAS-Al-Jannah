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

## 3. TeacherPhoto Invariants & Additional Dirty Dozen (`/teacherPhotos/{teacherId}`)
- Every document in `/teacherPhotos/{teacherId}` must have a valid `teacherId` matching the document path ID (`^[a-zA-Z0-9_-]+$`, length <= 128), valid `namaGuru` (2..140 chars), valid `fotoDataUrl` (<= 250000 chars, matching `^(data:image/(jpeg|png|webp);base64,|https://|/api/archives/files/).*`), `mimeType` in `['image/jpeg', 'image/png', 'image/webp']`, `sizeBytes` in `1..200000`, `authorUid == request.auth.uid`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
- Zero PII is stored inside `/teacherPhotos/{teacherId}` (no email, phone, or home address).
- Only verified Admins (`isAdmin()`) may create, update, or delete `/teacherPhotos/{teacherId}`.
- Immutable fields on update: `teacherId`, `authorUid`, and `createdAt`.
- Additional Dirty Dozen rejection checks (Expected: `PERMISSION_DENIED`):
  1. Unauthenticated read or write on `/teacherPhotos/tch-1`.
  2. Verified non-admin user attempting `create`, `update`, or `delete` on `/teacherPhotos/tch-1`.
  3. Admin attempting `create` with mismatched `teacherId` vs path parameter.
  4. Admin attempting `create` with unverified `email_verified == false` or spoofed `authorUid != request.auth.uid`.
  5. Admin attempting `create` with `fotoDataUrl` exceeding 250000 chars or `javascript:` URI scheme.
  6. Admin attempting `update` modifying immutable `createdAt`, `authorUid`, or `teacherId`, or injecting a shadow field (`isVerified: true`).

## 4. StudentPhoto Invariants & Additional Dirty Dozen (`/studentPhotos/{studentId}`)
- Every document in `/studentPhotos/{studentId}` must have a valid `studentId` matching the document path ID (`^[a-zA-Z0-9_-]+$`, length <= 128), valid `namaSiswa` (2..140 chars), optional `kelas` (<= 60 chars), valid `fotoDataUrl` (<= 250000 chars, matching `^(data:image/(jpeg|png|webp);base64,|https://|/api/archives/files/).*`), `mimeType` in `['image/jpeg', 'image/png', 'image/webp']`, `sizeBytes` in `1..200000`, `authorUid == request.auth.uid`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
- Zero PII is stored inside `/studentPhotos/{studentId}` (no NIS/NISN, parent phone, student email, birth date, or home address).
- Only verified Admins (`isAdmin()`) may create, update, or delete `/studentPhotos/{studentId}`.
- Immutable fields on update: `studentId`, `authorUid`, and `createdAt`.
- Additional Dirty Dozen rejection checks (Expected: `PERMISSION_DENIED`):
  1. Unauthenticated read or write on `/studentPhotos/std-1`.
  2. Verified non-admin user attempting `create`, `update`, or `delete` on `/studentPhotos/std-1`.
  3. Admin attempting `create` with mismatched `studentId` vs path parameter.
  4. Admin attempting `create` with unverified `email_verified == false` or spoofed `authorUid != request.auth.uid`.
  5. Admin attempting `create` with `fotoDataUrl` exceeding 250000 chars or `javascript:` URI scheme.
  6. Admin attempting `update` modifying immutable `createdAt`, `authorUid`, or `studentId`, or injecting a shadow field (`isVerified: true`).

## 5. GalleryDocument & Archive Preview Invariants (`/galleryItems/{galleryId}`, `/archives/{archiveId}`)
- `/archives/{archiveId}` optionally includes `fileSizeBytes` (0..52428800) and `previewImageUrl` (5..250000 chars, matching `^(data:image/(jpeg|png|webp);base64,|https://|/api/archives/files/|/src/assets/images/).*`) for visual Document Gallery thumbnails.
- Every document in `/galleryItems/{galleryId}` must have a valid `galleryId` matching the document path ID (`^[a-zA-Z0-9_-]+$`, length 2..128), valid `judul` (2..180 chars), `acara` (2..180 chars), `tanggal` (`YYYY-MM-DD`), `kategori`, `tahunAjaran` (`YYYY/YYYY`), `semester` (`Ganjil` | `Genap`), `fotografer` (2..120 chars), `akses` (`Orang Tua & Staf` | `Publik`), `jenisItem` (`Foto Dokumentasi` | `Dokumen & Berkas`), safe `imageUrl` (<= 250000 chars), `deskripsi` (<= 1000 chars), `jumlahFoto` (1..500), optional bounded `fileName`/`mimeType`/`ukuranLabel`/`fileDownloadUrl`, `authorUid == request.auth.uid`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
- Only verified authenticated users (`isVerifiedUser()`) creating for themselves (`authorUid == request.auth.uid`) or verified Admins (`isAdmin()`) may manage `/galleryItems/{galleryId}`. Listing without `authorUid == request.auth.uid` is restricted to `isBootstrapAdmin()`.
- Immutable fields on `/galleryItems/{galleryId}` updates: `galleryId`, `authorUid`, and `createdAt`.
- Additional Dirty Dozen rejection checks (Expected: `PERMISSION_DENIED`):
  1. Unauthenticated read or write on `/galleryItems/gal-1`.
  2. Verified user attempting `create` on `/galleryItems/gal-1` with unverified email or spoofed `authorUid != request.auth.uid`.
  3. Verified user attempting `create` with mismatched `galleryId` vs path parameter.
  4. Verified user attempting `create` with `imageUrl` using `javascript:` scheme or > 250000 chars, or invalid `jenisItem`.
  5. Verified user attempting `update` or `delete` on another author's document without admin privileges.
  6. User attempting `update` modifying immutable `createdAt`, `authorUid`, or `galleryId`, or injecting undeclared fields (`isApproved: true`).

