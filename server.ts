import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import * as webpush from 'web-push';
import {
  DRIVE_CATEGORY_SPECS,
  DRIVE_MAIN_FOLDER_NAME,
  DRIVE_SUBFOLDER_NAMES,
  formatBytesReadable,
  isDriveCategory,
  type DriveFileCategory,
  type DriveSubfolderName,
} from './src/lib/driveConstants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(__dirname, '.data');
const PUBLIC_MEDIA_DIR = path.resolve(DATA_DIR, 'public-media-cache');
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');
const STATE_FILE = path.join(DATA_DIR, 'push-state.json');

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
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
const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;
const VALID_KEY_RE = /^[A-Za-z0-9_-]{8,256}$/;

function ensurePublicMediaDir(): void {
  ensureDataDir();
  if (!fs.existsSync(PUBLIC_MEDIA_DIR)) {
    fs.mkdirSync(PUBLIC_MEDIA_DIR, { recursive: true });
  }
}

function resolvePublicMediaPath(fileName: string): string | null {
  ensurePublicMediaDir();
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(PUBLIC_MEDIA_DIR, safeBase);
  const prefix = PUBLIC_MEDIA_DIR.endsWith(path.sep)
    ? PUBLIC_MEDIA_DIR
    : `${PUBLIC_MEDIA_DIR}${path.sep}`;
  if (!resolved.startsWith(prefix)) return null;
  return resolved;
}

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
  arrayValue?: { values?: FirestoreField[] };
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
    firebaseConfig.firestoreDatabaseId || 'ai-studio-1fa0e197-d87e-41a7-9f8e-44951f19b02b'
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

interface VerifiedAppUser {
  uid: string;
  email: string;
  role: 'super_admin' | 'admin' | 'moderator' | 'member';
  permissions: string[];
  status: string;
}

function readFsStringArray(fields: Record<string, FirestoreField> | undefined, key: string): string[] {
  const arr = fields?.[key]?.arrayValue?.values;
  if (!Array.isArray(arr)) return [];
  return arr.map((v) => v.stringValue || '').filter(Boolean);
}

async function verifyFirebaseUser(authHeader: string | undefined): Promise<VerifiedAppUser | null> {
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
    return {
      uid: account.localId,
      email: account.email,
      role: 'super_admin',
      permissions: ['*'],
      status: 'active',
    };
  }

  const userDoc = await fetchFirestoreDocument('users', account.localId, idToken);
  if (!userDoc?.fields) {
    return {
      uid: account.localId,
      email: account.email,
      role: 'member',
      permissions: [],
      status: 'active',
    };
  }

  const role = readFsString(userDoc.fields, 'role');
  const status = readFsString(userDoc.fields, 'status');
  const permissions = readFsStringArray(userDoc.fields, 'permissions');
  if (status !== 'active') return null;

  const safeRole =
    role === 'super_admin' || role === 'admin' || role === 'moderator' || role === 'member'
      ? role
      : 'member';

  return {
    uid: account.localId,
    email: account.email,
    role: safeRole,
    permissions,
    status,
  };
}

function isStaffUser(user: VerifiedAppUser | null): user is VerifiedAppUser {
  return Boolean(
    user &&
      user.status === 'active' &&
      (user.role === 'super_admin' || user.role === 'admin' || user.role === 'moderator')
  );
}

function canUploadDriveCategory(user: VerifiedAppUser | null, category: DriveFileCategory): boolean {
  if (!user || user.status !== 'active') return false;
  if (user.role === 'super_admin' || user.role === 'admin') return true;
  if (user.role === 'moderator') {
    const perms = new Set(user.permissions);
    switch (category) {
      case 'member_photo':
        return perms.has('manage_members');
      case 'payment_screenshot':
        return perms.has('approve_payments') || perms.has('manage_finances');
      case 'event_banner':
      case 'event_photo':
        return perms.has('manage_events') || perms.has('manage_gallery');
      case 'social_activity':
      case 'other_image':
        return perms.has('manage_activities') || perms.has('manage_gallery') || perms.has('manage_notices');
      case 'expense_receipt':
        return perms.has('add_expenses') || perms.has('manage_finances');
      case 'financial_report':
      case 'association_document':
      case 'backup':
        return perms.has('manage_reports') || perms.has('manage_settings') || perms.has('manage_finances');
      default:
        return false;
    }
  }
  if (user.role === 'member') {
    return category === 'member_photo' || category === 'payment_screenshot';
  }
  return false;
}

async function verifyStaffBearerToken(authHeader: string | undefined): Promise<{ uid: string; email: string } | null> {
  const verified = await verifyFirebaseUser(authHeader);
  if (!isStaffUser(verified)) return null;
  return { uid: verified.uid, email: verified.email };
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeDownloadFilename(name: string): string {
  const cleaned = name.replace(/[^\w.\-() ]+/g, '_').trim();
  return (cleaned || 'ffa-file').slice(0, 140);
}

function validateMagicBytes(buf: Buffer, claimedMime: string): boolean {
  if (buf.length < 4) return false;
  if (claimedMime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (claimedMime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (claimedMime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (claimedMime === 'application/pdf') {
    return buf.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (claimedMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return buf[0] === 0x50 && buf[1] === 0x4b;
  }
  if (claimedMime === 'application/vnd.ms-excel') {
    return (
      (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) ||
      (buf[0] === 0x50 && buf[1] === 0x4b)
    );
  }
  if (claimedMime === 'application/json') {
    try {
      const text = buf.toString('utf8');
      if (text.includes('\u0000')) return false;
      JSON.parse(text);
      return true;
    } catch {
      return false;
    }
  }
  if (claimedMime === 'text/csv') {
    const sample = buf.subarray(0, Math.min(buf.length, 4096)).toString('utf8');
    return !sample.includes('\u0000');
  }
  return false;
}

class DriveHttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function driveFetchJson<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    const text = await res.text().catch(() => '');
    if (text.includes('insufficient') || text.includes('invalid') || res.status === 401) {
      throw new DriveHttpError(
        401,
        'DRIVE_AUTH_REQUIRED',
        'Google Drive OAuth token expired or missing scope. Please reconnect your organizational Google Drive account.'
      );
    }
    throw new DriveHttpError(403, 'DRIVE_FORBIDDEN', 'Google Drive denied access to this operation.');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = `Google Drive API error (${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed.error?.message) msg = parsed.error.message;
    } catch {
      // keep fallback
    }
    throw new DriveHttpError(res.status >= 400 && res.status < 500 ? res.status : 502, 'DRIVE_API_ERROR', msg);
  }
  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

async function fetchDriveAbout(accessToken: string): Promise<{
  storageQuota: { limit?: string; usage?: string; usageInDrive?: string; usageInDriveTrash?: string };
  user: { emailAddress?: string; displayName?: string };
}> {
  return driveFetchJson(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user',
    accessToken
  );
}

async function findOrCreateDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const qParts = [
    `name = '${escapeDriveQueryValue(name)}'`,
    "mimeType = 'application/vnd.google-apps.folder'",
    'trashed = false',
  ];
  if (parentId) {
    qParts.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  }
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&fields=files(id,name)&pageSize=5&spaces=drive`;

  const found = await driveFetchJson<{ files?: { id: string; name: string }[] }>(searchUrl, accessToken);
  if (found.files && found.files.length > 0 && found.files[0].id) {
    return found.files[0].id;
  }

  const body: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
    appProperties: {
      ffaManaged: 'true',
      ffaFolderName: name,
    },
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const created = await driveFetchJson<{ id: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );
  if (!created.id) {
    throw new DriveHttpError(502, 'DRIVE_FOLDER_CREATE_FAILED', `Failed to create Drive folder "${name}".`);
  }
  return created.id;
}

async function ensureAllDriveFolders(accessToken: string): Promise<{
  rootFolderId: string;
  rootFolderName: string;
  subfolders: Record<DriveSubfolderName, string>;
}> {
  const rootFolderId = await findOrCreateDriveFolder(accessToken, DRIVE_MAIN_FOLDER_NAME);

  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    `'${escapeDriveQueryValue(rootFolderId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  )}&fields=files(id,name)&pageSize=50&spaces=drive`;
  const existing = await driveFetchJson<{ files?: { id: string; name: string }[] }>(listUrl, accessToken);
  const existingByName = new Map<string, string>();
  for (const f of existing.files || []) {
    if (f.name && f.id) existingByName.set(f.name, f.id);
  }

  const subfolders = {} as Record<DriveSubfolderName, string>;
  for (const folderName of DRIVE_SUBFOLDER_NAMES) {
    const existingId = existingByName.get(folderName);
    if (existingId) {
      subfolders[folderName] = existingId;
    } else {
      subfolders[folderName] = await findOrCreateDriveFolder(accessToken, folderName, rootFolderId);
    }
  }

  return {
    rootFolderId,
    rootFolderName: DRIVE_MAIN_FOLDER_NAME,
    subfolders,
  };
}

interface DriveUploadedFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
  createdTime?: string;
  appProperties?: Record<string, string>;
}

async function findDuplicateDriveFileBySha256(
  accessToken: string,
  folderId: string,
  sha256: string
): Promise<DriveUploadedFileMeta | null> {
  const q = `'${escapeDriveQueryValue(folderId)}' in parents and appProperties has { key='ffaSha256' and value='${escapeDriveQueryValue(
    sha256
  )}' } and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,size,parents,createdTime,appProperties)&pageSize=3&spaces=drive`;
  const res = await driveFetchJson<{ files?: DriveUploadedFileMeta[] }>(url, accessToken);
  return res.files?.[0] || null;
}

async function uploadBufferToGoogleDrive(params: {
  accessToken: string;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folderId: string;
  appProperties: Record<string, string>;
}): Promise<DriveUploadedFileMeta> {
  const metadata = {
    name: params.fileName,
    parents: [params.folderId],
    mimeType: params.mimeType,
    appProperties: params.appProperties,
  };

  // Use Drive Resumable upload protocol for files >= 256 KB
  if (params.buffer.length >= 262144) {
    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,parents,createdTime,appProperties',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': params.mimeType,
          'X-Upload-Content-Length': String(params.buffer.length),
        },
        body: JSON.stringify(metadata),
      }
    );

    if (initRes.status === 401 || initRes.status === 403) {
      throw new DriveHttpError(
        401,
        'DRIVE_AUTH_REQUIRED',
        'Google Drive OAuth session expired or lacks permission.'
      );
    }
    const uploadUri = initRes.headers.get('location') || '';
    if (!initRes.ok || !uploadUri) {
      throw new DriveHttpError(502, 'DRIVE_RESUMABLE_INIT_FAILED', 'Failed to start resumable Drive upload.');
    }

    const parsedUploadUri = new URL(uploadUri);
    if (
      parsedUploadUri.protocol !== 'https:' ||
      !parsedUploadUri.hostname.toLowerCase().endsWith('.googleapis.com')
    ) {
      throw new DriveHttpError(502, 'DRIVE_UNTRUSTED_UPLOAD_URI', 'Rejected untrusted Drive upload target.');
    }

    const putRes = await fetch(uploadUri, {
      method: 'PUT',
      headers: {
        'Content-Type': params.mimeType,
        'Content-Length': String(params.buffer.length),
      },
      body: new Uint8Array(params.buffer),
    });

    if (!putRes.ok) {
      const txt = await putRes.text().catch(() => '');
      throw new DriveHttpError(502, 'DRIVE_RESUMABLE_PUT_FAILED', `Drive upload failed (${putRes.status}): ${txt.slice(0, 120)}`);
    }
    return (await putRes.json()) as DriveUploadedFileMeta;
  }

  // Standard multipart upload for files < 256 KB
  const boundary = `ffa17_${crypto.randomBytes(12).toString('hex')}`;
  const partMeta = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
  );
  const partFileHeader = Buffer.from(
    `--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`
  );
  const partEnd = Buffer.from(`\r\n--${boundary}--`);
  const multipartBody = Buffer.concat([partMeta, partFileHeader, params.buffer, partEnd]);

  return driveFetchJson<DriveUploadedFileMeta>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,parents,createdTime,appProperties',
    params.accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(multipartBody.length),
      },
      body: new Uint8Array(multipartBody),
    }
  );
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

  // =========================================================================
  // GOOGLE DRIVE API v3 SECURE BACKEND ENDPOINTS
  // =========================================================================

  // 1. Ensure main folder + 8 subfolders exist in connected Organizational Drive
  app.post('/api/drive/ensure-folders', async (req: Request, res: Response) => {
    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!isStaffUser(user)) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    const driveToken = String(req.headers['x-drive-access-token'] || '').trim();
    if (!driveToken) {
      res.status(401).json({ error: 'Google Drive access token is required.', code: 'DRIVE_AUTH_REQUIRED' });
      return;
    }
    try {
      const [folders, about] = await Promise.all([
        ensureAllDriveFolders(driveToken),
        fetchDriveAbout(driveToken),
      ]);
      res.json({
        ok: true,
        ...folders,
        storageQuota: about.storageQuota || {},
        driveUser: about.user || {},
      });
    } catch (err) {
      if (err instanceof DriveHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(502).json({ error: 'Could not initialize Google Drive folders.' });
    }
  });

  // 2. Fetch live Google Drive quota & account info (Staff only)
  app.get('/api/drive/quota', async (req: Request, res: Response) => {
    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!isStaffUser(user)) {
      res.status(401).json({ error: 'Staff authentication required.' });
      return;
    }
    const driveToken = String(req.headers['x-drive-access-token'] || '').trim();
    if (!driveToken) {
      res.status(401).json({ error: 'Google Drive access token is required.', code: 'DRIVE_AUTH_REQUIRED' });
      return;
    }
    try {
      const about = await fetchDriveAbout(driveToken);
      res.json({
        ok: true,
        storageQuota: about.storageQuota || {},
        driveUser: about.user || {},
      });
    } catch (err) {
      if (err instanceof DriveHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(502).json({ error: 'Could not read Google Drive storage quota.' });
    }
  });

  // 3. Strictly validated Upload endpoint (Multipart < 256 KB, Resumable >= 256 KB)
  app.post(
    '/api/drive/upload',
    express.raw({ limit: '4mb', type: 'application/octet-stream' }),
    async (req: Request, res: Response) => {
      const user = await verifyFirebaseUser(req.headers.authorization);
      if (!user) {
        res.status(401).json({ error: 'Verified Firebase account authentication required.' });
        return;
      }

      const categoryRaw = String(req.headers['x-drive-category'] || '').trim();
      if (!isDriveCategory(categoryRaw)) {
        res.status(400).json({ error: 'Invalid upload file category.' });
        return;
      }
      const spec = DRIVE_CATEGORY_SPECS[categoryRaw];

      if (!canUploadDriveCategory(user, categoryRaw)) {
        res.status(403).json({ error: 'You do not have permission to upload to this file category.' });
        return;
      }

      const driveToken = String(req.headers['x-drive-access-token'] || '').trim();
      if (!driveToken) {
        res.status(401).json({ error: 'Google Drive connection required.', code: 'DRIVE_AUTH_REQUIRED' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Empty or invalid binary upload payload.' });
        return;
      }
      const buffer = req.body;

      // Strict binary byte enforcement on server (1 MB = 1,048,576 B, 1 KB = 1,024 B)
      if (buffer.length > spec.maxBytes) {
        res.status(413).json({
          error: `File size limit exceeded for ${spec.label}: received ${formatBytesReadable(
            buffer.length
          )}, maximum allowed is ${spec.maxLabel} (${spec.maxBytes.toLocaleString()} bytes).`,
          code: 'FILE_TOO_LARGE',
        });
        return;
      }

      const mimeType = String(req.headers['x-drive-mimetype'] || '').trim().toLowerCase();
      if (!spec.allowedMimeTypes.includes(mimeType)) {
        res.status(400).json({
          error: `Unsupported file format "${mimeType}". Allowed formats for ${spec.label}: ${spec.formatsLabel}.`,
        });
        return;
      }

      if (!validateMagicBytes(buffer, mimeType)) {
        res.status(400).json({
          error: `File content verification failed: binary signature does not match ${mimeType}.`,
        });
        return;
      }

      let rawFileName = 'ffa-upload';
      try {
        rawFileName = decodeURIComponent(String(req.headers['x-drive-filename'] || 'ffa-upload'));
      } catch {
        rawFileName = String(req.headers['x-drive-filename'] || 'ffa-upload');
      }
      const fileName = sanitizeDownloadFilename(rawFileName);
      const relatedType = String(req.headers['x-drive-related-type'] || '').replace(/[^\w-]/g, '').slice(0, 40);
      const relatedId = String(req.headers['x-drive-related-id'] || '').replace(/[^\w-]/g, '').slice(0, 128);
      const allowDuplicate = String(req.headers['x-drive-allow-duplicate'] || '').toLowerCase() === 'true';

      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      try {
        let targetFolderId = String(req.headers['x-drive-folder-id'] || '').trim();
        if (!VALID_DRIVE_ID_RE.test(targetFolderId)) {
          const folders = await ensureAllDriveFolders(driveToken);
          targetFolderId = folders.subfolders[spec.folderName];
        }

        // Duplicate prevention check by SHA-256 hash inside the category folder
        if (!allowDuplicate) {
          const duplicate = await findDuplicateDriveFileBySha256(driveToken, targetFolderId, sha256);
          if (duplicate?.id) {
            const dupPreviewUrl = spec.isPrivate
              ? `/api/drive/files/${duplicate.id}`
              : `/api/drive/public/${duplicate.id}`;
            res.status(409).json({
              error: `Duplicate file detected: "${duplicate.name}" is already stored in ${spec.folderName}.`,
              code: 'DUPLICATE_FILE',
              duplicate: {
                driveFileId: duplicate.id,
                fileName: duplicate.name,
                mimeType: duplicate.mimeType,
                fileSize: Number(duplicate.size) || buffer.length,
                folderId: targetFolderId,
                folderName: spec.folderName,
                sha256,
                isPrivate: spec.isPrivate,
                previewUrl: dupPreviewUrl,
              },
            });
            return;
          }
        }

        const uploaded = await uploadBufferToGoogleDrive({
          accessToken: driveToken,
          buffer,
          fileName,
          mimeType,
          folderId: targetFolderId,
          appProperties: {
            ffaManaged: 'true',
            ffaCategory: categoryRaw,
            ffaPrivate: spec.isPrivate ? 'true' : 'false',
            ffaSha256: sha256,
            ffaUploadedBy: user.uid,
            ...(relatedType ? { ffaRelatedType: relatedType } : {}),
            ...(relatedId ? { ffaRelatedId: relatedId } : {}),
          },
        });

        if (!uploaded.id || !VALID_DRIVE_ID_RE.test(uploaded.id)) {
          res.status(502).json({ error: 'Google Drive did not return a valid File ID.' });
          return;
        }

        // Strictly cache ONLY non-private display images locally (never payment screenshots/financial/documents!)
        if (!spec.isPrivate && mimeType.startsWith('image/')) {
          const binPath = resolvePublicMediaPath(`${uploaded.id}.bin`);
          const metaPath = resolvePublicMediaPath(`${uploaded.id}.json`);
          if (binPath && metaPath) {
            fs.writeFileSync(binPath, buffer, { mode: 0o600 });
            fs.writeFileSync(
              metaPath,
              JSON.stringify({
                driveFileId: uploaded.id,
                category: categoryRaw,
                mimeType,
                fileName,
                isPrivate: false,
                createdAt: new Date().toISOString(),
              }),
              { mode: 0o600 }
            );
          }
        }

        const previewUrl = spec.isPrivate
          ? `/api/drive/files/${uploaded.id}`
          : `/api/drive/public/${uploaded.id}`;

        res.json({
          ok: true,
          driveFileId: uploaded.id,
          folderId: targetFolderId,
          folderName: spec.folderName,
          category: categoryRaw,
          fileName: uploaded.name || fileName,
          mimeType: uploaded.mimeType || mimeType,
          fileSize: Number(uploaded.size) || buffer.length,
          sha256,
          isPrivate: spec.isPrivate,
          previewUrl,
          uploadDateIso: uploaded.createdTime || new Date().toISOString(),
        });
      } catch (err) {
        if (err instanceof DriveHttpError) {
          res.status(err.status).json({ error: err.message, code: err.code });
          return;
        }
        res.status(502).json({ error: 'Google Drive upload failed.' });
      }
    }
  );

  // 4. Authenticated Proxy for Private & Staff File Preview / Download
  app.get('/api/drive/files/:fileId', async (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!VALID_DRIVE_ID_RE.test(fileId)) {
      res.status(400).json({ error: 'Invalid Drive file identifier.' });
      return;
    }

    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!isStaffUser(user)) {
      res.status(401).json({ error: 'Authorized staff authentication required to access private Drive files.' });
      return;
    }

    const driveToken = String(req.headers['x-drive-access-token'] || '').trim();
    if (!driveToken) {
      res.status(401).json({ error: 'Google Drive connection required.', code: 'DRIVE_AUTH_REQUIRED' });
      return;
    }

    try {
      const meta = await driveFetchJson<{
        id?: string;
        name?: string;
        mimeType?: string;
        trashed?: boolean;
        appProperties?: Record<string, string>;
      }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          fileId
        )}?fields=id,name,mimeType,trashed,appProperties`,
        driveToken
      );

      if (!meta.id || meta.trashed || meta.appProperties?.ffaManaged !== 'true') {
        res.status(404).json({ error: 'Protected association file not found in Google Drive.' });
        return;
      }

      const mediaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: { Authorization: `Bearer ${driveToken}` },
        }
      );

      if (!mediaRes.ok) {
        res.status(mediaRes.status === 401 ? 401 : 502).json({
          error: 'Failed to retrieve file stream from Google Drive.',
          code: mediaRes.status === 401 ? 'DRIVE_AUTH_REQUIRED' : 'DRIVE_MEDIA_ERROR',
        });
        return;
      }

      const arrBuf = await mediaRes.arrayBuffer();
      const contentType = meta.mimeType || 'application/octet-stream';
      const safeName = sanitizeDownloadFilename(meta.name || `${fileId}`);
      const isDownload = req.query.download === '1';

      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
      );
      res.send(Buffer.from(arrBuf));
    } catch (err) {
      if (err instanceof DriveHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(502).json({ error: 'Failed to fetch Drive file.' });
    }
  });

  // 5. Public Display Proxy ONLY for verified non-private public media (Members, Events, Activities, Gallery)
  app.get('/api/drive/public/:fileId', async (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!VALID_DRIVE_ID_RE.test(fileId)) {
      res.status(400).json({ error: 'Invalid public media ID.' });
      return;
    }

    const metaPath = resolvePublicMediaPath(`${fileId}.json`);
    const binPath = resolvePublicMediaPath(`${fileId}.bin`);
    if (!metaPath || !binPath || !fs.existsSync(metaPath) || !fs.existsSync(binPath)) {
      res.status(404).json({ error: 'Public media asset not found.' });
      return;
    }

    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        mimeType?: string;
        isPrivate?: boolean;
        category?: string;
      };
      if (
        meta.isPrivate !== false ||
        !meta.mimeType?.startsWith('image/') ||
        (meta.category && isDriveCategory(meta.category) && DRIVE_CATEGORY_SPECS[meta.category].isPrivate)
      ) {
        res.status(403).json({ error: 'Private files cannot be accessed publicly.' });
        return;
      }
      res.setHeader('Content-Type', meta.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(binPath);
    } catch {
      res.status(404).json({ error: 'Public media asset unavailable.' });
    }
  });

  // 6. Delete Managed File from Google Drive & purge any public cache (Admin/Moderator only)
  app.delete('/api/drive/files/:fileId', async (req: Request, res: Response) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!VALID_DRIVE_ID_RE.test(fileId)) {
      res.status(400).json({ error: 'Invalid Drive file identifier.' });
      return;
    }

    const user = await verifyFirebaseUser(req.headers.authorization);
    if (!isStaffUser(user)) {
      res.status(401).json({ error: 'Authorized staff authentication required.' });
      return;
    }

    const driveToken = String(req.headers['x-drive-access-token'] || '').trim();
    if (!driveToken) {
      res.status(401).json({ error: 'Google Drive connection required.', code: 'DRIVE_AUTH_REQUIRED' });
      return;
    }

    try {
      const meta = await driveFetchJson<{
        id?: string;
        appProperties?: Record<string, string>;
      }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,appProperties`,
        driveToken
      );

      if (!meta.id || meta.appProperties?.ffaManaged !== 'true') {
        res.status(403).json({ error: 'Only files managed by Friends Forever Association can be deleted here.' });
        return;
      }

      const category = meta.appProperties?.ffaCategory;
      if (
        user.role === 'moderator' &&
        (category === 'financial_report' || category === 'backup' || category === 'payment_screenshot')
      ) {
        res.status(403).json({ error: 'Only Administrators can delete sensitive financial, payment, or backup files.' });
        return;
      }

      await driveFetchJson(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
        driveToken,
        { method: 'DELETE' }
      );

      const metaPath = resolvePublicMediaPath(`${fileId}.json`);
      const binPath = resolvePublicMediaPath(`${fileId}.bin`);
      if (metaPath && fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
      if (binPath && fs.existsSync(binPath)) fs.unlinkSync(binPath);

      res.json({ ok: true, deletedFileId: fileId });
    } catch (err) {
      if (err instanceof DriveHttpError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      res.status(502).json({ error: 'Failed to delete file from Google Drive.' });
    }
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
