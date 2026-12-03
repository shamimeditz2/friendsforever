# FFA-17 Security Specification (Payload-First TDD)

## 1. Core Data Invariants
1. **No Self-Assigned Privilege Escalation**: Anonymous or authenticated users cannot write `role: 'super_admin'` or `role: 'admin'` on `/users/{uid}` unless they are already an authorized Super Admin (or claiming the one-time uninitialized `systemConfig/bootstrap` with a verified email matching the owner).
2. **PII Isolation**: Member phone numbers, emails, and residential addresses are stored in `/members/{memberId}/private/contact` and strictly denied to anonymous or non-staff readers.
3. **Manual Verification Financial Integrity**: Creating a `/paymentRequests/{requestId}` document NEVER creates a `/deposits/{depositId}` document. Only an authorized financial reviewer (`super_admin`, `admin`, or `moderator` with `approve_payments`) can atomically update a `pending` request, claim `/usedTransactions/{txKey}`, create the official `/deposits/{depositId}`, and log an `/auditLogs/{logId}` entry.
4. **No Silent Financial Deletion & No Manual Balance Tampering**: `/deposits`, `/expenses`, `/usedTransactions`, and `/auditLogs` deny `delete` unconditionally. Corrections use reversal entries (`isReversal: true`).
5. **Strict Server Timestamps & Volumetric Bounds**: All `createdAt`, `submittedAt`, `timestamp` fields are validated against `request.time`. All strings, IDs, and arrays enforce strict `.size()` and regex limits.
6. **Zero Blanket Scraping**: Public `list` queries on `/members` require `resource.data.publicVisibility == true && resource.data.status == 'active'`. `/paymentRequests`, `/notifications`, and `/auditLogs` forbid public `list` completely.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Elevation to Super Admin**: Unprivileged user writes `/users/{uid}` with `{ role: "super_admin", status: "active" }`.
2. **Unverified Email Admin Spoof**: User with `email_verified: false` attempts admin write on `/deposits/dep_1`.
3. **Anonymous PII Scraping**: Anonymous user reads `/members/FFA-001/private/contact`.
4. **Public Payment Request Enumeration**: Anonymous user executes `list` on `/paymentRequests`.
5. **Fake Pre-Approved Payment Request**: Public user creates `/paymentRequests/req_1` with `{ status: "approved" }`.
6. **Negative / Zero Amount Injection**: Staff or user creates deposit or payment request with `{ amount: -500, amountPoisha: -50000 }`.
7. **Shadow Field Injection**: Authenticated user updates `/members/FFA-001` including an undeclared ghost field `{ isVerifiedAdmin: true }`.
8. **Duplicate Transaction ID Replay**: Staff attempts to overwrite or update `/usedTransactions/bKash_TX123` to reuse a transaction ID.
9. **Audit Log Tampering / Deletion**: Admin or Moderator attempts `update` or `delete` on `/auditLogs/log_1`.
10. **Deposit Deletion**: Admin or Super Admin attempts `delete` on `/deposits/dep_1`.
11. **1MB Resource Poisoning**: User attempts to write a 5,000-character string into document ID or `remarks` field.
12. **Moderator Escalation**: Moderator attempts to modify `/users/admin_uid` or `/paymentSettings/accounts`.
