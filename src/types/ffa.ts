export type UserRole = 'super_admin' | 'admin' | 'moderator' | 'member';

export type PermissionKey =
  | 'manage_members'
  | 'add_deposits'
  | 'approve_payments'
  | 'add_expenses'
  | 'manage_finances'
  | 'manage_activities'
  | 'manage_gallery'
  | 'manage_events'
  | 'manage_notices'
  | 'manage_reports'
  | 'manage_settings'
  | 'manage_payment_settings'
  | 'view_audit_logs'
  | 'manage_roles';

export const ALL_PERMISSIONS: { key: PermissionKey; label: string; labelBn: string }[] = [
  { key: 'manage_members', label: 'Manage Members', labelBn: 'সদস্য ব্যবস্থাপনা' },
  { key: 'add_deposits', label: 'Record Deposits', labelBn: 'জমা এন্ট্রি' },
  { key: 'approve_payments', label: 'Verify Payment Requests', labelBn: 'পেমেন্ট যাচাই ও অনুমোদন' },
  { key: 'add_expenses', label: 'Submit Expenses', labelBn: 'ব্যয় এন্ট্রি' },
  { key: 'manage_finances', label: 'Approve & Reverse Finances', labelBn: 'আর্থিক অনুমোদন ও রিভার্সাল' },
  { key: 'manage_activities', label: 'Manage Activities', labelBn: 'সামাজিক কার্যক্রম ব্যবস্থাপনা' },
  { key: 'manage_gallery', label: 'Manage Gallery', labelBn: 'ফটো গ্যালারি ব্যবস্থাপনা' },
  { key: 'manage_events', label: 'Manage Events', labelBn: 'ইভেন্ট ব্যবস্থাপনা' },
  { key: 'manage_notices', label: 'Publish Notices', labelBn: 'নোটিশ প্রকাশ' },
  { key: 'manage_reports', label: 'Export Reports', labelBn: 'রিপোর্ট ও এক্সপোর্ট' },
  { key: 'manage_settings', label: 'Website Settings', labelBn: 'ওয়েবসাইট সেটিংস' },
  { key: 'manage_payment_settings', label: 'Payment Account Settings', labelBn: 'পেমেন্ট একাউন্ট সেটিংস' },
  { key: 'view_audit_logs', label: 'View Audit Logs', labelBn: 'অডিট লগ দেখা' },
  { key: 'manage_roles', label: 'Manage Admins & Moderators', labelBn: 'অ্যাডমিন ও মডারেটর নিয়ন্ত্রণ' },
];

export const DEFAULT_MODERATOR_PERMISSIONS: PermissionKey[] = [
  'manage_members',
  'add_deposits',
  'add_expenses',
  'approve_payments',
  'manage_activities',
  'manage_gallery',
  'manage_events',
  'manage_notices',
  'manage_reports',
];

export const DEFAULT_ADMIN_PERMISSIONS: PermissionKey[] = [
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
];

export interface UserAccount {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  permissions: PermissionKey[];
  status: 'active' | 'inactive' | 'suspended';
  createdAt?: unknown;
  createdBy: string;
  updatedAt?: unknown;
}

export interface SystemBootstrap {
  initialized: boolean;
  superAdminUid: string;
  superAdminEmail: string;
  initializedAt?: unknown;
}

export const DEFAULT_PROFESSIONS = [
  'Student',
  'Private Job',
  'Gov Job',
  'Business',
  'Tuitions',
  'Overseas Worker',
  'Defence Job',
  'Others',
  'No Work',
] as const;

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

export interface MemberPublic {
  memberId: string;
  name: string;
  fatherName?: string;
  photoURL?: string;
  batch: number;
  schoolName: string;
  profession: string;
  bloodGroup?: string;
  publicVisibility: boolean;
  contactPublic: boolean;
  publicPhone?: string;
  phoneHint?: string;
  publicEmail?: string;
  status: 'active' | 'inactive';
  joinedAt: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberPrivateContact {
  phone: string;
  email: string;
  address: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export type ContributionType =
  | 'Monthly Contribution'
  | 'Special Donation'
  | 'Emergency Donation'
  | 'Other Contribution';

export type PaymentMethod = 'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer' | 'Cash';

export interface Deposit {
  depositId: string;
  memberId: string;
  memberName: string;
  amount: number;
  amountPoisha: number;
  month: number;
  year: number;
  type: ContributionType;
  paymentMethod: PaymentMethod;
  transactionId: string;
  paymentRequestId?: string;
  idempotencyKey: string;
  status: 'approved' | 'reversed';
  isReversal: boolean;
  reversalOfId?: string;
  remarks?: string;
  createdBy: string;
  createdByName: string;
  approvedBy: string;
  approvedByName: string;
  approvedAt?: unknown;
  createdAt?: unknown;
}

export interface Expense {
  expenseId: string;
  title: string;
  category: string;
  amount: number;
  amountPoisha: number;
  date: string;
  description?: string;
  location?: string;
  beneficiaryDetails?: string;
  receiptURL?: string;
  activityId?: string;
  activityTitle?: string;
  status: 'pending' | 'approved' | 'rejected' | 'reversed';
  isReversal: boolean;
  reversalOfId?: string;
  createdBy: string;
  createdByName: string;
  approvedBy?: string;
  approvedByName?: string;
  updatedBy: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRequest {
  requestId: string;
  referenceCode: string;
  memberId: string;
  memberName: string;
  amount: number;
  amountPoisha: number;
  month: number;
  year: number;
  contributionType: ContributionType;
  paymentMethod: Exclude<PaymentMethod, 'Cash'>;
  transactionId: string;
  paymentDate: string;
  screenshotURL?: string;
  remarks?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt?: unknown;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: unknown;
  rejectionReason?: string;
  depositId?: string;
}

export interface PaymentRequestTracker {
  referenceCode: string;
  status: 'pending' | 'approved' | 'rejected';
  month: number;
  year: number;
  amount: number;
  paymentMethod: string;
  submittedAt?: unknown;
  reviewedAt?: unknown;
  rejectionReason?: string;
}

export interface SocialActivity {
  activityId: string;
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
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GalleryPhotoItem {
  url: string;
  caption: string;
}

export interface GalleryAlbum {
  albumId: string;
  title: string;
  category: string;
  activityId?: string;
  coverImage: string;
  photos: GalleryPhotoItem[];
  archived: boolean;
  uploadDate: string;
  uploadedBy: string;
  uploadedByName: string;
  createdAt?: unknown;
}

export interface AssociationEvent {
  eventId: string;
  title: string;
  eventType: string;
  coverImage?: string;
  date: string;
  time?: string;
  venue: string;
  description: string;
  estimatedBudget: number;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  contactPerson?: string;
  registrationInfo?: string;
  published: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Notice {
  noticeId: string;
  title: string;
  category: string;
  description: string;
  date: string;
  expiryDate?: string;
  priority: 'normal' | 'important' | 'urgent';
  coverImage?: string;
  published: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffNotification {
  notificationId: string;
  title: string;
  message: string;
  type: 'payment_request' | 'expense' | 'system';
  relatedId?: string;
  readBy: string[];
  createdAt?: unknown;
}

export interface PublicAlert {
  alertId: string;
  type: 'payment_submitted';
  memberId: string;
  memberName: string;
  amount: number;
  month: number;
  year: number;
  paymentMethod: Exclude<PaymentMethod, 'Cash'>;
  createdAt?: unknown;
}

export interface PushSubscriptionDoc {
  subId: string;
  deviceSecret: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  enabled: boolean;
  notifyNewPayment: boolean;
  notifyPaymentApproved: boolean;
  notifyMonthlyReminder: boolean;
  updatedAt?: unknown;
}

export interface ExpenseCategory {
  categoryId: string;
  name: string;
  nameBn?: string;
  description?: string;
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface AssociationSettings {
  name: string;
  shortName: string;
  tagline: string;
  batchYear: number;
  logoUrl?: string;
  email?: string;
  phone?: string;
  address?: string;
  facebookUrl?: string;
  whatsappUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
  heroHeading?: string;
  heroSubheading?: string;
  aboutText?: string;
  showMemberDirectoryPublic: boolean;
  showFinancialReportsPublic: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface BackupSettings {
  spreadsheetId: string;
  spreadsheetUrl: string;
  spreadsheetTitle: string;
  autoSyncEnabled: boolean;
  lastSyncedAtIso?: string;
  lastSyncedBy?: string;
  lastSyncCounts?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DriveFileRecord {
  recordId: string;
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
  uploadedBy: string;
  uploadedByName: string;
  uploadDate: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  status: 'active' | 'deleted';
  deletedBy?: string;
  deletedAt?: unknown;
  createdAt?: unknown;
}

export interface DriveOrganizationConfig {
  accountEmail: string;
  rootFolderId: string;
  rootFolderName: string;
  subfolders: Record<string, string>;
  quotaLimitBytes?: number;
  quotaUsageBytes?: number;
  updatedBy: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface PaymentSettings {
  bkashNumber: string;
  bkashType?: string;
  nagadNumber: string;
  nagadType?: string;
  rocketNumber: string;
  rocketType?: string;
  bankName: string;
  bankAccountName?: string;
  bankAccountNumber: string;
  bankBranch?: string;
  instructions?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface AuditLog {
  logId: string;
  userId: string;
  userName: string;
  role: 'super_admin' | 'admin' | 'moderator';
  action: string;
  module: string;
  recordId: string;
  previousData?: string;
  newData?: string;
  reason?: string;
  timestamp?: unknown;
}

export interface FinancialSnapshot {
  totalApprovedDepositsPoisha: number;
  totalApprovedExpensesPoisha: number;
  availableBalancePoisha: number;
  totalApprovedDeposits: number;
  totalApprovedExpenses: number;
  availableBalance: number;
  totalContributionsCount?: number;
  totalExpensesCount?: number;
  updatedAt?: unknown;
  updatedBy: string;
}

export const DEFAULT_EXPENSE_CATEGORIES: { id: string; name: string; nameBn: string }[] = [
  { id: 'winter_clothing', name: 'Winter Clothing Distribution', nameBn: 'শীতবস্ত্র বিতরণ' },
  { id: 'tree_plantation', name: 'Tree Plantation', nameBn: 'বৃক্ষরোপণ কর্মসূচি' },
  { id: 'medical_assistance', name: 'Medical Assistance', nameBn: 'চিকিৎসা সহায়তা' },
  { id: 'poor_student_support', name: 'Poor Student Support', nameBn: 'দরিদ্র শিক্ষার্থী সহায়তা' },
  { id: 'financial_assistance', name: 'Financial Assistance', nameBn: 'আর্থিক অনুদান' },
  { id: 'emergency_relief', name: 'Emergency Relief', nameBn: 'জরুরি ত্রাণ সহায়তা' },
  { id: 'reunion', name: 'Reunion', nameBn: 'পুনর্মিলনী' },
  { id: 'tour', name: 'Tour', nameBn: 'ভ্রমণ ও আনন্দ ভ্রমণ' },
  { id: 'tshirt_purchase', name: 'T-shirt Purchase', nameBn: 'টি-শার্ট ও ভলান্টিয়ার পোশাক' },
  { id: 'food', name: 'Food', nameBn: 'খাদ্য ও ইফতার সামগ্রী' },
  { id: 'transportation', name: 'Transportation', nameBn: 'পরিবহন খরচ' },
  { id: 'meeting', name: 'Meeting', nameBn: 'সভা ও সাংগঠনিক ব্যয়' },
  { id: 'other', name: 'Other', nameBn: 'অন্যান্য' },
];

export const DEFAULT_ASSOCIATION_SETTINGS: AssociationSettings = {
  name: 'Friends Forever Association',
  shortName: 'FFA-17',
  tagline: 'Together in Friendship, United for Humanity',
  batchYear: 2017,
  email: 'contact@ffa17-bd.org',
  phone: '+880 1700-000000',
  address: 'Dhaka, Bangladesh',
  facebookUrl: 'https://facebook.com',
  whatsappUrl: 'https://chat.whatsapp.com',
  youtubeUrl: '',
  instagramUrl: '',
  heroHeading: 'বন্ধুত্ব থেকে মানবতার পথে',
  heroSubheading:
    'এসএসসি ব্যাচ ২০১৭-এর বন্ধুদের সম্মিলিত সামাজিক কল্যাণ ও স্বচ্ছ আর্থিক সহায়তা প্ল্যাটফর্ম। সামর্থ্য অনুযায়ী মাসিক অনুদান দিয়ে মানবতার পাশে দাঁড়ান।',
  aboutText:
    'Friends Forever Association (FFA-17) হলো এসএসসি ব্যাচ ২০১৭-এর সহপাঠীদের নিয়ে গঠিত একটি অরাজনৈতিক ও অলাভজনক সামাজিক কল্যাণ সংগঠন। আমরা কোনো নির্দিষ্ট বাধ্যতামূলক চাঁদা নয়, বরং প্রত্যেক বন্ধুর সামর্থ্য অনুযায়ী স্বেচ্ছায় মাসিক অনুদানের মাধ্যমে শীতবস্ত্র বিতরণ, বৃক্ষরোপণ, দরিদ্র শিক্ষার্থী ও চিকিৎসা সহায়তা এবং জরুরি ত্রাণ কার্যক্রম পরিচালনা করি।',
  showMemberDirectoryPublic: true,
  showFinancialReportsPublic: true,
  updatedBy: 'system',
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bkashNumber: '01700-000000',
  bkashType: 'Personal (Send Money)',
  nagadNumber: '01700-000000',
  nagadType: 'Personal (Send Money)',
  rocketNumber: '01700-000000-0',
  rocketType: 'Personal (Send Money)',
  bankName: 'Dutch-Bangla Bank PLC',
  bankAccountName: 'Friends Forever Association (FFA-17)',
  bankAccountNumber: '101-110-0000000',
  bankBranch: 'Motijheel Branch, Dhaka',
  instructions:
    'প্রদত্ত বিকাশ, নগদ, রকেট বা ব্যাংক একাউন্টে আপনার সামর্থ্য অনুযায়ী অনুদান পাঠিয়ে ট্রানজেকশন আইডি (TrxID) ও স্ক্রিনশটসহ নিচের ফর্মটি পূরণ করুন। অ্যাডমিন যাচাইয়ের পর স্বয়ংক্রিয়ভাবে রসিদ ও ব্যালেন্স আপডেট হবে।',
  updatedBy: 'system',
};

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  spreadsheetId: '',
  spreadsheetUrl: '',
  spreadsheetTitle: '',
  autoSyncEnabled: false,
  lastSyncedAtIso: '',
  lastSyncedBy: '',
  lastSyncCounts: '',
  updatedBy: 'system',
};

export const BOOTSTRAPPED_OWNER_EMAIL = 'shamimhasan809@gmail.com';
