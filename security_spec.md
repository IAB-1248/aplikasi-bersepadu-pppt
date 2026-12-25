# Firestore Security Specification (`audit_logs`)

## Data Invariants
1. Every document in `/audit_logs/{logId}` must contain strictly `email`, `uid`, `action`, and `timestamp` (no extra or shadow fields).
2. `uid` must strictly equal `request.auth.uid` on creation, and `request.auth.token.email_verified` must be `true`.
3. `action` must be one of `'Log masuk'`, `'Log keluar'`, `'Lancarkan Aplikasi PPMIK'`, or `'Lancarkan Aplikasi PMPIAB'`.
4. `timestamp` must equal `request.time` (server timestamp only).
5. `audit_logs` documents are immutable (`update` is denied for all users) and PII (`email`) can only be read (`get` / `list`) or pruned (`delete`) by verified admin `iab-1248@moe-dl.edu.my`.

## Adversarial Test Cases ("Dirty Dozen")
1. Unauthenticated `create` -> `PERMISSION_DENIED`
2. Unauthenticated `get` / `list` -> `PERMISSION_DENIED`
3. Unverified email (`email_verified: false`) `create` -> `PERMISSION_DENIED`
4. Shadow field injection (`{ ..., isAdmin: true }`) -> `PERMISSION_DENIED`
5. Identity spoofing (`uid !== request.auth.uid`) -> `PERMISSION_DENIED`
6. Invalid action string (`action: 'Admin override'`) -> `PERMISSION_DENIED`
7. Client-forged timestamp (`timestamp !== request.time`) -> `PERMISSION_DENIED`
8. Missing required field (`email` omitted) -> `PERMISSION_DENIED`
9. Oversized email (`email.size() > 320`) or poisoned document ID (`logId` > 128 chars or invalid chars) -> `PERMISSION_DENIED`
10. Non-admin `get` or `list` on `/audit_logs` (PII leak attempt) -> `PERMISSION_DENIED`
11. Non-admin `delete` on `/audit_logs` -> `PERMISSION_DENIED`
12. Any `update` on `/audit_logs` (admin or non-admin) -> `PERMISSION_DENIED`
