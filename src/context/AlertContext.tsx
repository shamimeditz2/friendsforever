import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
import { PublicAlert } from '../types/ffa';
import {
  formatBDT,
  getDhakaNowParts,
  MONTHS_BN,
  toDateFromFirestore,
} from '../lib/formatters';
import { syncFirestorePushSubscriptionsToServer } from '../lib/dbService';
import {
  dispatchDeviceNotification,
  getBrowserNotificationPermission,
  getLastMonthlyRemindedDay,
  isIOSDevice,
  isNotificationSupported,
  isStandaloneMode,
  loadNotificationPrefs,
  loadSeenAlertKeys,
  NotificationPermissionState,
  NotificationPrefs,
  registerNotificationServiceWorker,
  registerPeriodicMonthlySync,
  rememberSeenAlertKey,
  requestDeviceNotificationPermission,
  saveNotificationPrefs,
  sendServerTestPush,
  setLastMonthlyRemindedDay,
  subscribeToWebPush,
  syncWebPushPreferences,
  unsubscribeFromWebPush,
} from '../lib/notificationService';

export interface LiveAlertItem {
  id: string;
  kind: 'payment_submitted' | 'payment_approved' | 'monthly_reminder';
  title: string;
  message: string;
  createdAtMs: number;
  read: boolean;
}

interface AlertContextValue {
  supported: boolean;
  permission: NotificationPermissionState;
  prefs: NotificationPrefs;
  isActive: boolean;
  isIOS: boolean;
  isStandalone: boolean;
  isMonthlyWindow: boolean;
  currentMonthBn: string;
  currentYear: number;
  currentDay: number;
  bannerDismissed: boolean;
  dismissMonthlyBanner: () => void;
  liveAlerts: LiveAlertItem[];
  unreadCount: number;
  markAllAlertsRead: () => void;
  enableAlerts: () => Promise<{ ok: boolean; reason?: string }>;
  disableAlerts: () => void;
  updatePrefs: (patch: Partial<NotificationPrefs>) => void;
  sendTestAlert: () => Promise<boolean>;
}

const AlertContext = createContext<AlertContextValue | null>(null);
const BANNER_DISMISS_KEY = 'ffa17_monthly_banner_dismissed_day_v1';

export const AlertProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, isStaff, user } = useAuth();
  const { loading: dataLoading, deposits } = useData();
  const staffPushSyncedRef = useRef(false);

  const [supported] = useState<boolean>(() => isNotificationSupported());
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [liveAlerts, setLiveAlerts] = useState<LiveAlertItem[]>([]);

  const dhakaNow = getDhakaNowParts();
  const [dhakaDateState, setDhakaDateState] = useState(dhakaNow);

  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(BANNER_DISMISS_KEY) === dhakaNow.dateIso;
    } catch {
      return false;
    }
  });

  const isActive = permission === 'granted' && prefs.enabled;
  const isMonthlyWindow = dhakaDateState.day >= 1 && dhakaDateState.day <= 10;

  const knownDepositIdsRef = useRef<Set<string>>(new Set());
  const depositsBaselineReadyRef = useRef(false);

  const knownPublicAlertIdsRef = useRef<Set<string>>(new Set());
  const publicAlertsBaselineReadyRef = useRef(false);

  const pushLiveAlert = useCallback((item: LiveAlertItem) => {
    setLiveAlerts((prev) => {
      if (prev.some((x) => x.id === item.id)) return prev;
      return [item, ...prev].slice(0, 20);
    });
  }, []);

  // Register Service Worker and ensure active Web Push subscription stays synced
  useEffect(() => {
    registerNotificationServiceWorker().then((reg) => {
      if (getBrowserNotificationPermission() === 'granted' && prefs.enabled) {
        registerPeriodicMonthlySync(reg);
        void subscribeToWebPush(prefs);
      }
    });
  }, [prefs.enabled]);

  // Restore persisted Firestore push subscriptions onto the server once when staff signs in
  useEffect(() => {
    if (!authReady || !isStaff || !user || staffPushSyncedRef.current) return;
    staffPushSyncedRef.current = true;
    user
      .getIdToken()
      .then((token) => syncFirestorePushSubscriptionsToServer(token))
      .catch(() => undefined);
  }, [authReady, isStaff, user]);

  // Keep permission state fresh when user returns to tab after changing browser settings
  useEffect(() => {
    const syncPerm = () => {
      setPermission(getBrowserNotificationPermission());
      setDhakaDateState(getDhakaNowParts());
    };
    window.addEventListener('focus', syncPerm);
    document.addEventListener('visibilitychange', syncPerm);
    return () => {
      window.removeEventListener('focus', syncPerm);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, []);

  // Trigger 1: Payment Approved (watches real-time approved deposits)
  useEffect(() => {
    if (dataLoading) return;

    const approvedList = deposits.filter((d) => d.status === 'approved' && !d.isReversal);
    if (!depositsBaselineReadyRef.current) {
      approvedList.forEach((d) => knownDepositIdsRef.current.add(d.depositId));
      depositsBaselineReadyRef.current = true;
      return;
    }

    const seenKeys = loadSeenAlertKeys();
    const nowMs = Date.now();

    approvedList.forEach((d) => {
      if (knownDepositIdsRef.current.has(d.depositId)) return;
      knownDepositIdsRef.current.add(d.depositId);

      const createdDate = toDateFromFirestore(d.approvedAt || d.createdAt);
      const isRecent = !createdDate || nowMs - createdDate.getTime() <= 15 * 60 * 1000;
      if (!isRecent) return;

      const key = `dep_${d.depositId}`;
      const monthName = MONTHS_BN[(d.month || 1) - 1] || '';
      const title = '✅ পেমেন্ট অনুমোদিত · FFA-17';
      const body = `${d.memberName}-এর ${formatBDT(d.amount)} (${monthName} ${d.year}) অনুদান অনুমোদিত হয়ে তহবিলে যুক্ত হয়েছে।`;

      pushLiveAlert({
        id: key,
        kind: 'payment_approved',
        title,
        message: body,
        createdAtMs: nowMs,
        read: false,
      });

      if (isActive && prefs.notifyPaymentApproved && !seenKeys.has(key)) {
        rememberSeenAlertKey(key);
        dispatchDeviceNotification({
          title,
          body,
          tag: `ffa-approved-${d.depositId}`,
          url: '/',
        });
      }
    });
  }, [dataLoading, deposits, isActive, prefs.notifyPaymentApproved, pushLiveAlert]);

  // Trigger 2: New Payment Submitted (watches PII-free publicAlerts collection)
  useEffect(() => {
    if (!authReady) return;

    const alertsQuery = query(
      collection(db, 'publicAlerts'),
      where('type', '==', 'payment_submitted')
    );

    const unsub = onSnapshot(
      alertsQuery,
      (snap) => {
        const docs = snap.docs
          .map((d) => d.data() as PublicAlert)
          .sort((a, b) => {
            const ta = toDateFromFirestore(a.createdAt)?.getTime() || 0;
            const tb = toDateFromFirestore(b.createdAt)?.getTime() || 0;
            return tb - ta;
          });

        if (!publicAlertsBaselineReadyRef.current) {
          docs.forEach((a) => knownPublicAlertIdsRef.current.add(a.alertId));
          publicAlertsBaselineReadyRef.current = true;
          return;
        }

        const seenKeys = loadSeenAlertKeys();
        const nowMs = Date.now();

        docs.forEach((a) => {
          if (knownPublicAlertIdsRef.current.has(a.alertId)) return;
          knownPublicAlertIdsRef.current.add(a.alertId);

          const createdDate = toDateFromFirestore(a.createdAt);
          const isRecent = !createdDate || nowMs - createdDate.getTime() <= 15 * 60 * 1000;
          if (!isRecent) return;

          const key = `alt_${a.alertId}`;
          const monthName = MONTHS_BN[(a.month || 1) - 1] || '';
          const title = '💳 নতুন অনুদান জমা পড়েছে · FFA-17';
          const body = `${a.memberName} (${a.paymentMethod}) ${formatBDT(a.amount)} (${monthName} ${a.year}) যাচাইয়ের জন্য পাঠিয়েছেন।`;

          pushLiveAlert({
            id: key,
            kind: 'payment_submitted',
            title,
            message: body,
            createdAtMs: nowMs,
            read: false,
          });

          if (isActive && prefs.notifyNewPayment && !seenKeys.has(key)) {
            rememberSeenAlertKey(key);
            dispatchDeviceNotification({
              title,
              body,
              tag: `ffa-submitted-${a.alertId}`,
              url: '/',
            });
          }
        });
      },
      (err) => {
        console.warn('Public alerts listener warning:', err);
      }
    );

    return () => unsub();
  }, [authReady, isActive, prefs.notifyNewPayment, pushLiveAlert]);

  // Trigger 3: Monthly Donation Reminder (1st–10th of each month, Asia/Dhaka)
  const checkAndTriggerMonthlyReminder = useCallback(() => {
    const nowParts = getDhakaNowParts();
    setDhakaDateState(nowParts);

    if (nowParts.day < 1 || nowParts.day > 10) return;
    if (!isActive || !prefs.notifyMonthlyReminder) return;

    const lastDay = getLastMonthlyRemindedDay();
    if (lastDay === nowParts.dateIso) return;

    setLastMonthlyRemindedDay(nowParts.dateIso);
    const monthName = MONTHS_BN[(nowParts.month || 1) - 1] || '';
    const title = '📢 মাসিক অনুদান রিমাইন্ডার (১–১০ তারিখ)';
    const body = `চলতি ${monthName} ${nowParts.year}-এর অনুদান জমা দেওয়ার সময় চলছে। সামর্থ্য অনুযায়ী অনুদান দিয়ে মানবতার পাশে দাঁড়ান — FFA-17`;

    pushLiveAlert({
      id: `monthly_${nowParts.dateIso}`,
      kind: 'monthly_reminder',
      title,
      message: body,
      createdAtMs: Date.now(),
      read: false,
    });

    dispatchDeviceNotification({
      title,
      body,
      tag: `ffa-monthly-${nowParts.dateIso}`,
      url: '/?page=payment',
    });
  }, [isActive, prefs.notifyMonthlyReminder, pushLiveAlert]);

  useEffect(() => {
    if (!isActive || !prefs.notifyMonthlyReminder) return;

    const initialTimer = window.setTimeout(() => {
      checkAndTriggerMonthlyReminder();
    }, 1500);

    const intervalTimer = window.setInterval(() => {
      checkAndTriggerMonthlyReminder();
    }, 15 * 60 * 1000);

    const onVis = () => {
      if (!document.hidden) {
        checkAndTriggerMonthlyReminder();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [checkAndTriggerMonthlyReminder, isActive, prefs.notifyMonthlyReminder]);

  const enableAlerts = useCallback(async (): Promise<{ ok: boolean; reason?: string }> => {
    if (!isNotificationSupported()) {
      return {
        ok: false,
        reason: isIOSDevice()
          ? 'আইফোন (iOS)-এ নোটিফিকেশন পেতে Safari-এর Share বাটন থেকে "Add to Home Screen" করে অ্যাপটি ওপেন করুন।'
          : 'এই ব্রাউজারে পুশ নোটিফিকেশন সাপোর্ট করে না।',
      };
    }

    const perm = await requestDeviceNotificationPermission();
    setPermission(perm);

    if (perm !== 'granted') {
      return {
        ok: false,
        reason:
          perm === 'denied'
            ? 'ব্রাউজার সেটিংস থেকে এই সাইটের Notification পারমিশন ব্লক করা আছে। অনুগ্রহ করে ব্রাউজারের Lock/Site Settings থেকে Allow করুন।'
            : 'নোটিফিকেশন চালু করার অনুমতি দেওয়া হয়নি।',
      };
    }

    const nextPrefs: NotificationPrefs = {
      ...prefs,
      enabled: true,
    };
    setPrefs(nextPrefs);
    saveNotificationPrefs(nextPrefs);

    const pushSubscribed = await subscribeToWebPush(nextPrefs);

    if (pushSubscribed) {
      await sendServerTestPush().catch(() => false);
    } else {
      await dispatchDeviceNotification({
        title: '🔔 FFA-17 নোটিফিকেশন চালু হয়েছে',
        body: 'এখন থেকে নতুন পেমেন্ট, পেমেন্ট অনুমোদন এবং প্রতি মাসের ১–১০ তারিখ অনুদান রিমাইন্ডার পাবেন।',
        tag: 'ffa-welcome-alert',
        url: '/',
      });
    }

    // If today is between 1st and 10th, immediately mark/send monthly reminder if applicable
    const nowParts = getDhakaNowParts();
    if (
      nowParts.day >= 1 &&
      nowParts.day <= 10 &&
      nextPrefs.notifyMonthlyReminder &&
      getLastMonthlyRemindedDay() !== nowParts.dateIso
    ) {
      setLastMonthlyRemindedDay(nowParts.dateIso);
      const monthName = MONTHS_BN[(nowParts.month || 1) - 1] || '';
      const rTitle = '📢 মাসিক অনুদান রিমাইন্ডার (১–১০ তারিখ)';
      const rBody = `চলতি ${monthName} ${nowParts.year}-এর অনুদান জমা দেওয়ার সময় চলছে।`;
      pushLiveAlert({
        id: `monthly_${nowParts.dateIso}`,
        kind: 'monthly_reminder',
        title: rTitle,
        message: rBody,
        createdAtMs: Date.now(),
        read: false,
      });
    }

    return { ok: true };
  }, [prefs, pushLiveAlert]);

  const disableAlerts = useCallback(() => {
    const nextPrefs: NotificationPrefs = {
      ...prefs,
      enabled: false,
    };
    setPrefs(nextPrefs);
    saveNotificationPrefs(nextPrefs);
    void unsubscribeFromWebPush(nextPrefs);
  }, [prefs]);

  const updatePrefs = useCallback(
    (patch: Partial<NotificationPrefs>) => {
      const next = { ...prefs, ...patch };
      setPrefs(next);
      saveNotificationPrefs(next);
      if (next.enabled && getBrowserNotificationPermission() === 'granted') {
        void syncWebPushPreferences(next);
      }
    },
    [prefs]
  );

  const sendTestAlert = useCallback(async (): Promise<boolean> => {
    const monthName = MONTHS_BN[(dhakaDateState.month || 1) - 1] || '';
    const title = '🔔 টেস্ট অ্যালার্ট · FFA-17';
    const body = `নোটিফিকেশন সিস্টেম সঠিকভাবে কাজ করছে (${monthName} ${dhakaDateState.year})।`;
    pushLiveAlert({
      id: `test_${Date.now()}`,
      kind: 'monthly_reminder',
      title,
      message: body,
      createdAtMs: Date.now(),
      read: false,
    });
    const pushed = await sendServerTestPush();
    if (pushed) return true;
    return dispatchDeviceNotification({
      title,
      body,
      tag: `ffa-test-${Date.now()}`,
      url: '/?page=payment',
    });
  }, [dhakaDateState.month, dhakaDateState.year, pushLiveAlert]);

  const markAllAlertsRead = useCallback(() => {
    setLiveAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  }, []);

  const dismissMonthlyBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(BANNER_DISMISS_KEY, dhakaDateState.dateIso);
    } catch {
      // ignore
    }
  }, [dhakaDateState.dateIso]);

  const unreadCount = useMemo(
    () => liveAlerts.filter((a) => !a.read).length,
    [liveAlerts]
  );

  return (
    <AlertContext.Provider
      value={{
        supported,
        permission,
        prefs,
        isActive,
        isIOS: isIOSDevice(),
        isStandalone: isStandaloneMode(),
        isMonthlyWindow,
        currentMonthBn: MONTHS_BN[(dhakaDateState.month || 1) - 1] || '',
        currentYear: dhakaDateState.year,
        currentDay: dhakaDateState.day,
        bannerDismissed,
        dismissMonthlyBanner,
        liveAlerts,
        unreadCount,
        markAllAlertsRead,
        enableAlerts,
        disableAlerts,
        updatePrefs,
        sendTestAlert,
      }}
    >
      {children}
    </AlertContext.Provider>
  );
};

export function useAlerts(): AlertContextValue {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error('useAlerts must be used within AlertProvider');
  return ctx;
}
