export const MONTHS_BN = [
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

export const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toPoisha(bdtAmount: number): number {
  if (!Number.isFinite(bdtAmount) || bdtAmount <= 0) return 0;
  return Math.round(bdtAmount * 100);
}

export function fromPoisha(poisha: number): number {
  if (!Number.isFinite(poisha)) return 0;
  return Math.round(poisha) / 100;
}

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
  return `৳ ${formatted}`;
}

export function formatBDTPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `BDT ${new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

export function toDateFromFirestore(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000);
  }
  return null;
}

export function formatDhakaDate(val: unknown): string {
  const d = toDateFromFirestore(val);
  if (!d) return typeof val === 'string' ? val : '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDhakaDateTime(val: unknown): string {
  const d = toDateFromFirestore(val);
  if (!d) return typeof val === 'string' ? val : '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function getDhakaNowParts(): { year: number; month: number; day: number; dateIso: string } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = fmt.split('-').map(Number);
  return { year: y, month: m, day: d, dateIso: fmt };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generatePaymentReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  const yr = new Date().getFullYear().toString().slice(-2);
  return `FFA-PAY-${yr}${code}`;
}

export function buildTxKey(paymentMethod: string, transactionId: string): string {
  const cleanMethod = paymentMethod.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanTx = transactionId.trim().toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${cleanMethod}_${cleanTx}`.slice(0, 120);
}

export function sanitizeText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function sanitizeMediaRef(val: string | undefined, maxLen = 220000): string {
  const clean = (val || '').trim();
  if (!clean) return '';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(clean)) {
    return clean.length <= maxLen ? clean : '';
  }
  if (/^https?:\/\//i.test(clean) || clean.startsWith('/')) {
    return clean.slice(0, Math.min(maxLen, 1000));
  }
  return '';
}

export function sanitizeExternalUrl(val: string | undefined, maxLen = 300): string {
  const raw = (val || '').trim();
  if (!raw) return '';
  if (/^(javascript|data|vbscript|file):/i.test(raw)) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname.includes('.')) {
      return '';
    }
    return parsed.toString().slice(0, maxLen);
  } catch {
    return '';
  }
}

export function maskPhoneHint(phone?: string): string {
  const ascii = (phone || '').replace(/[০-৯]/g, (ch) =>
    String(ch.charCodeAt(0) - 0x09e6)
  );
  const raw = ascii.replace(/[^\d+]/g, '');
  if (raw.length < 6) return '';

  let normalized = raw;
  if (raw.startsWith('+8801') && raw.length >= 14) {
    normalized = `0${raw.slice(4)}`;
  } else if (raw.startsWith('8801') && raw.length >= 13) {
    normalized = `0${raw.slice(3)}`;
  }

  if (normalized.startsWith('+') && normalized.length >= 11) {
    return `${normalized.slice(0, 6)}••••${normalized.slice(-4)}`;
  }
  if (normalized.length >= 10) {
    return `${normalized.slice(0, 3)}••••${normalized.slice(-4)}`;
  }
  return `${normalized.slice(0, 2)}••••${normalized.slice(-2)}`;
}


