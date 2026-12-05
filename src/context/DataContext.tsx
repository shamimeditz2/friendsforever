import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { syncMissingMemberPhoneHints } from '../lib/dbService';
import {
  AssociationEvent,
  AssociationSettings,
  AuditLog,
  BackupSettings,
  DEFAULT_ASSOCIATION_SETTINGS,
  DEFAULT_BACKUP_SETTINGS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_PAYMENT_SETTINGS,
  Deposit,
  DriveFileRecord,
  DriveOrganizationConfig,
  Expense,
  ExpenseCategory,
  FinancialSnapshot,
  GalleryAlbum,
  MemberPublic,
  Notice,
  PaymentRequest,
  PaymentSettings,
  SocialActivity,
  StaffNotification,
  UserAccount,
} from '../types/ffa';
import { computeFinancialSummary, FinancialSummary } from '../lib/financialService';

interface DataContextValue {
  loading: boolean;
  members: MemberPublic[];
  deposits: Deposit[];
  expenses: Expense[];
  paymentRequests: PaymentRequest[];
  activities: SocialActivity[];
  gallery: GalleryAlbum[];
  events: AssociationEvent[];
  notices: Notice[];
  notifications: StaffNotification[];
  expenseCategories: ExpenseCategory[];
  associationSettings: AssociationSettings;
  paymentSettings: PaymentSettings;
  backupSettings: BackupSettings;
  driveFiles: DriveFileRecord[];
  driveConfig: DriveOrganizationConfig | null;
  auditLogs: AuditLog[];
  staffUsers: UserAccount[];
  snapshot: FinancialSnapshot | null;
  summary: FinancialSummary;
  unreadNotificationCount: number;
  pendingPaymentCount: number;
}

const DataContext = createContext<DataContextValue | null>(null);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, isStaff, isAdmin, user, hasPermission } = useAuth();
  const checkedPhoneHintIdsRef = useRef<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<MemberPublic[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>([]);
  const [activities, setActivities] = useState<SocialActivity[]>([]);
  const [gallery, setGallery] = useState<GalleryAlbum[]>([]);
  const [events, setEvents] = useState<AssociationEvent[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>(
    DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      categoryId: c.id,
      name: c.name,
      nameBn: c.nameBn,
      active: true,
      createdBy: 'system',
    }))
  );
  const [associationSettings, setAssociationSettings] = useState<AssociationSettings>(
    DEFAULT_ASSOCIATION_SETTINGS
  );
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(
    DEFAULT_PAYMENT_SETTINGS
  );
  const [backupSettings, setBackupSettings] = useState<BackupSettings>(
    DEFAULT_BACKUP_SETTINGS
  );
  const [driveFiles, setDriveFiles] = useState<DriveFileRecord[]>([]);
  const [driveConfig, setDriveConfig] = useState<DriveOrganizationConfig | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserAccount[]>([]);
  const [snapshot, setSnapshot] = useState<FinancialSnapshot | null>(null);

  // Public transparency listeners (safe for anonymous visitors & authenticated users)
  useEffect(() => {
    if (!authReady) return;

    const unsubs: (() => void)[] = [];
    let resolvedCount = 0;
    const markDone = () => {
      resolvedCount++;
      if (resolvedCount >= 4) setLoading(false);
    };

    const membersQuery = isStaff
      ? collection(db, 'members')
      : query(
          collection(db, 'members'),
          where('publicVisibility', '==', true),
          where('status', '==', 'active')
        );
    unsubs.push(
      onSnapshot(
        membersQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as MemberPublic)
            .sort((a, b) => a.memberId.localeCompare(b.memberId));
          setMembers(list);
          markDone();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'members')
      )
    );

    const depositsQuery = isStaff
      ? collection(db, 'deposits')
      : query(collection(db, 'deposits'), where('status', 'in', ['approved', 'reversed']));
    unsubs.push(
      onSnapshot(
        depositsQuery,
        (snap) => {
          setDeposits(snap.docs.map((d) => d.data() as Deposit));
          markDone();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'deposits')
      )
    );

    const expensesQuery = isStaff
      ? collection(db, 'expenses')
      : query(collection(db, 'expenses'), where('status', 'in', ['approved', 'reversed']));
    unsubs.push(
      onSnapshot(
        expensesQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Expense)
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setExpenses(list);
          markDone();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
      )
    );

    const activitiesQuery = isStaff
      ? collection(db, 'activities')
      : query(collection(db, 'activities'), where('status', '==', 'published'));
    unsubs.push(
      onSnapshot(
        activitiesQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as SocialActivity)
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setActivities(list);
          markDone();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'activities')
      )
    );

    const galleryQuery = isStaff
      ? collection(db, 'gallery')
      : query(collection(db, 'gallery'), where('archived', '==', false));
    unsubs.push(
      onSnapshot(
        galleryQuery,
        (snap) => {
          setGallery(snap.docs.map((d) => d.data() as GalleryAlbum));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'gallery')
      )
    );

    const eventsQuery = isStaff
      ? collection(db, 'events')
      : query(collection(db, 'events'), where('published', '==', true));
    unsubs.push(
      onSnapshot(
        eventsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as AssociationEvent)
            .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          setEvents(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'events')
      )
    );

    const noticesQuery = isStaff
      ? collection(db, 'notices')
      : query(collection(db, 'notices'), where('published', '==', true));
    unsubs.push(
      onSnapshot(
        noticesQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Notice)
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
          setNotices(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notices')
      )
    );

    const catQuery = isStaff
      ? collection(db, 'expenseCategories')
      : query(collection(db, 'expenseCategories'), where('active', '==', true));
    unsubs.push(
      onSnapshot(
        catQuery,
        (snap) => {
          if (!snap.empty) {
            setExpenseCategories(snap.docs.map((d) => d.data() as ExpenseCategory));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expenseCategories')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'associationSettings', 'general'),
        (snap) => {
          if (snap.exists()) {
            setAssociationSettings({
              ...DEFAULT_ASSOCIATION_SETTINGS,
              ...(snap.data() as AssociationSettings),
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'associationSettings/general')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'paymentSettings', 'accounts'),
        (snap) => {
          if (snap.exists()) {
            setPaymentSettings(snap.data() as PaymentSettings);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'paymentSettings/accounts')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'financialSnapshots', 'summary'),
        (snap) => {
          if (snap.exists()) {
            setSnapshot(snap.data() as FinancialSnapshot);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'financialSnapshots/summary')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isStaff]);

  // Privileged staff-only listeners (never attached for public visitors)
  useEffect(() => {
    if (!authReady || !isStaff) {
      setPaymentRequests([]);
      setNotifications([]);
      setAuditLogs([]);
      setStaffUsers([]);
      setBackupSettings(DEFAULT_BACKUP_SETTINGS);
      setDriveFiles([]);
      setDriveConfig(null);
      return;
    }

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'backupSettings', 'googleSheets'),
        (snap) => {
          if (snap.exists()) {
            setBackupSettings({
              ...DEFAULT_BACKUP_SETTINGS,
              ...(snap.data() as BackupSettings),
            });
          } else {
            setBackupSettings(DEFAULT_BACKUP_SETTINGS);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'backupSettings/googleSheets')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'driveConfig', 'organization'),
        (snap) => {
          setDriveConfig(snap.exists() ? (snap.data() as DriveOrganizationConfig) : null);
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'driveConfig/organization')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'driveFiles'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as DriveFileRecord)
            .sort((a, b) => (b.uploadDate || '').localeCompare(a.uploadDate || ''));
          setDriveFiles(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'driveFiles')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'paymentRequests'),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as PaymentRequest);
          setPaymentRequests(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'paymentRequests')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'notifications'),
        (snap) => {
          setNotifications(snap.docs.map((d) => d.data() as StaffNotification));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'auditLogs'),
          (snap) => {
            setAuditLogs(snap.docs.map((d) => d.data() as AuditLog));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            setStaffUsers(snap.docs.map((d) => d.data() as UserAccount));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isStaff, isAdmin]);

  // Silently backfill masked phoneHint for existing members when member-managing staff is signed in
  useEffect(() => {
    if (!authReady || !isStaff || !hasPermission('manage_members') || members.length === 0) {
      return;
    }
    const unchecked = members.filter(
      (m) =>
        (!m.phoneHint || m.phoneHint.startsWith('+8801')) &&
        !checkedPhoneHintIdsRef.current.has(m.memberId)
    );
    if (unchecked.length === 0) return;
    unchecked.forEach((m) => checkedPhoneHintIdsRef.current.add(m.memberId));
    syncMissingMemberPhoneHints(unchecked).catch(() => {
      // Ignore background sync failures silently
    });
  }, [authReady, isStaff, hasPermission, members]);

  const summary = useMemo(() => computeFinancialSummary(deposits, expenses), [deposits, expenses]);

  const unreadNotificationCount = useMemo(() => {
    if (!user?.uid) return 0;
    const resolvedRequestIds = new Set(
      paymentRequests.filter((r) => r.status !== 'pending').map((r) => r.requestId)
    );
    return notifications.filter((n) => {
      if (n.readBy?.includes(user.uid)) return false;
      if (n.type === 'payment_request' && n.relatedId && resolvedRequestIds.has(n.relatedId)) {
        return false;
      }
      return true;
    }).length;
  }, [notifications, paymentRequests, user?.uid]);

  const pendingPaymentCount = useMemo(
    () => paymentRequests.filter((r) => r.status === 'pending').length,
    [paymentRequests]
  );

  return (
    <DataContext.Provider
      value={{
        loading,
        members,
        deposits,
        expenses,
        paymentRequests,
        activities,
        gallery,
        events,
        notices,
        notifications,
        expenseCategories,
        associationSettings,
        paymentSettings,
        backupSettings,
        driveFiles,
        driveConfig,
        auditLogs,
        staffUsers,
        snapshot,
        summary,
        unreadNotificationCount,
        pendingPaymentCount,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
