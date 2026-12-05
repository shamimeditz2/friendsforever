export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface NotificationPrefs {
  enabled: boolean;
  notifyNewPayment: boolean;
  notifyPaymentApproved: boolean;
  notifyMonthlyReminder: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  notifyNewPayment: true,
  notifyPaymentApproved: true,
  notifyMonthlyReminder: true,
};

const PREFS_KEY = 'ffa17_alert_prefs_v1';
const MONTHLY_DAY_KEY = 'ffa17_monthly_reminded_day_v1';
const SEEN_ALERT_KEYS_KEY = 'ffa17_seen_alert_keys_v1';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission as NotificationPermissionState;
}

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      notifyNewPayment: parsed.notifyNewPayment !== false,
      notifyPaymentApproved: parsed.notifyPaymentApproved !== false,
      notifyMonthlyReminder: parsed.notifyMonthlyReminder !== false,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getLastMonthlyRemindedDay(): string {
  try {
    return window.localStorage.getItem(MONTHLY_DAY_KEY) || '';
  } catch {
    return '';
  }
}

export function setLastMonthlyRemindedDay(dateIso: string): void {
  try {
    window.localStorage.setItem(MONTHLY_DAY_KEY, dateIso);
  } catch {
    // ignore storage errors
  }
}

export function loadSeenAlertKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_ALERT_KEYS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function rememberSeenAlertKey(key: string): void {
  try {
    const current = Array.from(loadSeenAlertKeys());
    if (!current.includes(key)) {
      current.push(key);
    }
    window.localStorage.setItem(SEEN_ALERT_KEYS_KEY, JSON.stringify(current.slice(-80)));
  } catch {
    // ignore storage errors
  }
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (swRegistrationPromise) {
    return swRegistrationPromise;
  }
  swRegistrationPromise = navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then(async (reg) => {
      try {
        await navigator.serviceWorker.ready;
      } catch {
        // ignore
      }
      return reg;
    })
    .catch(() => null);

  return swRegistrationPromise;
}

export async function registerPeriodicMonthlySync(
  reg: ServiceWorkerRegistration | null
): Promise<void> {
  if (!reg) return;
  try {
    const regWithSync = reg as ServiceWorkerRegistration & {
      periodicSync?: {
        register: (tag: string, options?: { minInterval?: number }) => Promise<void>;
      };
    };
    if (regWithSync.periodicSync) {
      await regWithSync.periodicSync.register('ffa-monthly-reminder', {
        minInterval: 12 * 60 * 60 * 1000,
      });
    }
  } catch {
    // Periodic Background Sync is only allowed on installed PWAs in Chromium
  }
}

export async function requestDeviceNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  let result = Notification.permission as NotificationPermissionState;
  if (result === 'default') {
    result = (await Notification.requestPermission()) as NotificationPermissionState;
  }
  if (result === 'granted') {
    const reg = await registerNotificationServiceWorker();
    await registerPeriodicMonthlySync(reg);
  }
  return result;
}

export async function dispatchDeviceNotification(params: {
  title: string;
  body: string;
  tag: string;
  url?: string;
}): Promise<boolean> {
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }

  try {
    const reg =
      (await registerNotificationServiceWorker()) ||
      ('serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null);

    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(params.title, {
        body: params.body,
        tag: params.tag,
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        data: { url: params.url || '/' },
      });
      return true;
    }
  } catch {
    // Fallback to Notification constructor below on desktop browsers
  }

  try {
    const n = new Notification(params.title, {
      body: params.body,
      tag: params.tag,
      icon: '/favicon.ico',
    });
    if (params.url) {
      n.onclick = () => {
        window.focus();
        n.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}
