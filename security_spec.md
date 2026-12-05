# Security Specification — ByteBridge Academy

## 1. Data Invariants
1. **Default Deny**: All unmapped paths are denied for read and write.
2. **Verified Writes**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: `/users/{userId}` contains `email` and `phone`. Only the owning user (`request.auth.uid == userId`) or a verified admin may `get` a profile. Blanket `list` is prohibited for students.
4. **No Self-Assigned Admin**: `/users/{userId}` forces `role == 'student'` on create and forbids updating `role`. `/admins/{userId}` forbids all client writes.
5. **Parent Profile Consistency**: Creating an enrollment in `/enrollments/{enrollmentId}` requires an existing `/users/{request.auth.uid}` profile document and `userId == request.auth.uid`.
6. **Strict Initial Status**: Every new enrollment created by a client MUST have `status == 'pending'`.
7. **Terminal State Locking**: Students may edit or cancel an enrollment ONLY while `existing().status == 'pending'`. Once `approved`, `waitlisted`, or `cancelled`, only verified admins may modify the record.
8. **Strict Key & Type Enforcement**: Every write is checked by `isValidUserProfile` or `isValidEnrollment` with `hasAll`, `hasOnly`, `.size()` bounds on every string/list, and `request.time` timestamp validation.
9. **Secure List Queries**: `allow list` on `/enrollments` requires `resource.data.userId == request.auth.uid || isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Role**: `POST /users/{uid}` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
2. **Shadow Ghost Field Injection**: `POST /enrollments/{id}` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: `POST /enrollments/{id}` with `userId: "other_user_uid"` -> `PERMISSION_DENIED`.
4. **Self-Approval Shortcut**: `POST /enrollments/{id}` with `status: "approved"` -> `PERMISSION_DENIED`.
5. **Status Escalation on Update**: Student `PATCH /enrollments/{id}` changing `status` from `"pending"` to `"approved"` -> `PERMISSION_DENIED`.
6. **Terminal State Tampering**: Student `PATCH /enrollments/{id}` modifying `notes` after `status == "cancelled"` -> `PERMISSION_DENIED`.
7. **Fee Tampering**: Student `PATCH /enrollments/{id}` setting `monthlyFee: 0` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: `POST /enrollments/bad..id$with%20spaces` or >128 chars -> `PERMISSION_DENIED`.
9. **Oversized Notes (Denial of Wallet)**: `notes` string of 10,000 characters -> `PERMISSION_DENIED`.
10. **Forged Timestamp**: `createdAt` set to a backdated client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Unverified Admin Email Spoof**: Token with `email: "jaibroreddy@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
12. **Cross-User PII Read / Blanket List**: Student A calling `get(/users/studentB)` or unscoped `list(/enrollments)` -> `PERMISSION_DENIED`.
