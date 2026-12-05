import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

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
const PUSH_SUB_ID_KEY = 'ffa17_push_sub_id_v1';
const PUSH_SECRET_KEY = 'ffa17_push_device_secret_v1';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isWebPushSupported(): boolean {
  return (
    isNotificationSupported() &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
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

function generateSecureToken(prefix: string, byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex}`;
}

export function getOrCreatePushDeviceIdentity(): { subId: string; deviceSecret: string } {
  let subId = '';
  let deviceSecret = '';
  try {
    subId = window.localStorage.getItem(PUSH_SUB_ID_KEY) || '';
    deviceSecret = window.localStorage.getItem(PUSH_SECRET_KEY) || '';
  } catch {
    // ignore
  }
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(subId)) {
    subId = generateSecureToken('SUB', 12);
    try {
      window.localStorage.setItem(PUSH_SUB_ID_KEY, subId);
    } catch {
      // ignore
    }
  }
  if (!/^[a-zA-Z0-9_-]{12,128}$/.test(deviceSecret)) {
    deviceSecret = generateSecureToken('SEC', 16);
    try {
      window.localStorage.setItem(PUSH_SECRET_KEY, deviceSecret);
    } catch {
      // ignore
    }
  }
  return { subId, deviceSecret };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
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

async function persistPushSubscriptionToStores(
  subscription: PushSubscription,
  prefs: NotificationPrefs
): Promise<boolean> {
  const json = subscription.toJSON();
  const endpoint = json.endpoint || subscription.endpoint;
  const p256dh = json.keys?.p256dh || '';
  const auth = json.keys?.auth || '';
  if (!endpoint || !p256dh || !auth) return false;

  const { subId, deviceSecret } = getOrCreatePushDeviceIdentity();

  const [serverOk] = await Promise.all([
    fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subId,
        deviceSecret,
        subscription: { endpoint, keys: { p256dh, auth } },
        prefs,
      }),
    })
      .then((r) => r.ok)
      .catch(() => false),
    setDoc(doc(db, 'pushSubscriptions', subId), {
      subId,
      deviceSecret,
      endpoint: endpoint.slice(0, 1000),
      p256dh: p256dh.slice(0, 256),
      auth: auth.slice(0, 128),
      enabled: Boolean(prefs.enabled),
      notifyNewPayment: Boolean(prefs.notifyNewPayment),
      notifyPaymentApproved: Boolean(prefs.notifyPaymentApproved),
      notifyMonthlyReminder: Boolean(prefs.notifyMonthlyReminder),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined),
  ]);

  return serverOk;
}

export async function subscribeToWebPush(prefs: NotificationPrefs): Promise<boolean> {
  if (!isWebPushSupported() || getBrowserNotificationPermission() !== 'granted') {
    return false;
  }

  try {
    const reg = await registerNotificationServiceWorker();
    if (!reg || !reg.pushManager) return false;

    const keyRes = await fetch('/api/push/vapid-public-key');
    if (!keyRes.ok) return false;
    const { publicKey } = (await keyRes.json()) as { publicKey?: string };
    if (!publicKey) return false;

    const desiredKeyBytes = urlBase64ToUint8Array(publicKey);
    let sub = await reg.pushManager.getSubscription();

    if (sub && sub.options?.applicationServerKey) {
      const currentKeyBytes = new Uint8Array(sub.options.applicationServerKey);
      if (!uint8ArraysEqual(currentKeyBytes, desiredKeyBytes)) {
        await sub.unsubscribe().catch(() => false);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: desiredKeyBytes,
      });
    }

    return await persistPushSubscriptionToStores(sub, { ...prefs, enabled: true });
  } catch {
    return false;
  }
}

export async function syncWebPushPreferences(prefs: NotificationPrefs): Promise<boolean> {
  if (!isWebPushSupported() || getBrowserNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    const reg = await registerNotificationServiceWorker();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) {
      return prefs.enabled ? await subscribeToWebPush(prefs) : false;
    }
    return await persistPushSubscriptionToStores(sub, prefs);
  } catch {
    return false;
  }
}

export async function unsubscribeFromWebPush(prefs: NotificationPrefs): Promise<void> {
  const { subId, deviceSecret } = getOrCreatePushDeviceIdentity();
  try {
    const reg = await registerNotificationServiceWorker();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      await persistPushSubscriptionToStores(sub, { ...prefs, enabled: false }).catch(() => false);
      await sub.unsubscribe().catch(() => false);
    }
  } catch {
    // ignore
  }

  await fetch('/api/push/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subId, deviceSecret }),
  }).catch(() => undefined);
}

export async function sendServerTestPush(): Promise<boolean> {
  const { subId, deviceSecret } = getOrCreatePushDeviceIdentity();
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subId, deviceSecret }),
    });
    return res.ok;
  } catch {
    return false;
  }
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
      if (typeof reg.getNotifications === 'function') {
        const existing = await reg.getNotifications({ tag: params.tag }).catch(() => []);
        if (existing.length > 0) {
          return true;
        }
      }
      await reg.showNotification(params.title, {
        body: params.body,
        tag: params.tag,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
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
      icon: '/pwa-192x192.png',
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
