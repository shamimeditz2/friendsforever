export const DRIVE_MAIN_FOLDER_NAME = 'Friends Forever Association';

export const KB_BYTES = 1024;
export const MB_BYTES = 1048576; // Strict binary MB = 1,048,576 bytes

export type DriveFileCategory =
  | 'member_photo'
  | 'payment_screenshot'
  | 'event_banner'
  | 'event_photo'
  | 'social_activity'
  | 'other_image'
  | 'association_document'
  | 'financial_report'
  | 'expense_receipt'
  | 'backup';

export type DriveSubfolderName =
  | '01_Member_Photos'
  | '02_Payment_Screenshots'
  | '03_Event_Banners'
  | '04_Event_Photos'
  | '05_Social_Activities'
  | '06_Financial_Reports'
  | '07_Association_Documents'
  | '08_Backups';

export const DRIVE_SUBFOLDER_NAMES: readonly DriveSubfolderName[] = [
  '01_Member_Photos',
  '02_Payment_Screenshots',
  '03_Event_Banners',
  '04_Event_Photos',
  '05_Social_Activities',
  '06_Financial_Reports',
  '07_Association_Documents',
  '08_Backups',
] as const;

export interface DriveCategorySpec {
  category: DriveFileCategory;
  label: string;
  labelBn: string;
  folderName: DriveSubfolderName;
  maxBytes: number;
  maxLabel: string;
  allowedMimeTypes: readonly string[];
  formatsLabel: string;
  isPrivate: boolean;
  recommendedDimensions?: string;
}

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const DOC_MIMES = [
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/json',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const DRIVE_CATEGORY_SPECS: Record<DriveFileCategory, DriveCategorySpec> = {
  member_photo: {
    category: 'member_photo',
    label: 'Member Profile Photo',
    labelBn: 'সদস্যের প্রোফাইল ছবি',
    folderName: '01_Member_Photos',
    maxBytes: Math.round(2.5 * MB_BYTES), // 2,621,440 bytes
    maxLabel: '2.5 MB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (Square 600×600 px)',
    isPrivate: false,
    recommendedDimensions: '600 × 600 px (Square)',
  },
  payment_screenshot: {
    category: 'payment_screenshot',
    label: 'Payment Screenshot',
    labelBn: 'পেমেন্ট স্ক্রিনশট',
    folderName: '02_Payment_Screenshots',
    maxBytes: 300 * KB_BYTES, // 307,200 bytes
    maxLabel: '300 KB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (Legible TrxID)',
    isPrivate: true,
    recommendedDimensions: 'Max 1440 px, crisp text',
  },
  event_banner: {
    category: 'event_banner',
    label: 'Event Banner',
    labelBn: 'ইভেন্ট ব্যানার',
    folderName: '03_Event_Banners',
    maxBytes: 2 * MB_BYTES, // 2,097,152 bytes
    maxLabel: '2 MB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (16:9 · 1600×900 px)',
    isPrivate: false,
    recommendedDimensions: '1600 × 900 px (16:9)',
  },
  event_photo: {
    category: 'event_photo',
    label: 'Event Photo',
    labelBn: 'ইভেন্ট ফটো',
    folderName: '04_Event_Photos',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (Max 1600 px)',
    isPrivate: false,
    recommendedDimensions: 'Max 1600 px longest side',
  },
  social_activity: {
    category: 'social_activity',
    label: 'Social Activity Photo',
    labelBn: 'সামাজিক কার্যক্রমের ছবি',
    folderName: '05_Social_Activities',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (Max 1600 px)',
    isPrivate: false,
    recommendedDimensions: 'Max 1600 px longest side',
  },
  other_image: {
    category: 'other_image',
    label: 'Other Image',
    labelBn: 'অন্যান্য ছবি',
    folderName: '05_Social_Activities',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: IMAGE_MIMES,
    formatsLabel: 'JPG, PNG, WebP (Max 1600 px)',
    isPrivate: false,
    recommendedDimensions: 'Max 1600 px longest side',
  },
  financial_report: {
    category: 'financial_report',
    label: 'Financial Report',
    labelBn: 'আর্থিক রিপোর্ট',
    folderName: '06_Financial_Reports',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: DOC_MIMES,
    formatsLabel: 'PDF, XLSX, CSV, JPG, PNG, WebP',
    isPrivate: true,
  },
  expense_receipt: {
    category: 'expense_receipt',
    label: 'Expense Receipt',
    labelBn: 'খরচের রসিদ',
    folderName: '06_Financial_Reports',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: ['application/pdf', ...IMAGE_MIMES],
    formatsLabel: 'JPG, PNG, WebP, PDF',
    isPrivate: true,
  },
  association_document: {
    category: 'association_document',
    label: 'Association Document',
    labelBn: 'সংগঠনের ডকুমেন্ট',
    folderName: '07_Association_Documents',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: DOC_MIMES,
    formatsLabel: 'PDF, XLSX, CSV, JPG, PNG, WebP',
    isPrivate: true,
  },
  backup: {
    category: 'backup',
    label: 'Association Backup',
    labelBn: 'অফিসিয়াল ব্যাকআপ ফাইল',
    folderName: '08_Backups',
    maxBytes: 2 * MB_BYTES,
    maxLabel: '2 MB',
    allowedMimeTypes: ['application/json', 'text/csv', 'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    formatsLabel: 'JSON, CSV, XLSX, PDF',
    isPrivate: true,
  },
};

export function isDriveCategory(value: string): value is DriveFileCategory {
  return Object.prototype.hasOwnProperty.call(DRIVE_CATEGORY_SPECS, value);
}

export function formatBytesReadable(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < KB_BYTES) return `${bytes} B`;
  if (bytes < MB_BYTES) return `${(bytes / KB_BYTES).toFixed(1)} KB`;
  if (bytes < 1024 * MB_BYTES) return `${(bytes / MB_BYTES).toFixed(2)} MB`;
  return `${(bytes / (1024 * MB_BYTES)).toFixed(2)} GB`;
}
