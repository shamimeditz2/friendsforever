import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AssociationEvent,
  AssociationSettings,
  AuditLog,
  BLOOD_GROUPS,
  BOOTSTRAPPED_OWNER_EMAIL,
  BackupSettings,
  ContributionType,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_ASSOCIATION_SETTINGS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_MODERATOR_PERMISSIONS,
  DEFAULT_PAYMENT_SETTINGS,
  Deposit,
  DriveFileRecord,
  DriveOrganizationConfig,
  Expense,
  ExpenseCategory,
  GalleryAlbum,
  MemberPrivateContact,
  MemberPublic,
  Notice,
  PaymentMethod,
  PaymentRequest,
  PaymentRequestTracker,
  PaymentSettings,
  PermissionKey,
  PushSubscriptionDoc,
  SocialActivity,
  UserAccount,
  UserRole,
} from '../types/ffa';
import {
  buildTxKey,
  fromPoisha,
  generateId,
  generatePaymentReference,
  maskPhoneHint,
  sanitizeExternalUrl,
  sanitizeMediaRef,
  sanitizeText,
  toPoisha,
} from './formatters';
import { computeFinancialSummary } from './financialService';

export interface ActorInfo {
  uid: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin' | 'moderator';
}

function buildAuditEntry(
  actor: ActorInfo,
  action: string,
  module: string,
  recordId: string,
  previousData?: unknown,
  newData?: unknown,
  reason?: string
): { id: string; payload: AuditLog } {
  const logId = generateId('LOG');
  const payload: AuditLog = {
    logId,
    userId: actor.uid,
    userName: sanitizeText(actor.name || actor.email || 'Staff', 120),
    role: actor.role,
    action: sanitizeText(action, 80),
    module: sanitizeText(module, 60),
    recordId: sanitizeText(recordId, 128),
    timestamp: serverTimestamp(),
  };
  if (previousData !== undefined) {
    payload.previousData = JSON.stringify(previousData).slice(0, 3900);
  }
  if (newData !== undefined) {
    payload.newData = JSON.stringify(newData).slice(0, 3900);
  }
  if (reason) {
    payload.reason = sanitizeText(reason, 400);
  }
  return { id: logId, payload };
}

async function recalculateAndWriteSnapshot(
  actorUid: string,
  extraDeposit?: Deposit,
  extraExpense?: Expense
): Promise<void> {
  const [depSnap, expSnap] = await Promise.all([
    getDocs(collection(db, 'deposits')),
    getDocs(collection(db, 'expenses')),
  ]);

  const deposits = depSnap.docs.map((d) => d.data() as Deposit);
  const expenses = expSnap.docs.map((d) => d.data() as Expense);

  if (extraDeposit) {
    const idx = deposits.findIndex((d) => d.depositId === extraDeposit.depositId);
    if (idx >= 0) deposits[idx] = extraDeposit;
    else deposits.push(extraDeposit);
  }
  if (extraExpense) {
    const idx = expenses.findIndex((e) => e.expenseId === extraExpense.expenseId);
    if (idx >= 0) expenses[idx] = extraExpense;
    else expenses.push(extraExpense);
  }

  const summary = computeFinancialSummary(deposits, expenses);

  await setDoc(doc(db, 'financialSnapshots', 'summary'), {
    totalApprovedDepositsPoisha: summary.totalApprovedDepositsPoisha,
    totalApprovedExpensesPoisha: summary.totalApprovedExpensesPoisha,
    availableBalancePoisha: summary.availableBalancePoisha,
    totalApprovedDeposits: summary.totalApprovedDeposits,
    totalApprovedExpenses: summary.totalApprovedExpenses,
    availableBalance: summary.availableBalance,
    totalContributionsCount: summary.approvedDepositsCount,
    totalExpensesCount: summary.approvedExpensesCount,
    updatedAt: serverTimestamp(),
    updatedBy: actorUid,
  });
}

// =========================================================
// 1. ONE-TIME TRUSTED SUPER ADMIN SETUP & SEED DEFAULTS
// =========================================================
export async function bootstrapSuperAdmin(params: {
  uid: string;
  name: string;
  email: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const cleanName = sanitizeText(params.name || 'Super Admin', 120);
  const cleanEmail = sanitizeText(params.email, 180);

  const bootstrapRef = doc(db, 'systemConfig', 'bootstrap');
  const existingBoot = await getDoc(bootstrapRef);
  if (!existingBoot.exists()) {
    batch.set(bootstrapRef, {
      initialized: true,
      superAdminUid: params.uid,
      superAdminEmail: cleanEmail,
      initializedAt: serverTimestamp(),
    });
  }

  const userRef = doc(db, 'users', params.uid);
  batch.set(userRef, {
    uid: params.uid,
    name: cleanName,
    email: cleanEmail,
    role: 'super_admin',
    permissions: [
      'manage_members',
      'add_deposits',
      'approve_payments',
      'add_expenses',
      'manage_finances',
      'manage_activities',
      'manage_gallery',
      'manage_events',
      'manage_notices',
      'manage_reports',
      'manage_settings',
      'manage_payment_settings',
      'view_audit_logs',
      'manage_roles',
    ],
    status: 'active',
    createdAt: serverTimestamp(),
    createdBy: params.uid,
    updatedAt: serverTimestamp(),
  });

  // Seed default association settings if missing
  const assocRef = doc(db, 'associationSettings', 'general');
  const assocSnap = await getDoc(assocRef);
  if (!assocSnap.exists()) {
    batch.set(assocRef, {
      ...DEFAULT_ASSOCIATION_SETTINGS,
      updatedBy: params.uid,
      updatedAt: serverTimestamp(),
    });
  }

  // Seed default payment settings if missing
  const payRef = doc(db, 'paymentSettings', 'accounts');
  const paySnap = await getDoc(payRef);
  if (!paySnap.exists()) {
    batch.set(payRef, {
      ...DEFAULT_PAYMENT_SETTINGS,
      updatedBy: params.uid,
      updatedAt: serverTimestamp(),
    });
  }

  // Seed default financial snapshot if missing
  const snapRef = doc(db, 'financialSnapshots', 'summary');
  const snapDoc = await getDoc(snapRef);
  if (!snapDoc.exists()) {
    batch.set(snapRef, {
      totalApprovedDepositsPoisha: 0,
      totalApprovedExpensesPoisha: 0,
      availableBalancePoisha: 0,
      totalApprovedDeposits: 0,
      totalApprovedExpenses: 0,
      availableBalance: 0,
      totalContributionsCount: 0,
      totalExpensesCount: 0,
      updatedAt: serverTimestamp(),
      updatedBy: params.uid,
    });
  }

  // Seed default expense categories
  for (const cat of DEFAULT_EXPENSE_CATEGORIES) {
    batch.set(doc(db, 'expenseCategories', cat.id), {
      categoryId: cat.id,
      name: cat.name,
      nameBn: cat.nameBn,
      description: `${cat.name} (${cat.nameBn})`,
      active: true,
      createdBy: params.uid,
      createdAt: serverTimestamp(),
    });
  }

  const audit = buildAuditEntry(
    { uid: params.uid, name: cleanName, email: cleanEmail, role: 'super_admin' },
    'BOOTSTRAP_SUPER_ADMIN',
    'systemConfig',
    params.uid,
    null,
    { email: cleanEmail, role: 'super_admin' },
    'One-time trusted Super Admin initialization'
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'systemConfig/bootstrap');
  }
}

export async function ensureBootstrappedOwnerProfile(uid: string, name: string, email: string): Promise<void> {
  if (email.toLowerCase() !== BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()) return;
  const userDoc = await getDoc(doc(db, 'users', uid));
  if (!userDoc.exists()) {
    await bootstrapSuperAdmin({ uid, name, email });
  }
}

// =========================================================
// 2. MEMBER MANAGEMENT (AUTO FFA-001 ID + PII ISOLATION)
// =========================================================
export async function generateNextMemberId(): Promise<string> {
  try {
    const snap = await getDocs(collection(db, 'members'));
    let maxNum = 0;
    snap.forEach((docSnap) => {
      const m = /^FFA-(\d+)$/i.exec(docSnap.id);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    const next = maxNum + 1;
    return `FFA-${String(next).padStart(3, '0')}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

export async function fetchMemberPrivateContact(memberId: string): Promise<MemberPrivateContact | null> {
  try {
    const snap = await getDoc(doc(db, 'members', memberId, 'private', 'contact'));
    return snap.exists() ? (snap.data() as MemberPrivateContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `members/${memberId}/private/contact`);
  }
}

function sanitizeBloodGroup(val?: string): string {
  const clean = (val || '').trim().toUpperCase();
  return (BLOOD_GROUPS as readonly string[]).includes(clean) ? clean : '';
}

export async function createMember(
  actor: ActorInfo,
  input: {
    memberId?: string;
    name: string;
    fatherName?: string;
    photoURL?: string;
    schoolName: string;
    profession: string;
    bloodGroup?: string;
    phone: string;
    email: string;
    address: string;
    joinedAt: string;
    publicVisibility: boolean;
    contactPublic: boolean;
  }
): Promise<string> {
  const memberId = input.memberId?.trim() || (await generateNextMemberId());
  const batch = writeBatch(db);
  const cleanFatherName = sanitizeText(input.fatherName || '', 120);
  const cleanBloodGroup = sanitizeBloodGroup(input.bloodGroup);

  const publicData: Record<string, unknown> = {
    memberId,
    name: sanitizeText(input.name, 120),
    batch: 2017,
    schoolName: sanitizeText(input.schoolName, 160),
    profession: sanitizeText(input.profession, 100),
    publicVisibility: Boolean(input.publicVisibility),
    contactPublic: Boolean(input.contactPublic),
    status: 'active',
    joinedAt: sanitizeText(input.joinedAt, 40),
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanFatherName) {
    publicData.fatherName = cleanFatherName;
  }
  if (cleanBloodGroup) {
    publicData.bloodGroup = cleanBloodGroup;
  }
  const cleanPhoto = sanitizeMediaRef(input.photoURL, 160000);
  if (cleanPhoto) {
    publicData.photoURL = cleanPhoto;
  }
  const phoneHint = maskPhoneHint(input.phone);
  if (phoneHint) {
    publicData.phoneHint = phoneHint;
  }
  if (input.contactPublic && input.phone.trim()) {
    publicData.publicPhone = sanitizeText(input.phone, 30);
  }
  if (input.contactPublic && input.email.trim()) {
    publicData.publicEmail = sanitizeText(input.email, 180);
  }

  batch.set(doc(db, 'members', memberId), publicData);
  batch.set(doc(db, 'members', memberId, 'private', 'contact'), {
    phone: sanitizeText(input.phone, 30),
    email: sanitizeText(input.email, 180),
    address: sanitizeText(input.address, 300),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(actor, 'CREATE_MEMBER', 'members', memberId, null, {
    memberId,
    name: publicData.name,
    fatherName: cleanFatherName,
    profession: publicData.profession,
    bloodGroup: cleanBloodGroup,
    schoolName: publicData.schoolName,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return memberId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `members/${memberId}`);
  }
}

export async function updateMember(
  actor: ActorInfo,
  memberId: string,
  previous: MemberPublic,
  input: {
    name: string;
    fatherName?: string;
    photoURL?: string;
    schoolName: string;
    profession: string;
    bloodGroup?: string;
    phone: string;
    email: string;
    address: string;
    joinedAt: string;
    publicVisibility: boolean;
    contactPublic: boolean;
    status: 'active' | 'inactive';
  }
): Promise<void> {
  const batch = writeBatch(db);
  const cleanFatherName = sanitizeText(input.fatherName || '', 120);
  const cleanBloodGroup = sanitizeBloodGroup(input.bloodGroup);

  const updateFields: Record<string, unknown> = {
    name: sanitizeText(input.name, 120),
    fatherName: cleanFatherName,
    schoolName: sanitizeText(input.schoolName, 160),
    profession: sanitizeText(input.profession, 100),
    bloodGroup: cleanBloodGroup,
    publicVisibility: Boolean(input.publicVisibility),
    contactPublic: Boolean(input.contactPublic),
    status: input.status,
    joinedAt: sanitizeText(input.joinedAt, 40),
    updatedAt: serverTimestamp(),
  };

  updateFields.photoURL = sanitizeMediaRef(input.photoURL, 160000);
  updateFields.phoneHint = maskPhoneHint(input.phone);
  if (input.contactPublic && input.phone.trim()) {
    updateFields.publicPhone = sanitizeText(input.phone, 30);
  } else {
    updateFields.publicPhone = '';
  }
  if (input.contactPublic && input.email.trim()) {
    updateFields.publicEmail = sanitizeText(input.email, 180);
  } else {
    updateFields.publicEmail = '';
  }

  batch.update(doc(db, 'members', memberId), updateFields);
  batch.set(doc(db, 'members', memberId, 'private', 'contact'), {
    phone: sanitizeText(input.phone, 30),
    email: sanitizeText(input.email, 180),
    address: sanitizeText(input.address, 300),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    input.status !== previous.status ? 'CHANGE_MEMBER_STATUS' : 'UPDATE_MEMBER',
    'members',
    memberId,
    {
      name: previous.name,
      fatherName: previous.fatherName || '',
      profession: previous.profession,
      bloodGroup: previous.bloodGroup || '',
      status: previous.status,
    },
    {
      name: updateFields.name,
      fatherName: cleanFatherName,
      profession: updateFields.profession,
      bloodGroup: cleanBloodGroup,
      status: updateFields.status,
    }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `members/${memberId}`);
  }
}

export async function syncMissingMemberPhoneHints(members: MemberPublic[]): Promise<number> {
  const candidates = members.filter(
    (m) => !m.phoneHint || m.phoneHint.startsWith('+8801')
  );
  if (candidates.length === 0) return 0;

  const updates: { memberId: string; phoneHint: string }[] = [];

  for (const m of candidates) {
    try {
      let rawPhone = m.publicPhone || '';
      if (!rawPhone) {
        const snap = await getDoc(doc(db, 'members', m.memberId, 'private', 'contact'));
        if (snap.exists()) {
          const data = snap.data() as Partial<MemberPrivateContact>;
          rawPhone = data.phone || '';
        }
      }
      const hint = maskPhoneHint(rawPhone);
      if (hint && hint !== m.phoneHint) {
        updates.push({ memberId: m.memberId, phoneHint: hint });
      }
    } catch {
      // Skip members without readable private contact or invalid records
    }
  }

  if (updates.length === 0) return 0;

  let updatedCount = 0;
  for (let i = 0; i < updates.length; i += 400) {
    const slice = updates.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const item of slice) {
      batch.update(doc(db, 'members', item.memberId), {
        phoneHint: item.phoneHint,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      updatedCount += slice.length;
    } catch {
      // Fall back to individual updates if a legacy doc fails batch rules
      for (const item of slice) {
        try {
          await updateDoc(doc(db, 'members', item.memberId), {
            phoneHint: item.phoneHint,
            updatedAt: serverTimestamp(),
          });
          updatedCount += 1;
        } catch {
          // ignore legacy doc mismatch
        }
      }
    }
  }

  return updatedCount;
}

// =========================================================
// 3. MANUAL PAYMENT PORTAL & ATOMIC APPROVAL WORKFLOW
// =========================================================
export async function submitPaymentRequest(input: {
  memberId: string;
  memberName: string;
  contributionType: ContributionType;
  month: number;
  year: number;
  amount: number;
  paymentMethod: Exclude<PaymentMethod, 'Cash'>;
  transactionId: string;
  paymentDate: string;
  screenshotURL?: string;
  remarks?: string;
}): Promise<{ requestId: string; referenceCode: string }> {
  const amountPoisha = toPoisha(input.amount);
  if (amountPoisha <= 0) {
    throw new Error('Amount must be a positive number.');
  }

  const requestId = generateId('REQ');
  const referenceCode = generatePaymentReference();
  const cleanTxId = sanitizeText(input.transactionId, 80);

  const batch = writeBatch(db);

  const reqPayload: Record<string, unknown> = {
    requestId,
    referenceCode,
    memberId: sanitizeText(input.memberId, 32),
    memberName: sanitizeText(input.memberName, 120),
    amount: fromPoisha(amountPoisha),
    amountPoisha,
    month: input.month,
    year: input.year,
    contributionType: input.contributionType,
    paymentMethod: input.paymentMethod,
    transactionId: cleanTxId,
    paymentDate: sanitizeText(input.paymentDate, 32),
    status: 'pending',
    submittedAt: serverTimestamp(),
  };

  const cleanScreenshot = sanitizeMediaRef(input.screenshotURL, 220000);
  if (cleanScreenshot) {
    reqPayload.screenshotURL = cleanScreenshot;
  }
  if (input.remarks?.trim()) {
    reqPayload.remarks = sanitizeText(input.remarks, 400);
  }

  batch.set(doc(db, 'paymentRequests', requestId), reqPayload);
  batch.set(doc(db, 'paymentRequestTrackers', referenceCode), {
    referenceCode,
    status: 'pending',
    month: input.month,
    year: input.year,
    amount: fromPoisha(amountPoisha),
    paymentMethod: input.paymentMethod,
    submittedAt: serverTimestamp(),
  });

  const notifId = generateId('NTF');
  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    title: 'নতুন পেমেন্ট রিকোয়েস্ট',
    message: `${sanitizeText(input.memberName, 80)} (${input.paymentMethod}) ৳${fromPoisha(amountPoisha)} যাচাইয়ের জন্য পাঠিয়েছেন (Ref: ${referenceCode})`,
    type: 'payment_request',
    relatedId: requestId,
    readBy: [],
    createdAt: serverTimestamp(),
  });

  const alertId = generateId('ALT');
  batch.set(doc(db, 'publicAlerts', alertId), {
    alertId,
    type: 'payment_submitted',
    memberId: sanitizeText(input.memberId, 32),
    memberName: sanitizeText(input.memberName, 120),
    amount: fromPoisha(amountPoisha),
    month: input.month,
    year: input.year,
    paymentMethod: input.paymentMethod,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    triggerServerWebPush({ kind: 'payment_submitted', alertId });
    return { requestId, referenceCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `paymentRequests/${requestId}`);
  }
}

export async function trackPaymentByReference(referenceCode: string): Promise<PaymentRequestTracker | null> {
  const cleanRef = referenceCode.trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleanRef.length < 6) return null;
  try {
    const snap = await getDoc(doc(db, 'paymentRequestTrackers', cleanRef));
    return snap.exists() ? (snap.data() as PaymentRequestTracker) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `paymentRequestTrackers/${cleanRef}`);
  }
}

export async function approvePaymentRequest(
  actor: ActorInfo,
  req: PaymentRequest
): Promise<string> {
  const txKey = buildTxKey(req.paymentMethod, req.transactionId);
  const depositId = generateId('DEP');
  const audit = buildAuditEntry(
    actor,
    'APPROVE_PAYMENT_REQUEST',
    'paymentRequests',
    req.requestId,
    { status: 'pending', referenceCode: req.referenceCode },
    { status: 'approved', depositId, amount: req.amount, transactionId: req.transactionId },
    `Verified ${req.paymentMethod} TrxID ${req.transactionId}`
  );

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'paymentRequests', req.requestId);
      const trackerRef = doc(db, 'paymentRequestTrackers', req.referenceCode);
      const usedTxRef = doc(db, 'usedTransactions', txKey);
      const depositRef = doc(db, 'deposits', depositId);
      const auditRef = doc(db, 'auditLogs', audit.id);

      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Payment request not found.');
      }
      if (reqSnap.data().status !== 'pending') {
        throw new Error('This payment request has already been processed.');
      }

      const usedTxSnap = await tx.get(usedTxRef);
      if (usedTxSnap.exists()) {
        throw new Error(`Duplicate Transaction ID blocked: ${req.paymentMethod} (${req.transactionId}) has already been approved.`);
      }

      const depositPayload: Record<string, unknown> = {
        depositId,
        memberId: req.memberId,
        memberName: req.memberName,
        amount: req.amount,
        amountPoisha: req.amountPoisha,
        month: req.month,
        year: req.year,
        type: req.contributionType,
        paymentMethod: req.paymentMethod,
        transactionId: req.transactionId,
        paymentRequestId: req.requestId,
        idempotencyKey: `req_${req.requestId}`,
        status: 'approved',
        isReversal: false,
        remarks: req.remarks || `Verified via Ref: ${req.referenceCode}`,
        createdBy: actor.uid,
        createdByName: actor.name,
        approvedBy: actor.uid,
        approvedByName: actor.name,
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      };

      tx.set(depositRef, depositPayload);
      tx.set(usedTxRef, {
        txKey,
        paymentMethod: req.paymentMethod,
        transactionId: req.transactionId,
        depositId,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      tx.update(reqRef, {
        status: 'approved',
        reviewedBy: actor.uid,
        reviewedByName: actor.name,
        reviewedAt: serverTimestamp(),
        depositId,
      });
      tx.update(trackerRef, {
        status: 'approved',
        reviewedAt: serverTimestamp(),
      });
      tx.set(auditRef, audit.payload);
    });

    await Promise.all([
      recalculateAndWriteSnapshot(actor.uid),
      markNotificationsByRelatedIdRead(req.requestId, actor.uid),
    ]);
    triggerServerWebPush({ kind: 'payment_approved', depositId });
    return depositId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Duplicate Transaction') || error.message.includes('already been processed'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `paymentRequests/${req.requestId}`);
  }
}

export async function fetchPaymentRequestById(requestId: string): Promise<PaymentRequest | null> {
  const cleanId = sanitizeText(requestId, 128);
  if (!cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'paymentRequests', cleanId));
    return snap.exists() ? (snap.data() as PaymentRequest) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `paymentRequests/${cleanId}`);
  }
}

export async function rejectPaymentRequest(
  actor: ActorInfo,
  req: PaymentRequest,
  reason: string
): Promise<void> {
  const cleanReason = sanitizeText(reason || 'Transaction could not be verified.', 400);
  const audit = buildAuditEntry(
    actor,
    'REJECT_PAYMENT_REQUEST',
    'paymentRequests',
    req.requestId,
    { status: 'pending' },
    { status: 'rejected', rejectionReason: cleanReason },
    cleanReason
  );

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'paymentRequests', req.requestId);
      const trackerRef = doc(db, 'paymentRequestTrackers', req.referenceCode);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists() || reqSnap.data().status !== 'pending') {
        throw new Error('Payment request is no longer pending.');
      }

      tx.update(reqRef, {
        status: 'rejected',
        reviewedBy: actor.uid,
        reviewedByName: actor.name,
        reviewedAt: serverTimestamp(),
        rejectionReason: cleanReason,
      });
      tx.update(trackerRef, {
        status: 'rejected',
        reviewedAt: serverTimestamp(),
        rejectionReason: cleanReason,
      });
      tx.set(doc(db, 'auditLogs', audit.id), audit.payload);
    });
    await markNotificationsByRelatedIdRead(req.requestId, actor.uid);
  } catch (error) {
    if (error instanceof Error && error.message.includes('no longer pending')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `paymentRequests/${req.requestId}`);
  }
}

export async function deletePaymentRequest(
  actor: ActorInfo,
  req: PaymentRequest
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'paymentRequests', req.requestId));

  if (/^[a-zA-Z0-9_-]{2,128}$/.test(req.referenceCode)) {
    batch.delete(doc(db, 'paymentRequestTrackers', req.referenceCode));
  }

  try {
    const notifSnap = await getDocs(
      query(collection(db, 'notifications'), where('relatedId', '==', req.requestId))
    );
    notifSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
  } catch (err) {
    console.warn('Could not clean up related notifications during delete:', err);
  }

  const audit = buildAuditEntry(
    actor,
    'DELETE_PAYMENT_REQUEST',
    'paymentRequests',
    req.requestId,
    {
      referenceCode: req.referenceCode,
      memberId: req.memberId,
      memberName: req.memberName,
      amount: req.amount,
      paymentMethod: req.paymentMethod,
      transactionId: req.transactionId,
      status: req.status,
    },
    null
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `paymentRequests/${req.requestId}`);
  }
}

// =========================================================
// 4. DIRECT DEPOSIT & REVERSAL (ADMIN / MODERATOR)
// =========================================================
export async function createDirectDeposit(
  actor: ActorInfo,
  input: {
    memberId: string;
    memberName: string;
    amount: number;
    month: number;
    year: number;
    type: ContributionType;
    paymentMethod: PaymentMethod;
    transactionId: string;
    remarks?: string;
  }
): Promise<string> {
  const amountPoisha = toPoisha(input.amount);
  if (amountPoisha <= 0) throw new Error('Amount must be greater than zero.');

  const depositId = generateId('DEP');
  const cleanTxId = sanitizeText(input.transactionId || `CASH-${depositId}`, 100);
  const txKey = buildTxKey(input.paymentMethod, cleanTxId);
  const idempotencyKey = `dir_${depositId}`;

  const audit = buildAuditEntry(
    actor,
    'CREATE_DEPOSIT',
    'deposits',
    depositId,
    null,
    { memberId: input.memberId, amount: fromPoisha(amountPoisha), month: input.month, year: input.year, paymentMethod: input.paymentMethod, transactionId: cleanTxId }
  );

  try {
    await runTransaction(db, async (tx) => {
      const usedTxRef = doc(db, 'usedTransactions', txKey);
      if (input.paymentMethod !== 'Cash') {
        const existingTx = await tx.get(usedTxRef);
        if (existingTx.exists()) {
          throw new Error(`Duplicate Transaction ID blocked: ${input.paymentMethod} (${cleanTxId}) already exists.`);
        }
      }

      const payload: Record<string, unknown> = {
        depositId,
        memberId: sanitizeText(input.memberId, 32),
        memberName: sanitizeText(input.memberName, 120),
        amount: fromPoisha(amountPoisha),
        amountPoisha,
        month: input.month,
        year: input.year,
        type: input.type,
        paymentMethod: input.paymentMethod,
        transactionId: cleanTxId,
        idempotencyKey,
        status: 'approved',
        isReversal: false,
        remarks: sanitizeText(input.remarks || '', 500),
        createdBy: actor.uid,
        createdByName: actor.name,
        approvedBy: actor.uid,
        approvedByName: actor.name,
        approvedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      };

      tx.set(doc(db, 'deposits', depositId), payload);
      tx.set(usedTxRef, {
        txKey,
        paymentMethod: input.paymentMethod,
        transactionId: cleanTxId,
        depositId,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });
      tx.set(doc(db, 'auditLogs', audit.id), audit.payload);
    });

    await recalculateAndWriteSnapshot(actor.uid);
    triggerServerWebPush({ kind: 'payment_approved', depositId });
    return depositId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Duplicate Transaction')) throw error;
    handleFirestoreError(error, OperationType.CREATE, `deposits/${depositId}`);
  }
}

export async function updateDeposit(
  actor: ActorInfo,
  previous: Deposit,
  input: {
    memberId: string;
    memberName: string;
    amount: number;
    month: number;
    year: number;
    type: ContributionType;
    paymentMethod: PaymentMethod;
    transactionId: string;
    remarks?: string;
  }
): Promise<void> {
  const amountPoisha = toPoisha(input.amount);
  if (amountPoisha <= 0) throw new Error('Amount must be greater than zero.');

  const cleanTxId = sanitizeText(input.transactionId || `CASH-${previous.depositId}`, 100);
  if (cleanTxId.length < 2) throw new Error('Transaction ID must be at least 2 characters.');

  const oldTxKey = buildTxKey(previous.paymentMethod, previous.transactionId);
  const newTxKey = buildTxKey(input.paymentMethod, cleanTxId);
  const txKeyChanged = newTxKey !== oldTxKey;

  const updatedFields = {
    memberId: sanitizeText(input.memberId, 32),
    memberName: sanitizeText(input.memberName, 120),
    amount: fromPoisha(amountPoisha),
    amountPoisha,
    month: input.month,
    year: input.year,
    type: input.type,
    paymentMethod: input.paymentMethod,
    transactionId: cleanTxId,
    remarks: sanitizeText(input.remarks || '', 500),
  };

  const audit = buildAuditEntry(
    actor,
    'UPDATE_DEPOSIT',
    'deposits',
    previous.depositId,
    {
      memberId: previous.memberId,
      memberName: previous.memberName,
      amount: previous.amount,
      month: previous.month,
      year: previous.year,
      type: previous.type,
      paymentMethod: previous.paymentMethod,
      transactionId: previous.transactionId,
      remarks: previous.remarks || '',
    },
    updatedFields
  );

  try {
    await runTransaction(db, async (tx) => {
      const depositRef = doc(db, 'deposits', previous.depositId);
      const depSnap = await tx.get(depositRef);
      if (!depSnap.exists()) {
        throw new Error('Deposit record no longer exists.');
      }

      if (txKeyChanged && input.paymentMethod !== 'Cash') {
        const newUsedRef = doc(db, 'usedTransactions', newTxKey);
        const existingTx = await tx.get(newUsedRef);
        if (existingTx.exists()) {
          throw new Error(
            `Duplicate Transaction ID blocked: ${input.paymentMethod} (${cleanTxId}) already exists.`
          );
        }
      }

      tx.update(depositRef, updatedFields);

      if (txKeyChanged) {
        if (/^[a-zA-Z0-9_-]{2,128}$/.test(oldTxKey)) {
          tx.delete(doc(db, 'usedTransactions', oldTxKey));
        }
        if (/^[a-zA-Z0-9_-]{2,128}$/.test(newTxKey)) {
          tx.set(doc(db, 'usedTransactions', newTxKey), {
            txKey: newTxKey,
            paymentMethod: input.paymentMethod,
            transactionId: cleanTxId,
            depositId: previous.depositId,
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
          });
        }
      }

      tx.set(doc(db, 'auditLogs', audit.id), audit.payload);
    });

    await recalculateAndWriteSnapshot(actor.uid);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Duplicate Transaction') || error.message.includes('no longer exists'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `deposits/${previous.depositId}`);
  }
}

export async function reverseDeposit(
  actor: ActorInfo,
  deposit: Deposit,
  reason: string
): Promise<void> {
  const cleanReason = sanitizeText(reason || 'Correction reversal entry', 400);
  const batch = writeBatch(db);

  batch.update(doc(db, 'deposits', deposit.depositId), {
    status: 'reversed',
    remarks: sanitizeText(`${deposit.remarks || ''} [REVERSED by ${actor.name}: ${cleanReason}]`, 500),
  });

  const audit = buildAuditEntry(
    actor,
    'REVERSE_DEPOSIT',
    'deposits',
    deposit.depositId,
    { status: 'approved', amount: deposit.amount },
    { status: 'reversed' },
    cleanReason
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    await recalculateAndWriteSnapshot(actor.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deposits/${deposit.depositId}`);
  }
}

export async function deleteDeposit(
  actor: ActorInfo,
  deposit: Deposit
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'deposits', deposit.depositId));

  const txKey = buildTxKey(deposit.paymentMethod, deposit.transactionId);
  if (/^[a-zA-Z0-9_-]{2,128}$/.test(txKey)) {
    batch.delete(doc(db, 'usedTransactions', txKey));
  }

  const audit = buildAuditEntry(
    actor,
    'DELETE_DEPOSIT',
    'deposits',
    deposit.depositId,
    {
      memberId: deposit.memberId,
      memberName: deposit.memberName,
      amount: deposit.amount,
      month: deposit.month,
      year: deposit.year,
      paymentMethod: deposit.paymentMethod,
      transactionId: deposit.transactionId,
      status: deposit.status,
    },
    null
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    await recalculateAndWriteSnapshot(actor.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `deposits/${deposit.depositId}`);
  }
}

// =========================================================
// 5. EXPENSE MANAGEMENT (APPROVAL & REVERSAL)
// =========================================================
export async function createExpense(
  actor: ActorInfo,
  input: {
    title: string;
    category: string;
    amount: number;
    date: string;
    description?: string;
    location?: string;
    beneficiaryDetails?: string;
    receiptURL?: string;
    activityId?: string;
    activityTitle?: string;
    autoApprove?: boolean;
  }
): Promise<string> {
  const amountPoisha = toPoisha(input.amount);
  if (amountPoisha <= 0) throw new Error('Amount must be greater than zero.');

  const expenseId = generateId('EXP');
  const status = input.autoApprove ? 'approved' : 'pending';
  const batch = writeBatch(db);

  const payload: Record<string, unknown> = {
    expenseId,
    title: sanitizeText(input.title, 160),
    category: sanitizeText(input.category, 80),
    amount: fromPoisha(amountPoisha),
    amountPoisha,
    date: sanitizeText(input.date, 32),
    status,
    isReversal: false,
    createdBy: actor.uid,
    createdByName: actor.name,
    updatedBy: actor.uid,
    updatedByName: actor.name,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.description?.trim()) payload.description = sanitizeText(input.description, 1000);
  if (input.location?.trim()) payload.location = sanitizeText(input.location, 160);
  if (input.beneficiaryDetails?.trim()) payload.beneficiaryDetails = sanitizeText(input.beneficiaryDetails, 300);
  const cleanReceipt = sanitizeMediaRef(input.receiptURL, 220000);
  if (cleanReceipt) payload.receiptURL = cleanReceipt;
  if (input.activityId?.trim()) payload.activityId = sanitizeText(input.activityId, 64);
  if (input.activityTitle?.trim()) payload.activityTitle = sanitizeText(input.activityTitle, 160);
  if (status === 'approved') {
    payload.approvedBy = actor.uid;
    payload.approvedByName = actor.name;
  }

  batch.set(doc(db, 'expenses', expenseId), payload);

  const audit = buildAuditEntry(actor, 'CREATE_EXPENSE', 'expenses', expenseId, null, {
    title: payload.title,
    category: payload.category,
    amount: payload.amount,
    status,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    if (status === 'approved') {
      await recalculateAndWriteSnapshot(actor.uid);
    }
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenses/${expenseId}`);
  }
}

export async function approveOrRejectExpense(
  actor: ActorInfo,
  expense: Expense,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const batch = writeBatch(db);

  batch.update(doc(db, 'expenses', expense.expenseId), {
    status: decision,
    approvedBy: actor.uid,
    approvedByName: actor.name,
    updatedBy: actor.uid,
    updatedByName: actor.name,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    decision === 'approved' ? 'APPROVE_EXPENSE' : 'REJECT_EXPENSE',
    'expenses',
    expense.expenseId,
    { status: expense.status },
    { status: decision, amount: expense.amount }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    if (decision === 'approved') {
      await recalculateAndWriteSnapshot(actor.uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${expense.expenseId}`);
  }
}

export async function reverseExpense(
  actor: ActorInfo,
  expense: Expense,
  reason: string
): Promise<void> {
  const cleanReason = sanitizeText(reason || 'Expense correction reversal', 400);
  const batch = writeBatch(db);

  batch.update(doc(db, 'expenses', expense.expenseId), {
    status: 'reversed',
    description: sanitizeText(`${expense.description || ''} [REVERSED by ${actor.name}: ${cleanReason}]`, 1000),
    updatedBy: actor.uid,
    updatedByName: actor.name,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    'REVERSE_EXPENSE',
    'expenses',
    expense.expenseId,
    { status: 'approved', amount: expense.amount },
    { status: 'reversed' },
    cleanReason
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    await recalculateAndWriteSnapshot(actor.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenses/${expense.expenseId}`);
  }
}

export async function createExpenseCategory(
  actor: ActorInfo,
  name: string,
  nameBn: string,
  description?: string
): Promise<void> {
  const categoryId = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || generateId('CAT');

  const batch = writeBatch(db);
  batch.set(doc(db, 'expenseCategories', categoryId), {
    categoryId,
    name: sanitizeText(name, 80),
    nameBn: sanitizeText(nameBn, 100),
    description: sanitizeText(description || name, 240),
    active: true,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(actor, 'CREATE_EXPENSE_CATEGORY', 'expenseCategories', categoryId, null, {
    name,
    nameBn,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `expenseCategories/${categoryId}`);
  }
}

export async function toggleExpenseCategory(
  actor: ActorInfo,
  cat: ExpenseCategory,
  active: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'expenseCategories', cat.categoryId), { active });
  const audit = buildAuditEntry(actor, 'TOGGLE_EXPENSE_CATEGORY', 'expenseCategories', cat.categoryId, { active: cat.active }, { active });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `expenseCategories/${cat.categoryId}`);
  }
}

// =========================================================
// 6. ACTIVITIES, GALLERY, EVENTS, NOTICES
// =========================================================
export async function saveActivity(
  actor: ActorInfo,
  input: {
    activityId?: string;
    title: string;
    category: string;
    coverImage?: string;
    date: string;
    location: string;
    description: string;
    totalExpenditure: number;
    beneficiaries: number;
    status: 'draft' | 'published';
    photoGallery?: string[];
  }
): Promise<string> {
  const isNew = !input.activityId;
  const activityId = input.activityId || generateId('ACT');
  const batch = writeBatch(db);

  if (isNew) {
    batch.set(doc(db, 'activities', activityId), {
      activityId,
      title: sanitizeText(input.title, 160),
      category: sanitizeText(input.category, 80),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      date: sanitizeText(input.date, 32),
      location: sanitizeText(input.location, 160),
      description: sanitizeText(input.description, 2500),
      totalExpenditure: Math.max(0, Number(input.totalExpenditure) || 0),
      beneficiaries: Math.max(0, Math.round(Number(input.beneficiaries) || 0)),
      status: input.status,
      photoGallery: (input.photoGallery || []).slice(0, 20),
      createdBy: actor.uid,
      createdByName: actor.name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'activities', activityId), {
      title: sanitizeText(input.title, 160),
      category: sanitizeText(input.category, 80),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      date: sanitizeText(input.date, 32),
      location: sanitizeText(input.location, 160),
      description: sanitizeText(input.description, 2500),
      totalExpenditure: Math.max(0, Number(input.totalExpenditure) || 0),
      beneficiaries: Math.max(0, Math.round(Number(input.beneficiaries) || 0)),
      status: input.status,
      photoGallery: (input.photoGallery || []).slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  }

  const audit = buildAuditEntry(actor, isNew ? 'CREATE_ACTIVITY' : 'UPDATE_ACTIVITY', 'activities', activityId, null, {
    title: input.title,
    status: input.status,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return activityId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `activities/${activityId}`);
  }
}

export async function deleteActivity(actor: ActorInfo, activity: SocialActivity): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'activities', activity.activityId));
  const audit = buildAuditEntry(
    actor,
    'DELETE_ACTIVITY',
    'activities',
    activity.activityId,
    { title: activity.title, category: activity.category },
    null
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `activities/${activity.activityId}`);
  }
}

export async function saveGalleryAlbum(
  actor: ActorInfo,
  input: {
    albumId?: string;
    title: string;
    category: string;
    activityId?: string;
    coverImage: string;
    photos: { url: string; caption: string }[];
    archived: boolean;
    uploadDate: string;
  }
): Promise<string> {
  const isNew = !input.albumId;
  const albumId = input.albumId || generateId('GAL');
  const batch = writeBatch(db);
  const safePhotos = input.photos.slice(0, 30).map((p) => ({
    url: sanitizeMediaRef(p.url, 220000),
    caption: sanitizeText(p.caption, 200),
  }));

  if (isNew) {
    const payload: Record<string, unknown> = {
      albumId,
      title: sanitizeText(input.title, 160),
      category: sanitizeText(input.category, 80),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      photos: safePhotos,
      archived: Boolean(input.archived),
      uploadDate: sanitizeText(input.uploadDate, 32),
      uploadedBy: actor.uid,
      uploadedByName: actor.name,
      createdAt: serverTimestamp(),
    };
    if (input.activityId?.trim()) payload.activityId = sanitizeText(input.activityId, 64);
    batch.set(doc(db, 'gallery', albumId), payload);
  } else {
    batch.update(doc(db, 'gallery', albumId), {
      title: sanitizeText(input.title, 160),
      category: sanitizeText(input.category, 80),
      activityId: sanitizeText(input.activityId || '', 64),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      photos: safePhotos,
      archived: Boolean(input.archived),
    });
  }

  const audit = buildAuditEntry(actor, isNew ? 'CREATE_ALBUM' : 'UPDATE_ALBUM', 'gallery', albumId, null, {
    title: input.title,
    archived: input.archived,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return albumId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `gallery/${albumId}`);
  }
}

export async function deleteGalleryAlbum(actor: ActorInfo, album: GalleryAlbum): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'gallery', album.albumId));
  const audit = buildAuditEntry(
    actor,
    'DELETE_ALBUM',
    'gallery',
    album.albumId,
    { title: album.title, category: album.category },
    null
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `gallery/${album.albumId}`);
  }
}

export async function saveEvent(
  actor: ActorInfo,
  input: {
    eventId?: string;
    title: string;
    eventType: string;
    coverImage?: string;
    date: string;
    time?: string;
    venue: string;
    description: string;
    estimatedBudget: number;
    status: AssociationEvent['status'];
    contactPerson?: string;
    registrationInfo?: string;
    published: boolean;
  }
): Promise<string> {
  const isNew = !input.eventId;
  const eventId = input.eventId || generateId('EVT');
  const batch = writeBatch(db);

  if (isNew) {
    batch.set(doc(db, 'events', eventId), {
      eventId,
      title: sanitizeText(input.title, 160),
      eventType: sanitizeText(input.eventType, 80),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      date: sanitizeText(input.date, 32),
      time: sanitizeText(input.time || '', 40),
      venue: sanitizeText(input.venue, 200),
      description: sanitizeText(input.description, 2000),
      estimatedBudget: Math.max(0, Number(input.estimatedBudget) || 0),
      status: input.status,
      contactPerson: sanitizeText(input.contactPerson || '', 160),
      registrationInfo: sanitizeText(input.registrationInfo || '', 400),
      published: Boolean(input.published),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'events', eventId), {
      title: sanitizeText(input.title, 160),
      eventType: sanitizeText(input.eventType, 80),
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      date: sanitizeText(input.date, 32),
      time: sanitizeText(input.time || '', 40),
      venue: sanitizeText(input.venue, 200),
      description: sanitizeText(input.description, 2000),
      estimatedBudget: Math.max(0, Number(input.estimatedBudget) || 0),
      status: input.status,
      contactPerson: sanitizeText(input.contactPerson || '', 160),
      registrationInfo: sanitizeText(input.registrationInfo || '', 400),
      published: Boolean(input.published),
      updatedAt: serverTimestamp(),
    });
  }

  const audit = buildAuditEntry(actor, isNew ? 'CREATE_EVENT' : 'UPDATE_EVENT', 'events', eventId, null, {
    title: input.title,
    status: input.status,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}`);
  }
}

export async function deleteEvent(actor: ActorInfo, event: AssociationEvent): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'events', event.eventId));
  const audit = buildAuditEntry(
    actor,
    'DELETE_EVENT',
    'events',
    event.eventId,
    { title: event.title, eventType: event.eventType },
    null
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${event.eventId}`);
  }
}

export async function saveNotice(
  actor: ActorInfo,
  input: {
    noticeId?: string;
    title: string;
    category: string;
    description: string;
    date: string;
    expiryDate?: string;
    priority: Notice['priority'];
    coverImage?: string;
    published: boolean;
  }
): Promise<string> {
  const isNew = !input.noticeId;
  const noticeId = input.noticeId || generateId('NTC');
  const batch = writeBatch(db);

  if (isNew) {
    batch.set(doc(db, 'notices', noticeId), {
      noticeId,
      title: sanitizeText(input.title, 180),
      category: sanitizeText(input.category, 80),
      description: sanitizeText(input.description, 2500),
      date: sanitizeText(input.date, 32),
      expiryDate: sanitizeText(input.expiryDate || '', 32),
      priority: input.priority,
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      published: Boolean(input.published),
      createdBy: actor.uid,
      createdByName: actor.name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'notices', noticeId), {
      title: sanitizeText(input.title, 180),
      category: sanitizeText(input.category, 80),
      description: sanitizeText(input.description, 2500),
      date: sanitizeText(input.date, 32),
      expiryDate: sanitizeText(input.expiryDate || '', 32),
      priority: input.priority,
      coverImage: sanitizeMediaRef(input.coverImage, 220000),
      published: Boolean(input.published),
      updatedAt: serverTimestamp(),
    });
  }

  const audit = buildAuditEntry(actor, isNew ? 'CREATE_NOTICE' : 'UPDATE_NOTICE', 'notices', noticeId, null, {
    title: input.title,
    priority: input.priority,
    published: input.published,
  });
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return noticeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notices/${noticeId}`);
  }
}

export async function deleteNotice(actor: ActorInfo, notice: Notice): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', notice.noticeId));
    const audit = buildAuditEntry(actor, 'DELETE_NOTICE', 'notices', notice.noticeId, { title: notice.title }, null);
    await setDoc(doc(db, 'auditLogs', audit.id), audit.payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notices/${notice.noticeId}`);
  }
}

// =========================================================
// 7. RBAC USER & SETTINGS MANAGEMENT
// =========================================================
export async function upsertStaffUser(
  actor: ActorInfo,
  input: {
    uid: string;
    name: string;
    email: string;
    role: UserRole;
    permissions: PermissionKey[];
    status: 'active' | 'inactive' | 'suspended';
  },
  isNew: boolean
): Promise<void> {
  const cleanUid = input.uid.trim();
  if (!cleanUid) throw new Error('Firebase Auth UID is required.');

  const batch = writeBatch(db);
  if (isNew) {
    batch.set(doc(db, 'users', cleanUid), {
      uid: cleanUid,
      name: sanitizeText(input.name, 120),
      email: sanitizeText(input.email, 180),
      role: input.role,
      permissions: input.permissions.length
        ? input.permissions
        : input.role === 'admin'
          ? DEFAULT_ADMIN_PERMISSIONS
          : DEFAULT_MODERATOR_PERMISSIONS,
      status: input.status,
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'users', cleanUid), {
      name: sanitizeText(input.name, 120),
      role: input.role,
      permissions: input.permissions,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  }

  const audit = buildAuditEntry(
    actor,
    isNew ? 'CREATE_STAFF_USER' : 'UPDATE_STAFF_ROLE_PERMISSIONS',
    'users',
    cleanUid,
    null,
    { role: input.role, permissions: input.permissions, status: input.status }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${cleanUid}`);
  }
}

export async function updateAssociationSettings(
  actor: ActorInfo,
  previous: AssociationSettings,
  next: AssociationSettings
): Promise<void> {
  const facebookUrl = sanitizeExternalUrl(next.facebookUrl, 300);
  const whatsappUrl = sanitizeExternalUrl(next.whatsappUrl, 300);
  const youtubeUrl = sanitizeExternalUrl(next.youtubeUrl, 300);
  const instagramUrl = sanitizeExternalUrl(next.instagramUrl, 300);

  const batch = writeBatch(db);
  batch.set(doc(db, 'associationSettings', 'general'), {
    name: sanitizeText(next.name, 120),
    shortName: sanitizeText(next.shortName, 24),
    tagline: sanitizeText(next.tagline, 200),
    batchYear: 2017,
    logoUrl: sanitizeText(next.logoUrl || '', 600),
    email: sanitizeText(next.email || '', 180),
    phone: sanitizeText(next.phone || '', 40),
    address: sanitizeText(next.address || '', 240),
    facebookUrl,
    whatsappUrl,
    youtubeUrl,
    instagramUrl,
    heroHeading: sanitizeText(next.heroHeading || '', 200),
    heroSubheading: sanitizeText(next.heroSubheading || '', 500),
    aboutText: sanitizeText(next.aboutText || '', 2000),
    showMemberDirectoryPublic: Boolean(next.showMemberDirectoryPublic),
    showFinancialReportsPublic: Boolean(next.showFinancialReportsPublic),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    'UPDATE_ASSOCIATION_SETTINGS',
    'associationSettings',
    'general',
    {
      name: previous.name,
      facebookUrl: previous.facebookUrl || '',
      whatsappUrl: previous.whatsappUrl || '',
      showFinancialReportsPublic: previous.showFinancialReportsPublic,
    },
    {
      name: next.name,
      facebookUrl,
      whatsappUrl,
      showFinancialReportsPublic: next.showFinancialReportsPublic,
    }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'associationSettings/general');
  }
}

export async function updatePaymentSettings(
  actor: ActorInfo,
  previous: PaymentSettings,
  next: PaymentSettings
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'paymentSettings', 'accounts'), {
    bkashNumber: sanitizeText(next.bkashNumber, 30),
    bkashType: sanitizeText(next.bkashType || '', 40),
    nagadNumber: sanitizeText(next.nagadNumber, 30),
    nagadType: sanitizeText(next.nagadType || '', 40),
    rocketNumber: sanitizeText(next.rocketNumber, 30),
    rocketType: sanitizeText(next.rocketType || '', 40),
    bankName: sanitizeText(next.bankName, 120),
    bankAccountName: sanitizeText(next.bankAccountName || '', 120),
    bankAccountNumber: sanitizeText(next.bankAccountNumber, 60),
    bankBranch: sanitizeText(next.bankBranch || '', 120),
    instructions: sanitizeText(next.instructions || '', 1000),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    'UPDATE_PAYMENT_SETTINGS',
    'paymentSettings',
    'accounts',
    { bkashNumber: previous.bkashNumber, nagadNumber: previous.nagadNumber },
    { bkashNumber: next.bkashNumber, nagadNumber: next.nagadNumber }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'paymentSettings/accounts');
  }
}

export async function markNotificationRead(notificationId: string, readBy: string[], uid: string): Promise<void> {
  if (!uid || readBy.includes(uid)) return;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      readBy: [...readBy.slice(-49), uid],
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(
  items: { notificationId: string; readBy?: string[] }[],
  uid: string
): Promise<void> {
  if (!uid) return;
  const unread = items.filter((n) => !(n.readBy || []).includes(uid));
  if (unread.length === 0) return;

  const batch = writeBatch(db);
  unread.slice(0, 100).forEach((n) => {
    const existingReadBy = n.readBy || [];
    batch.update(doc(db, 'notifications', n.notificationId), {
      readBy: [...existingReadBy.slice(-49), uid],
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    console.warn('Could not mark notifications read:', error);
  }
}

async function markNotificationsByRelatedIdRead(relatedId: string, uid: string): Promise<void> {
  if (!relatedId || !uid) return;
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), where('relatedId', '==', relatedId)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    let hasUpdates = false;
    snap.docs.forEach((d) => {
      const readBy = (d.data().readBy as string[] | undefined) || [];
      if (!readBy.includes(uid)) {
        batch.update(d.ref, { readBy: [...readBy.slice(-49), uid] });
        hasUpdates = true;
      }
    });
    if (hasUpdates) {
      await batch.commit();
    }
  } catch (error) {
    console.warn('Failed to clear related notifications:', error);
  }
}

export async function saveBackupSettings(
  actor: ActorInfo,
  previous: BackupSettings,
  next: {
    spreadsheetId: string;
    spreadsheetUrl: string;
    spreadsheetTitle: string;
    autoSyncEnabled: boolean;
    lastSyncedAtIso?: string;
    lastSyncedBy?: string;
    lastSyncCounts?: string;
  }
): Promise<void> {
  const cleanId = next.spreadsheetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 150);
  const cleanUrl = sanitizeExternalUrl(next.spreadsheetUrl, 300);
  const cleanTitle = sanitizeText(next.spreadsheetTitle || '', 150);

  const batch = writeBatch(db);
  batch.set(doc(db, 'backupSettings', 'googleSheets'), {
    spreadsheetId: cleanId,
    spreadsheetUrl: cleanUrl,
    spreadsheetTitle: cleanTitle,
    autoSyncEnabled: Boolean(next.autoSyncEnabled),
    lastSyncedAtIso: sanitizeText(next.lastSyncedAtIso ?? previous.lastSyncedAtIso ?? '', 60),
    lastSyncedBy: sanitizeText(next.lastSyncedBy ?? previous.lastSyncedBy ?? '', 120),
    lastSyncCounts: sanitizeText(next.lastSyncCounts ?? previous.lastSyncCounts ?? '', 240),
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });

  const audit = buildAuditEntry(
    actor,
    'UPDATE_BACKUP_SETTINGS',
    'backupSettings',
    'googleSheets',
    {
      spreadsheetId: previous.spreadsheetId,
      autoSyncEnabled: previous.autoSyncEnabled,
    },
    {
      spreadsheetId: cleanId,
      spreadsheetTitle: cleanTitle,
      autoSyncEnabled: Boolean(next.autoSyncEnabled),
    }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backupSettings/googleSheets');
  }
}

export async function recordBackupSyncStatus(
  actorUid: string,
  actorName: string,
  syncedAtIso: string,
  countsSummary: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'backupSettings', 'googleSheets'), {
      lastSyncedAtIso: sanitizeText(syncedAtIso, 60),
      lastSyncedBy: sanitizeText(actorName, 120),
      lastSyncCounts: sanitizeText(countsSummary, 240),
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not update backup sync timestamp:', error);
  }
}

export async function fetchMembersPrivateContactsMap(
  memberIds: string[]
): Promise<Record<string, MemberPrivateContact>> {
  const map: Record<string, MemberPrivateContact> = {};
  const chunkSize = 15;
  for (let i = 0; i < memberIds.length; i += chunkSize) {
    const chunk = memberIds.slice(i, i + chunkSize);
    const results = await Promise.all(
      chunk.map(async (memberId) => {
        try {
          const snap = await getDoc(doc(db, 'members', memberId, 'private', 'contact'));
          if (snap.exists()) {
            return { memberId, data: snap.data() as MemberPrivateContact };
          }
        } catch {
          // Ignore missing or restricted individual contact
        }
        return null;
      })
    );
    results.forEach((item) => {
      if (item) map[item.memberId] = item.data;
    });
  }
  return map;
}

function triggerServerWebPush(
  payload: { kind: 'payment_submitted'; alertId: string } | { kind: 'payment_approved'; depositId: string }
): void {
  if (typeof fetch !== 'function') return;
  void fetch('/api/push/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}

export async function syncFirestorePushSubscriptionsToServer(idToken: string): Promise<void> {
  if (!idToken) return;
  try {
    const snap = await getDocs(collection(db, 'pushSubscriptions'));
    if (snap.empty) return;
    const subscriptions = snap.docs.map((d) => d.data() as PushSubscriptionDoc);
    await fetch('/api/push/sync-subscriptions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscriptions }),
    });
  } catch {
    // Silent background restore
  }
}

// =========================================================
// 8. GOOGLE DRIVE STORAGE METADATA & AUDIT TRACKING
// =========================================================
export async function saveDriveOrganizationConfig(
  actor: ActorInfo,
  input: {
    accountEmail: string;
    rootFolderId: string;
    rootFolderName: string;
    subfolders: Record<string, string>;
    quotaLimitBytes?: number;
    quotaUsageBytes?: number;
  }
): Promise<void> {
  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    accountEmail: sanitizeText(input.accountEmail, 180),
    rootFolderId: sanitizeText(input.rootFolderId, 128),
    rootFolderName: sanitizeText(input.rootFolderName, 120),
    subfolders: input.subfolders,
    updatedBy: actor.uid,
    updatedByName: sanitizeText(actor.name || actor.email || 'Staff', 120),
    updatedAt: serverTimestamp(),
  };
  if (typeof input.quotaLimitBytes === 'number' && Number.isFinite(input.quotaLimitBytes)) {
    payload.quotaLimitBytes = Math.max(0, Math.round(input.quotaLimitBytes));
  }
  if (typeof input.quotaUsageBytes === 'number' && Number.isFinite(input.quotaUsageBytes)) {
    payload.quotaUsageBytes = Math.max(0, Math.round(input.quotaUsageBytes));
  }

  batch.set(doc(db, 'driveConfig', 'organization'), payload);

  const audit = buildAuditEntry(
    actor,
    'CONFIGURE_GOOGLE_DRIVE',
    'driveConfig',
    'organization',
    null,
    {
      accountEmail: payload.accountEmail,
      rootFolderId: payload.rootFolderId,
      rootFolderName: payload.rootFolderName,
    }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'driveConfig/organization');
  }
}

export async function recordDriveFileMetadata(
  actor: ActorInfo,
  input: {
    driveFileId: string;
    folderId: string;
    folderName: string;
    category: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    sha256: string;
    isPrivate: boolean;
    previewUrl: string;
    uploadDate: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
  }
): Promise<string> {
  const recordId = generateId('DRV');
  const batch = writeBatch(db);
  const payload: DriveFileRecord = {
    recordId,
    driveFileId: sanitizeText(input.driveFileId, 128),
    folderId: sanitizeText(input.folderId, 128),
    folderName: sanitizeText(input.folderName, 80),
    category: sanitizeText(input.category, 60),
    fileName: sanitizeText(input.fileName, 160),
    mimeType: sanitizeText(input.mimeType, 120),
    fileSize: Math.max(1, Math.round(input.fileSize)),
    sha256: sanitizeText(input.sha256, 128),
    isPrivate: Boolean(input.isPrivate),
    previewUrl: sanitizeText(input.previewUrl, 300),
    uploadedBy: actor.uid,
    uploadedByName: sanitizeText(actor.name || actor.email || 'Staff', 120),
    uploadDate: sanitizeText(input.uploadDate, 40),
    status: 'active',
    createdAt: serverTimestamp(),
  };

  if (input.relatedEntityType?.trim()) {
    payload.relatedEntityType = sanitizeText(input.relatedEntityType, 60);
  }
  if (input.relatedEntityId?.trim()) {
    payload.relatedEntityId = sanitizeText(input.relatedEntityId, 128);
  }

  batch.set(doc(db, 'driveFiles', recordId), payload);

  const audit = buildAuditEntry(
    actor,
    'UPLOAD_DRIVE_FILE',
    'driveFiles',
    recordId,
    null,
    {
      driveFileId: payload.driveFileId,
      folderName: payload.folderName,
      category: payload.category,
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      isPrivate: payload.isPrivate,
      relatedEntityId: payload.relatedEntityId || '',
    }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `driveFiles/${recordId}`);
  }
}

export async function recordDriveFileAuditAction(
  actor: ActorInfo,
  action: 'PREVIEW_DRIVE_FILE' | 'DOWNLOAD_DRIVE_FILE',
  record: { recordId: string; driveFileId: string; fileName: string; category: string }
): Promise<void> {
  try {
    const audit = buildAuditEntry(actor, action, 'driveFiles', record.recordId, null, {
      driveFileId: record.driveFileId,
      fileName: record.fileName,
      category: record.category,
    });
    await setDoc(doc(db, 'auditLogs', audit.id), audit.payload);
  } catch {
    // Non-blocking audit log write
  }
}

export async function markDriveFileDeletedInFirestore(
  actor: ActorInfo,
  record: DriveFileRecord,
  reason?: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'driveFiles', record.recordId), {
    status: 'deleted',
    deletedBy: actor.uid,
    deletedAt: serverTimestamp(),
  });

  // Clean up non-financial media display references safely while keeping financial & audit history intact
  if (record.relatedEntityId && record.relatedEntityType === 'member') {
    const memberRef = doc(db, 'members', record.relatedEntityId);
    const snap = await getDoc(memberRef).catch(() => null);
    if (snap?.exists() && String(snap.data().photoURL || '').includes(record.driveFileId)) {
      batch.update(memberRef, { photoURL: '', updatedAt: serverTimestamp() });
    }
  } else if (record.relatedEntityId && record.relatedEntityType === 'event') {
    const eventRef = doc(db, 'events', record.relatedEntityId);
    const snap = await getDoc(eventRef).catch(() => null);
    if (snap?.exists() && String(snap.data().coverImage || '').includes(record.driveFileId)) {
      batch.update(eventRef, { coverImage: '', updatedAt: serverTimestamp() });
    }
  } else if (record.relatedEntityId && record.relatedEntityType === 'activity') {
    const actRef = doc(db, 'activities', record.relatedEntityId);
    const snap = await getDoc(actRef).catch(() => null);
    if (snap?.exists() && String(snap.data().coverImage || '').includes(record.driveFileId)) {
      batch.update(actRef, { coverImage: '', updatedAt: serverTimestamp() });
    }
  }

  const audit = buildAuditEntry(
    actor,
    'DELETE_DRIVE_FILE',
    'driveFiles',
    record.recordId,
    {
      driveFileId: record.driveFileId,
      fileName: record.fileName,
      folderName: record.folderName,
      category: record.category,
      fileSize: record.fileSize,
    },
    { status: 'deleted' },
    reason || 'Deleted by authorized staff; financial and approval audit logs preserved.'
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `driveFiles/${record.recordId}`);
  }
}

export async function migratePaymentRequestScreenshotToDrive(
  actor: ActorInfo,
  req: PaymentRequest,
  drivePreviewUrl: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'paymentRequests', req.requestId), {
    screenshotURL: sanitizeMediaRef(drivePreviewUrl, 300),
  });
  const audit = buildAuditEntry(
    actor,
    'SYNC_PAYMENT_SCREENSHOT_TO_DRIVE',
    'paymentRequests',
    req.requestId,
    { hadInlineScreenshot: Boolean(req.screenshotURL?.startsWith('data:')) },
    { screenshotURL: drivePreviewUrl }
  );
  batch.set(doc(db, 'auditLogs', audit.id), audit.payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `paymentRequests/${req.requestId}`);
  }
}

