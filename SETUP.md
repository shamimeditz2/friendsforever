# Friends Forever Association (FFA-17) — Setup & Architecture Guide

## Overview
- **Organization**: Friends Forever Association (FFA-17)
- **Batch**: SSC Batch 2017, Bangladesh
- **Currency & Timezone**: BDT (`৳`), `Asia/Dhaka`
- **Stack**: React 19, TypeScript, Vite, Tailwind CSS v4, Firebase Authentication (Google Sign-In), Cloud Firestore, Firebase Storage, Recharts, XLSX, jsPDF.

## Firebase Configuration
The Firebase web configuration (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, and `firestoreDatabaseId`) is automatically provisioned and loaded from `firebase-applet-config.json` with no manual environment variables required.

## Security Rules & Indexes
- **Firestore Security Rules**: `firestore.rules` (linted with `@firebase/eslint-plugin-security-rules`).
  - Default-deny catch-all at root.
  - Strict PII isolation: member phone, email, and address reside in `/members/{memberId}/private/contact`, readable only by authorized staff.
  - Atomic duplicate transaction ID prevention via `/usedTransactions/{txKey}`.
  - Append-only `/auditLogs` and non-deletable `/deposits` and `/expenses` (corrections use reversal entries).
- **Firebase Storage Rules**: `storage.rules` (enforces file type and 5MB/8MB limits).
- **Composite Indexes**: `firestore.indexes.json`.

## First-Time Super Admin Setup
1. Click **Admin / Moderator Login** in the footer or `More` menu.
2. Sign in with your verified Google account.
3. On initial launch before `systemConfig/bootstrap` exists, complete the **One-Time Super Admin Setup** form to initialize the Super Admin role, default association/payment settings, and 13 default expense categories.
4. Once initialized, add Admins or Moderators from **Admin Management** / **Moderator Management** by entering their Firebase Auth UID and configuring granular permissions.

## Verification Checklist
- Public routes (`Home`, `About Us`, `Members`, `Financials`, `Activities`, `Gallery`, `Events`, `Notice Board`, `Monthly Donations`, `Contact`) work without login.
- Submitting a payment request creates a `pending` request and a PII-free `paymentRequestTrackers/{referenceCode}` entry without modifying deposits or balances.
- Approving a payment request atomically verifies pending status, locks `usedTransactions/{txKey}` to block duplicate TrxIDs, creates the official deposit, updates the snapshot, and records an append-only audit log.
- Reports support Excel (`.xlsx`), CSV (`.csv`), PDF (`.pdf`), and Print output.
