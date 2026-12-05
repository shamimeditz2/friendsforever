import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import * as webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, '.data');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');
const STATE_FILE = path.join(DATA_DIR, 'push-state.json');

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const BOOTSTRAPPED_OWNER_EMAIL = 'shamimhasan809@gmail.com';

const MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

interface PushPrefs {
  enabled: boolean;
  notifyNewPayment: boolean;
  notifyPaymentApproved: boolean;
  notifyMonthlyReminder: boolean;
}

interface StoredPushSubscription {
  subId: string;
  deviceSecret: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  prefs: PushPrefs;
  updatedAtMs: number;
}

interface PushRuntimeState {
  lastMonthlyBroadcastDate: string;
  sentEventKeys: string[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const envSubject = (process.env.VAPID_SUBJECT || '').trim() || `mailto:${BOOTSTRAPPED_OWNER_EMAIL}`;

  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject: envSubject };
  }

  ensureDataDir();
  if (fs.existsSync(VAPID_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject: envSubject };
      }
    } catch {
      // Regenerate below if corrupted
    }
  }

  const generated = webpush.generateVAPIDKeys();
  fs.writeFileSync(
    VAPID_FILE,
    JSON.stringify(
      {
        publicKey: generated.publicKey,
        privateKey: generated.privateKey,
        createdAt: new Date().toISOString(),
      },
      null,
      2
    ),
    { mode: 0o600 }
  );
  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject: envSubject };
}

const vapid = loadOrCreateVapidKeys();
webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

const subscriptionsMap = new Map<string, StoredPushSubscription>();

function loadSubscriptions(): void {
  ensureDataDir();
  if (!fs.existsSync(SUBS_FILE)) return;
  try {
    const arr = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8')) as StoredPushSubscription[];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (item && typeof item.subId === 'string' && typeof item.endpoint === 'string') {
          subscriptionsMap.set(item.subId, item);
        }
      }
    }
  } catch {
    // Ignore read errors
  }
}

function persistSubscriptions(): void {
  ensureDataDir();
  try {
    fs.writeFileSync(
      SUBS_FILE,
      JSON.stringify(Array.from(subscriptionsMap.values()), null, 2),
      { mode: 0o600 }
    );
  } catch {
    // Ignore disk write errors
  }
}

let pushState: PushRuntimeState = {
  lastMonthlyBroadcastDate: '',
  sentEventKeys: [],
};

function loadPushState(): void {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<PushRuntimeState>;
    pushState = {
      lastMonthlyBroadcastDate:
        typeof parsed.lastMonthlyBroadcastDate === 'string' ? parsed.lastMonthlyBroadcastDate : '',
      sentEventKeys: Array.isArray(parsed.sentEventKeys)
        ? parsed.sentEventKeys.filter((k) => typeof k === 'string').slice(-300)
        : [],
    };
  } catch {
    // Ignore read errors
  }
}

function persistPushState(): void {
  ensureDataDir();
  try {
    fs.writeFileSync(
      STATE_FILE,
      JSON.stringify(
        {
          lastMonthlyBroadcastDate: pushState.lastMonthlyBroadcastDate,
          sentEventKeys: pushState.sentEventKeys.slice(-300),
        },
        null,
        2
      ),
      { mode: 0o600 }
    );
  } catch {
    // Ignore disk write errors
  }
}

loadSubscriptions();
loadPushState();

function getDhakaNowParts(): { year: number; month: number; day: number; dateIso: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = fmt.split('-').map(Number);
  return { year: y, month: m, day: d, dateIso: fmt };
}

function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `৳ ${new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe)}`;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const VALID_KEY_RE = /^[A-Za-z0-9_-]{8,256}$/;

function isSafePushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 1000) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return host.includes('.');
  } catch {
    return false;
  }
}

interface FirestoreField {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreDocumentResponse {
  name?: string;
  fields?: Record<string, FirestoreField>;
}

function readFsString(fields: Record<string, FirestoreField> | undefined, key: string): string {
  return fields?.[key]?.stringValue || '';
}

function readFsNumber(fields: Record<string, FirestoreField> | undefined, key: string): number {
  const f = fields?.[key];
  if (!f) return 0;
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.integerValue === 'string') return Number(f.integerValue) || 0;
  return 0;
}

function readFsBool(fields: Record<string, FirestoreField> | undefined, key: string): boolean {
  return Boolean(fields?.[key]?.booleanValue);
}

function readFsTimestampMs(fields: Record<string, FirestoreField> | undefined, key: string): number {
  const iso = fields?.[key]?.timestampValue;
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

async function fetchFirestoreDocument(
  collectionName: string,
  docId: string,
  bearerToken?: string
): Promise<FirestoreDocumentResponse | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  const headers: Record<string, string> = {};
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return (await res.json()) as FirestoreDocumentResponse;
}

async function verifyStaffBearerToken(authHeader: string | undefined): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) return null;

  const lookupJson = (await lookupRes.json()) as {
    users?: { localId?: string; email?: string; emailVerified?: boolean }[];
  };
  const account = lookupJson.users?.[0];
  if (!account?.localId || !account?.email || !account.emailVerified) return null;

  if (account.email.toLowerCase() === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase()) {
    return { uid: account.localId, email: account.email };
  }

  const userDoc = await fetchFirestoreDocument('users', account.localId, idToken);
  const role = readFsString(userDoc?.fields, 'role');
  const status = readFsString(userDoc?.fields, 'status');
  if (status === 'active' && (role === 'super_admin' || role === 'admin' || role === 'moderator')) {
    return { uid: account.localId, email: account.email };
  }
  return null;
}

async function sendWebPushToSubscribers(
  filterFn: (sub: StoredPushSubscription) => boolean,
  payload: { title: string; body: string; tag: string; url: string }
): Promise<{ sent: number; failed: number }> {
  const targets = Array.from(subscriptionsMap.values()).filter(
    (s) => s.prefs.enabled && filterFn(s)
  );
  if (targets.length === 0) return { sent: 0, failed: 0 };

  const bodyJson = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  let removedAny = false;

  await Promise.all(
    targets.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyJson,
          { TTL: 86400 }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          subscriptionsMap.delete(sub.subId);
          removedAny = true;
        }
      }
    })
  );

  if (removedAny) {
    persistSubscriptions();
  }

  return { sent, failed };
}

async function checkAndBroadcastMonthlyReminder(): Promise<void> {
  const { year, month, day, dateIso } = getDhakaNowParts();
  if (day < 1 || day > 10) return;
  if (pushState.lastMonthlyBroadcastDate === dateIso) return;

  const hasRecipients = Array.from(subscriptionsMap.values()).some(
    (s) => s.prefs.enabled && s.prefs.notifyMonthlyReminder
  );
  if (!hasRecipients) return;

  pushState.lastMonthlyBroadcastDate = dateIso;
  persistPushState();

  const monthName = MONTHS_BN[(month || 1) - 1] || '';
  await sendWebPushToSubscribers((s) => s.prefs.notifyMonthlyReminder, {
    title: '📢 মাসিক অনুদান রিমাইন্ডার (১–১০ তারিখ)',
    body: `চলতি ${monthName} ${year}-এর অনুদান জমা দেওয়ার সময় চলছে। সামর্থ্য অনুযায়ী অনুদান দিয়ে মানবতার পাশে দাঁড়ান — FFA-17`,
    tag: `ffa-monthly-${dateIso}`,
    url: '/?page=payment',
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/sw.js', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    next();
  });

  // Public VAPID key for browser push subscription
  app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
    res.json({ publicKey: vapid.publicKey });
  });

  // Register or update device push subscription
  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    const body = req.body as {
      subId?: string;
      deviceSecret?: string;
      subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      prefs?: Partial<PushPrefs>;
    };

    const subId = typeof body?.subId === 'string' ? body.subId.trim() : '';
    const deviceSecret = typeof body?.deviceSecret === 'string' ? body.deviceSecret.trim() : '';
    const endpoint = typeof body?.subscription?.endpoint === 'string' ? body.subscription.endpoint.trim() : '';
    const p256dh = typeof body?.subscription?.keys?.p256dh === 'string' ? body.subscription.keys.p256dh.trim() : '';
    const authKey = typeof body?.subscription?.keys?.auth === 'string' ? body.subscription.keys.auth.trim() : '';

    if (
      !VALID_ID_RE.test(subId) ||
      subId.length < 8 ||
      !VALID_ID_RE.test(deviceSecret) ||
      deviceSecret.length < 12 ||
      !isSafePushEndpoint(endpoint) ||
      !VALID_KEY_RE.test(p256dh) ||
      !VALID_KEY_RE.test(authKey)
    ) {
      res.status(400).json({ error: 'Invalid push subscription payload.' });
      return;
    }

    const existing = subscriptionsMap.get(subId);
    if (existing && existing.deviceSecret !== deviceSecret) {
      res.status(403).json({ error: 'Device authorization mismatch.' });
      return;
    }

    const stored: StoredPushSubscription = {
      subId,
      deviceSecret,
      endpoint,
      p256dh,
      auth: authKey,
      prefs: {
        enabled: body?.prefs?.enabled !== false,
        notifyNewPayment: body?.prefs?.notifyNewPayment !== false,
        notifyPaymentApproved: body?.prefs?.notifyPaymentApproved !== false,
        notifyMonthlyReminder: body?.prefs?.notifyMonthlyReminder !== false,
      },
      updatedAtMs: Date.now(),
    };

    subscriptionsMap.set(subId, stored);
    persistSubscriptions();

    // Check immediately if today is 1st-10th so newly subscribed users don't miss today's reminder
    void checkAndBroadcastMonthlyReminder();

    res.json({ ok: true });
  });

  // Disable / remove a device push subscription
  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const body = req.body as { subId?: string; deviceSecret?: string };
    const subId = typeof body?.subId === 'string' ? body.subId.trim() : '';
    const deviceSecret = typeof body?.deviceSecret === 'string' ? body.deviceSecret.trim() : '';

    if (!VALID_ID_RE.test(subId) || !VALID_ID_RE.test(deviceSecret)) {
      res.status(400).json({ error: 'Invalid unsubscribe payload.' });
      return;
    }

    const existing = subscriptionsMap.get(subId);
    if (existing && existing.deviceSecret === deviceSecret) {
      subscriptionsMap.delete(subId);
      persistSubscriptions();
    }

    res.json({ ok: true });
  });

  // Send a test push notification ONLY to the caller's own device
  app.post('/api/push/test', async (req: Request, res: Response) => {
    const body = req.body as { subId?: string; deviceSecret?: string };
    const subId = typeof body?.subId === 'string' ? body.subId.trim() : '';
    const deviceSecret = typeof body?.deviceSecret === 'string' ? body.deviceSecret.trim() : '';

    const sub = subscriptionsMap.get(subId);
    if (!sub || sub.deviceSecret !== deviceSecret) {
      res.status(404).json({ error: 'Active push subscription not found for this device.' });
      return;
    }

    const { month, year } = getDhakaNowParts();
    const monthName = MONTHS_BN[(month || 1) - 1] || '';
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify({
          title: '🔔 টেস্ট পুশ অ্যালার্ট · FFA-17',
          body: `ব্যাকগ্রাউন্ড ও অফলাইন পুশ নোটিফিকেশন সঠিকভাবে কাজ করছে (${monthName} ${year})।`,
          tag: `ffa-test-${Date.now()}`,
          url: '/?page=payment',
        }),
        { TTL: 3600 }
      );
      res.json({ ok: true });
    } catch {
      res.status(502).json({ error: 'Push service delivery failed.' });
    }
  });

  // Authenticated Staff sync: restores subscriptions persisted in Firestore on cold start
  app.post('/api/push/sync-subscriptions', async (req: Request, res: Response) => {
    const staff = await verifyStaffBearerToken(req.headers.authorization);
    if (!staff) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }

    const body = req.body as {
      subscriptions?: {
        subId?: string;
        deviceSecret?: string;
        endpoint?: string;
        p256dh?: string;
        auth?: string;
        enabled?: boolean;
        notifyNewPayment?: boolean;
        notifyPaymentApproved?: boolean;
        notifyMonthlyReminder?: boolean;
      }[];
    };

    const list = Array.isArray(body?.subscriptions) ? body.subscriptions.slice(0, 1000) : [];
    let synced = 0;
    for (const item of list) {
      if (
        !item ||
        typeof item.subId !== 'string' ||
        typeof item.deviceSecret !== 'string' ||
        typeof item.endpoint !== 'string' ||
        typeof item.p256dh !== 'string' ||
        typeof item.auth !== 'string'
      ) {
        continue;
      }
      if (
        !VALID_ID_RE.test(item.subId) ||
        !VALID_ID_RE.test(item.deviceSecret) ||
        !isSafePushEndpoint(item.endpoint) ||
        !VALID_KEY_RE.test(item.p256dh) ||
        !VALID_KEY_RE.test(item.auth)
      ) {
        continue;
      }
      if (item.enabled === false) {
        subscriptionsMap.delete(item.subId);
        continue;
      }
      subscriptionsMap.set(item.subId, {
        subId: item.subId,
        deviceSecret: item.deviceSecret,
        endpoint: item.endpoint,
        p256dh: item.p256dh,
        auth: item.auth,
        prefs: {
          enabled: true,
          notifyNewPayment: item.notifyNewPayment !== false,
          notifyPaymentApproved: item.notifyPaymentApproved !== false,
          notifyMonthlyReminder: item.notifyMonthlyReminder !== false,
        },
        updatedAtMs: Date.now(),
      });
      synced += 1;
    }
    persistSubscriptions();
    res.json({ ok: true, synced });
  });

  // Trigger real Web Push notification after verifying authentic Firestore record
  app.post('/api/push/notify', async (req: Request, res: Response) => {
    const body = req.body as {
      kind?: 'payment_submitted' | 'payment_approved';
      alertId?: string;
      depositId?: string;
    };

    if (body?.kind === 'payment_submitted') {
      const alertId = typeof body.alertId === 'string' ? body.alertId.trim() : '';
      if (!VALID_ID_RE.test(alertId)) {
        res.status(400).json({ error: 'Invalid alertId.' });
        return;
      }

      const eventKey = `sub_${alertId}`;
      if (pushState.sentEventKeys.includes(eventKey)) {
        res.json({ ok: true, deduplicated: true });
        return;
      }

      const docSnap = await fetchFirestoreDocument('publicAlerts', alertId);
      if (!docSnap?.fields || readFsString(docSnap.fields, 'type') !== 'payment_submitted') {
        res.status(404).json({ error: 'Verified payment alert not found.' });
        return;
      }

      const createdAtMs = readFsTimestampMs(docSnap.fields, 'createdAt');
      if (createdAtMs && Date.now() - createdAtMs > 30 * 60 * 1000) {
        res.status(400).json({ error: 'Alert expired.' });
        return;
      }

      const memberName = readFsString(docSnap.fields, 'memberName') || 'সদস্য';
      const amount = readFsNumber(docSnap.fields, 'amount');
      const month = readFsNumber(docSnap.fields, 'month');
      const year = readFsNumber(docSnap.fields, 'year');
      const paymentMethod = readFsString(docSnap.fields, 'paymentMethod');
      const monthName = MONTHS_BN[(month || 1) - 1] || '';

      pushState.sentEventKeys.push(eventKey);
      persistPushState();

      const result = await sendWebPushToSubscribers((s) => s.prefs.notifyNewPayment, {
        title: '💳 নতুন অনুদান জমা পড়েছে · FFA-17',
        body: `${memberName} (${paymentMethod}) ${formatBDT(amount)} (${monthName} ${year}) যাচাইয়ের জন্য পাঠিয়েছেন।`,
        tag: `ffa-submitted-${alertId}`,
        url: '/',
      });

      res.json({ ok: true, ...result });
      return;
    }

    if (body?.kind === 'payment_approved') {
      const depositId = typeof body.depositId === 'string' ? body.depositId.trim() : '';
      if (!VALID_ID_RE.test(depositId)) {
        res.status(400).json({ error: 'Invalid depositId.' });
        return;
      }

      const eventKey = `dep_${depositId}`;
      if (pushState.sentEventKeys.includes(eventKey)) {
        res.json({ ok: true, deduplicated: true });
        return;
      }

      const docSnap = await fetchFirestoreDocument('deposits', depositId);
      if (
        !docSnap?.fields ||
        readFsString(docSnap.fields, 'status') !== 'approved' ||
        readFsBool(docSnap.fields, 'isReversal')
      ) {
        res.status(404).json({ error: 'Approved deposit not found.' });
        return;
      }

      const approvedAtMs =
        readFsTimestampMs(docSnap.fields, 'approvedAt') ||
        readFsTimestampMs(docSnap.fields, 'createdAt');
      if (approvedAtMs && Date.now() - approvedAtMs > 30 * 60 * 1000) {
        res.status(400).json({ error: 'Deposit notification window expired.' });
        return;
      }

      const memberName = readFsString(docSnap.fields, 'memberName') || 'সদস্য';
      const amount = readFsNumber(docSnap.fields, 'amount');
      const month = readFsNumber(docSnap.fields, 'month');
      const year = readFsNumber(docSnap.fields, 'year');
      const monthName = MONTHS_BN[(month || 1) - 1] || '';

      pushState.sentEventKeys.push(eventKey);
      persistPushState();

      const result = await sendWebPushToSubscribers((s) => s.prefs.notifyPaymentApproved, {
        title: '✅ পেমেন্ট অনুমোদিত · FFA-17',
        body: `${memberName}-এর ${formatBDT(amount)} (${monthName} ${year}) অনুদান অনুমোদিত হয়ে তহবিলে যুক্ত হয়েছে।`,
        tag: `ffa-approved-${depositId}`,
        url: '/',
      });

      res.json({ ok: true, ...result });
      return;
    }

    res.status(400).json({ error: 'Unsupported notification kind.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FFA-17 server listening on port ${PORT}`);
    setTimeout(() => {
      void checkAndBroadcastMonthlyReminder();
    }, 8000);
    setInterval(() => {
      void checkAndBroadcastMonthlyReminder();
    }, 15 * 60 * 1000);
  });
}

void startServer();
