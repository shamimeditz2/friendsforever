import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  DatabaseBackup,
  Download,
  Eye,
  FolderCheck,
  HardDrive,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  DRIVE_CATEGORY_SPECS,
  DRIVE_MAIN_FOLDER_NAME,
  DRIVE_SUBFOLDER_NAMES,
  DriveFileCategory,
  formatBytesReadable,
} from '../../lib/driveConstants';
import {
  deleteDriveFileApi,
  ensureDriveFoldersApi,
  fetchAuthorizedDriveBlob,
  fetchDriveQuotaApi,
  uploadFileToDriveApi,
} from '../../lib/driveClient';
import {
  markDriveFileDeletedInFirestore,
  migratePaymentRequestScreenshotToDrive,
  recordDriveFileAuditAction,
  recordDriveFileMetadata,
  saveDriveOrganizationConfig,
} from '../../lib/dbService';
import { DriveFileRecord } from '../../types/ffa';
import { computeSha256Hex, formatReadableError } from '../../lib/uploadService';
import { formatDhakaDateTime } from '../../lib/formatters';
import { DriveMediaUploader } from '../../components/DriveMediaUploader';
import { SecureDrivePreviewModal, SecurePreviewTarget } from '../../components/SecureDrivePreviewModal';

const DIRECT_ADMIN_CATEGORIES: DriveFileCategory[] = [
  'association_document',
  'financial_report',
  'expense_receipt',
  'other_image',
  'backup',
];

export const DriveStorageManager: React.FC = () => {
  const {
    user,
    userProfile,
    role,
    isAdmin,
    connectGoogleDrive,
    getDriveAccessToken,
    clearDriveAccessToken,
    driveTokenReady,
    driveAccountEmail,
  } = useAuth();
  const {
    driveFiles,
    driveConfig,
    paymentRequests,
    members,
    deposits,
    expenses,
    activities,
    gallery,
    events,
    notices,
  } = useData();

  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [directCategory, setDirectCategory] = useState<DriveFileCategory>('association_document');
  const [directEntityId, setDirectEntityId] = useState('');
  const [directUrl, setDirectUrl] = useState('');

  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);

  const [previewTarget, setPreviewTarget] = useState<SecurePreviewTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DriveFileRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncingPending, setSyncingPending] = useState(false);

  const actor = useMemo(
    () => ({
      uid: user?.uid || 'system',
      name: userProfile?.name || user?.displayName || 'Staff',
      email: user?.email || '',
      role: (role === 'super_admin' || role === 'admin' ? role : 'moderator') as
        | 'super_admin'
        | 'admin'
        | 'moderator',
    }),
    [user, userProfile, role]
  );

  const activeFiles = useMemo(() => driveFiles.filter((f) => f.status !== 'deleted'), [driveFiles]);

  const stats = useMemo(() => {
    let totalBytes = 0;
    let memberPhotosCount = 0;
    let paymentScreenshotsCount = 0;
    let eventPhotosCount = 0;
    const byFolder: Record<string, { count: number; bytes: number }> = {};

    DRIVE_SUBFOLDER_NAMES.forEach((name) => {
      byFolder[name] = { count: 0, bytes: 0 };
    });

    activeFiles.forEach((f) => {
      const sz = Number(f.fileSize) || 0;
      totalBytes += sz;
      if (f.category === 'member_photo') memberPhotosCount++;
      if (f.category === 'payment_screenshot') paymentScreenshotsCount++;
      if (f.category === 'event_photo') eventPhotosCount++;

      if (!byFolder[f.folderName]) {
        byFolder[f.folderName] = { count: 0, bytes: 0 };
      }
      byFolder[f.folderName].count += 1;
      byFolder[f.folderName].bytes += sz;
    });

    return {
      totalFiles: activeFiles.length,
      totalBytes,
      memberPhotosCount,
      paymentScreenshotsCount,
      eventPhotosCount,
      byFolder,
    };
  }, [activeFiles]);

  const remainingStorageLabel = useMemo(() => {
    const limit = driveConfig?.quotaLimitBytes;
    const usage = driveConfig?.quotaUsageBytes;
    if (typeof limit === 'number' && limit > 0 && typeof usage === 'number') {
      const remaining = Math.max(0, limit - usage);
      return `${formatBytesReadable(remaining)} free of ${formatBytesReadable(limit)}`;
    }
    return 'Connect & sync quota to inspect';
  }, [driveConfig]);

  const pendingInlinePayments = useMemo(
    () =>
      paymentRequests.filter(
        (r) => r.screenshotURL && r.screenshotURL.startsWith('data:image/')
      ),
    [paymentRequests]
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return driveFiles.filter((f) => {
      if (!showDeleted && f.status === 'deleted') return false;
      if (folderFilter !== 'all' && f.folderName !== folderFilter && f.category !== folderFilter) {
        return false;
      }
      if (!q) return true;
      return (
        f.fileName.toLowerCase().includes(q) ||
        f.driveFileId.toLowerCase().includes(q) ||
        f.uploadedByName.toLowerCase().includes(q) ||
        (f.relatedEntityId || '').toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [driveFiles, showDeleted, folderFilter, searchQuery]);

  const handleConnectAndEnsureFolders = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMsg('Connecting Organizational Google Drive & verifying 8 folders...');
    try {
      const connected = await connectGoogleDrive(driveConfig?.accountEmail || driveAccountEmail || undefined);
      if (!connected?.accessToken) throw new Error('Google Drive permission was not granted.');

      const ensured = await ensureDriveFoldersApi(connected.accessToken);
      const limitBytes = ensured.storageQuota.limit ? Number(ensured.storageQuota.limit) : undefined;
      const usageBytes = ensured.storageQuota.usage ? Number(ensured.storageQuota.usage) : undefined;

      await saveDriveOrganizationConfig(actor, {
        accountEmail: ensured.driveUser.emailAddress || connected.email,
        rootFolderId: ensured.rootFolderId,
        rootFolderName: ensured.rootFolderName,
        subfolders: ensured.subfolders,
        quotaLimitBytes: limitBytes,
        quotaUsageBytes: usageBytes,
      });

      setSuccessMsg(
        `Connected "${ensured.driveUser.emailAddress || connected.email}" and verified "${ensured.rootFolderName}" with all 8 subfolders.`
      );
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Could not initialize Google Drive folders.'));
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRefreshQuotaAndFolders = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMsg('Syncing Drive quota and folder structure...');
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        token = res?.accessToken || null;
      }
      if (!token) throw new Error('Drive authorization required.');

      const ensured = await ensureDriveFoldersApi(token);
      const quotaRes = await fetchDriveQuotaApi(token);
      await saveDriveOrganizationConfig(actor, {
        accountEmail:
          quotaRes.driveUser.emailAddress ||
          ensured.driveUser.emailAddress ||
          driveConfig?.accountEmail ||
          'Connected Drive Account',
        rootFolderId: ensured.rootFolderId,
        rootFolderName: ensured.rootFolderName,
        subfolders: ensured.subfolders,
        quotaLimitBytes: quotaRes.storageQuota.limit ? Number(quotaRes.storageQuota.limit) : undefined,
        quotaUsageBytes: quotaRes.storageQuota.usage ? Number(quotaRes.storageQuota.usage) : undefined,
      });
      setSuccessMsg('Drive folders and remaining storage quota updated.');
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Failed to sync Drive quota.'));
    } finally {
      setBusyMsg(null);
    }
  };

  const handleUploadJsonBackup = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMsg('Creating JSON backup snapshot and uploading to 08_Backups...');
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        token = res?.accessToken || null;
      }
      if (!token) throw new Error('Organizational Google Drive authorization required.');

      const snapshotData = {
        exportedAtIso: new Date().toISOString(),
        exportedBy: actor.name,
        counts: {
          members: members.length,
          deposits: deposits.length,
          expenses: expenses.length,
          paymentRequests: paymentRequests.length,
          activities: activities.length,
          gallery: gallery.length,
          events: events.length,
          notices: notices.length,
        },
        members,
        deposits,
        expenses,
        activities,
        gallery,
        events,
        notices,
      };

      const jsonText = JSON.stringify(snapshotData, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const spec = DRIVE_CATEGORY_SPECS.backup;
      if (blob.size > spec.maxBytes) {
        throw new Error(
          `JSON backup (${formatBytesReadable(blob.size)}) exceeds the strict 2 MB limit for ${spec.folderName}.`
        );
      }

      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const fileName = `FFA17_Backup_${stamp}.json`;

      const folderId = driveConfig?.subfolders?.['08_Backups'];
      const uploaded = await uploadFileToDriveApi({
        blob,
        fileName,
        mimeType: 'application/json',
        category: 'backup',
        driveAccessToken: token,
        folderId,
        relatedEntityType: 'system_backup',
        relatedEntityId: stamp,
      });

      await recordDriveFileMetadata(actor, {
        driveFileId: uploaded.driveFileId,
        folderId: uploaded.folderId,
        folderName: uploaded.folderName,
        category: uploaded.category,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
        sha256: uploaded.sha256 || (await computeSha256Hex(blob)),
        isPrivate: uploaded.isPrivate,
        previewUrl: uploaded.previewUrl,
        uploadDate: uploaded.uploadDateIso,
        relatedEntityType: 'system_backup',
        relatedEntityId: stamp,
      });

      setSuccessMsg(`Full JSON backup saved to 08_Backups (${formatBytesReadable(uploaded.fileSize)}).`);
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Failed to upload backup snapshot to Google Drive.'));
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSyncPendingScreenshots = async () => {
    if (pendingInlinePayments.length === 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSyncingPending(true);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        token = res?.accessToken || null;
      }
      if (!token) throw new Error('Organizational Google Drive connection is required.');

      let folderId = driveConfig?.subfolders?.['02_Payment_Screenshots'];
      if (!folderId) {
        const ensured = await ensureDriveFoldersApi(token);
        folderId = ensured.subfolders['02_Payment_Screenshots'];
      }

      let synced = 0;
      for (const req of pendingInlinePayments) {
        if (!req.screenshotURL) continue;
        setBusyMsg(`Syncing payment screenshot ${synced + 1}/${pendingInlinePayments.length}...`);
        const res = await fetch(req.screenshotURL);
        const blob = await res.blob();
        if (blob.size > DRIVE_CATEGORY_SPECS.payment_screenshot.maxBytes) {
          continue;
        }
        const mimeType = blob.type || 'image/jpeg';
        const ext = mimeType.includes('webp') ? 'webp' : mimeType.includes('png') ? 'png' : 'jpg';
        const fileName = `Payment_${req.referenceCode}_${req.memberId}.${ext}`;

        const uploaded = await uploadFileToDriveApi({
          blob,
          fileName,
          mimeType,
          category: 'payment_screenshot',
          driveAccessToken: token,
          folderId,
          relatedEntityType: 'paymentRequest',
          relatedEntityId: req.requestId,
          allowDuplicate: true,
        });

        await recordDriveFileMetadata(actor, {
          driveFileId: uploaded.driveFileId,
          folderId: uploaded.folderId,
          folderName: uploaded.folderName,
          category: uploaded.category,
          fileName: uploaded.fileName,
          mimeType: uploaded.mimeType,
          fileSize: uploaded.fileSize,
          sha256: uploaded.sha256,
          isPrivate: true,
          previewUrl: uploaded.previewUrl,
          uploadDate: uploaded.uploadDateIso,
          relatedEntityType: 'paymentRequest',
          relatedEntityId: req.requestId,
        });

        await migratePaymentRequestScreenshotToDrive(actor, req, uploaded.previewUrl);
        synced++;
      }

      setSuccessMsg(`Transferred ${synced} payment screenshot(s) securely to 02_Payment_Screenshots.`);
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Could not sync pending screenshots to Drive.'));
    } finally {
      setSyncingPending(false);
      setBusyMsg(null);
    }
  };

  const handleDownloadFile = async (record: DriveFileRecord) => {
    setErrorMsg(null);
    try {
      if (record.isPrivate || record.previewUrl.startsWith('/api/drive/files/')) {
        let token = getDriveAccessToken();
        if (!token) {
          const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
          token = res?.accessToken || null;
        }
        if (!token) throw new Error('Organizational Google Drive authorization needed.');
        const { blob } = await fetchAuthorizedDriveBlob(record.driveFileId, token, true);
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = record.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      } else {
        const res = await fetch(record.previewUrl);
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = record.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      }
      await recordDriveFileAuditAction(actor, 'DOWNLOAD_DRIVE_FILE', {
        recordId: record.recordId,
        driveFileId: record.driveFileId,
        fileName: record.fileName,
        category: record.category,
      });
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Download failed.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleting(true);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        token = res?.accessToken || null;
      }
      if (!token) throw new Error('Organizational Google Drive authorization needed.');

      await deleteDriveFileApi(deleteTarget.driveFileId, token);
      await markDriveFileDeletedInFirestore(
        actor,
        deleteTarget,
        'Removed from Google Drive Storage Management; financial & approval audit history preserved.'
      );
      setSuccessMsg(
        `Deleted "${deleteTarget.fileName}" from Google Drive and updated Firestore metadata (financial audit logs preserved).`
      );
      setDeleteTarget(null);
    } catch (err) {
      setErrorMsg(formatReadableError(err, 'Failed to delete file.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Google Drive Storage Management
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Secure Drive API v3 storage under "{DRIVE_MAIN_FOLDER_NAME}" · Zero public link exposure · Strict server-side RBAC
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleConnectAndEnsureFolders}
            disabled={Boolean(busyMsg)}
            className="px-4 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#054533] disabled:opacity-50"
          >
            <HardDrive className="w-4 h-4" />
            {driveTokenReady ? 'Switch / Reconnect Drive' : 'Connect Organizational Google Drive'}
          </button>
          <button
            type="button"
            onClick={handleRefreshQuotaAndFolders}
            disabled={Boolean(busyMsg)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#075B43]/20 text-[#075B43] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#F3F7F4] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyMsg ? 'animate-spin' : ''}`} />
            Sync Folders & Quota
          </button>
          {driveTokenReady && (
            <button
              type="button"
              onClick={clearDriveAccessToken}
              className="px-3 py-2 rounded-xl bg-white border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Lock Session
            </button>
          )}
        </div>
      </div>

      {/* Status Banners */}
      {busyMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-[#075B43]/10 border border-[#075B43]/20 px-4 py-3 text-xs font-semibold text-[#075B43]">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>{busyMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Connection & Folder Checklist */}
      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#172D25]/60">Organizational Drive Account</p>
            <p className="text-sm font-bold text-[#172D25]">
              {driveAccountEmail || driveConfig?.accountEmail || 'Not connected yet'}
            </p>
            <p className="text-[11px] text-[#172D25]/60 mt-0.5">
              Root Folder: <strong>{driveConfig?.rootFolderName || DRIVE_MAIN_FOLDER_NAME}</strong>
              {driveConfig?.rootFolderId ? ` (ID: ${driveConfig.rootFolderId})` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                driveTokenReady
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {driveTokenReady ? 'Active Drive Session' : 'Session Locked (Re-auth on action)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {DRIVE_SUBFOLDER_NAMES.map((folderName) => {
            const folderId = driveConfig?.subfolders?.[folderName];
            const folderUsage = stats.byFolder[folderName] || { count: 0, bytes: 0 };
            const isPrivateFolder = [
              '02_Payment_Screenshots',
              '06_Financial_Reports',
              '07_Association_Documents',
              '08_Backups',
            ].includes(folderName);
            return (
              <button
                type="button"
                key={folderName}
                onClick={() => setFolderFilter(folderFilter === folderName ? 'all' : folderName)}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  folderFilter === folderName
                    ? 'bg-[#075B43] text-white border-[#075B43]'
                    : 'bg-[#F3F7F4] text-[#172D25] border-[#075B43]/12 hover:border-[#075B43]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <FolderCheck
                    className={`w-4 h-4 shrink-0 ${
                      folderFilter === folderName
                        ? 'text-[#D9B65B]'
                        : folderId
                          ? 'text-[#075B43]'
                          : 'text-[#172D25]/40'
                    }`}
                  />
                  {isPrivateFolder && <Lock className="w-3 h-3 opacity-70" />}
                </div>
                <p className="text-[11px] font-bold mt-1.5 truncate">{folderName}</p>
                <p className="text-[10px] opacity-75 mt-0.5 font-mono-num">
                  {folderUsage.count} files · {formatBytesReadable(folderUsage.bytes)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-[#075B43] text-white rounded-2xl p-4">
          <p className="text-[11px] text-white/75">Total Files</p>
          <p className="font-mono-num text-2xl font-bold text-[#D9B65B] mt-1">{stats.totalFiles}</p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
          <p className="text-[11px] text-[#172D25]/60">Total Storage Used</p>
          <p className="font-mono-num text-lg font-bold text-[#075B43] mt-1">
            {formatBytesReadable(stats.totalBytes)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
          <p className="text-[11px] text-[#172D25]/60">Member Photos</p>
          <p className="font-mono-num text-2xl font-bold text-[#172D25] mt-1">
            {stats.memberPhotosCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
          <p className="text-[11px] text-[#172D25]/60">Payment Screenshots</p>
          <p className="font-mono-num text-2xl font-bold text-[#172D25] mt-1">
            {stats.paymentScreenshotsCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
          <p className="text-[11px] text-[#172D25]/60">Event Photos</p>
          <p className="font-mono-num text-2xl font-bold text-[#172D25] mt-1">
            {stats.eventPhotosCount}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
          <p className="text-[11px] text-[#172D25]/60">Remaining Drive Space</p>
          <p className="text-xs font-bold text-[#075B43] mt-1.5 leading-snug">
            {remainingStorageLabel}
          </p>
        </div>
      </div>

      {/* Category-Wise Storage Breakdown */}
      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-[#172D25]">
          Category-wise Storage Usage
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {DRIVE_SUBFOLDER_NAMES.map((folderName) => {
            const bucket = stats.byFolder[folderName] || { count: 0, bytes: 0 };
            const pct = stats.totalBytes > 0 ? Math.round((bucket.bytes / stats.totalBytes) * 100) : 0;
            return (
              <div key={folderName} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#172D25]">{folderName}</span>
                  <span className="font-mono-num text-[#172D25]/70">
                    {bucket.count} files · {formatBytesReadable(bucket.bytes)} ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F3F7F4] overflow-hidden">
                  <div
                    className="h-full bg-[#15966B] transition-all"
                    style={{ width: `${Math.max(bucket.bytes > 0 ? 4 : 0, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pending Inline Payment Screenshots Migration Banner */}
      {pendingInlinePayments.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-bold text-amber-900">
              {pendingInlinePayments.length} Payment Screenshot(s) Ready to Archive to Google Drive
            </h3>
            <p className="text-xs text-amber-800 mt-0.5">
              Public payment submissions without an active Drive session are stored temporarily as compressed legible previews. Move them securely into 02_Payment_Screenshots with 1 click.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSyncPendingScreenshots}
            disabled={syncingPending}
            className="px-4 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <CloudUpload className="w-4 h-4" />
            {syncingPending ? 'Syncing to Drive...' : 'Sync Pending Screenshots to Drive'}
          </button>
        </div>
      )}

      {/* Direct Document Upload & System JSON Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#075B43]/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#172D25]">
              Upload Official Documents, Financial Reports & Media
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={directCategory}
                onChange={(e) => setDirectCategory(e.target.value as DriveFileCategory)}
                className="px-3 py-1.5 rounded-xl border border-[#075B43]/20 text-xs font-semibold bg-[#F3F7F4]"
              >
                {DIRECT_ADMIN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {DRIVE_CATEGORY_SPECS[cat].label} ({DRIVE_CATEGORY_SPECS[cat].folderName})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={directEntityId}
                onChange={(e) => setDirectEntityId(e.target.value)}
                placeholder="Optional Reference ID (e.g., FFA-001)"
                className="px-3 py-1.5 rounded-xl border border-[#075B43]/20 text-xs bg-[#F3F7F4]"
              />
            </div>
          </div>

          <DriveMediaUploader
            category={directCategory}
            value={directUrl}
            onChange={(url) => setDirectUrl(url)}
            relatedEntityType="admin_direct"
            relatedEntityId={directEntityId || undefined}
            allowLocalFallback={false}
          />
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#075B43]/12 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#075B43]/10 text-[#075B43] flex items-center justify-center">
              <DatabaseBackup className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-[#172D25]">
              Association JSON Backup (`08_Backups`)
            </h3>
            <p className="text-xs text-[#172D25]/65 leading-relaxed">
              Generate an encrypted JSON snapshot of members, approved deposits, expenses, activities, gallery albums, events, and notices (enforcing strict 2 MB limit) and store privately in Google Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUploadJsonBackup}
            disabled={Boolean(busyMsg)}
            className="w-full py-2.5 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#054533] disabled:opacity-50"
          >
            Create & Upload JSON Backup
          </button>
        </div>
      </div>

      {/* Recent Uploads & File Explorer */}
      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-[#172D25]">
            Recent Uploads & Drive Files ({filteredFiles.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#172D25]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, Drive ID, uploader..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-[#075B43]/20 text-xs bg-[#F3F7F4]"
              />
            </div>

            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-[#075B43]/20 text-xs bg-[#F3F7F4]"
            >
              <option value="all">All Folders</option>
              {DRIVE_SUBFOLDER_NAMES.map((fn) => (
                <option key={fn} value={fn}>
                  {fn}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-xs text-[#172D25]/75 cursor-pointer px-2">
              <input
                type="checkbox"
                checked={showDeleted}
                onChange={(e) => setShowDeleted(e.target.checked)}
                className="accent-[#075B43]"
              />
              Show Deleted
            </label>
          </div>
        </div>

        {filteredFiles.length === 0 ? (
          <p className="text-sm text-[#172D25]/60 py-8 text-center">
            No Drive files matched your current filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#075B43]/12 text-[#172D25]/60 uppercase text-[11px]">
                  <th className="py-2.5 pr-3">File Name & Drive ID</th>
                  <th className="py-2.5 pr-3">Folder & Category</th>
                  <th className="py-2.5 pr-3">Size</th>
                  <th className="py-2.5 pr-3">Uploaded By</th>
                  <th className="py-2.5 pr-3">Related</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B43]/10">
                {filteredFiles.slice(0, 60).map((f) => {
                  const isSensitiveFinancial = [
                    'payment_screenshot',
                    'financial_report',
                    'expense_receipt',
                    'backup',
                  ].includes(f.category);
                  const canDeleteFile = f.status !== 'deleted' && (isAdmin || !isSensitiveFinancial);
                  return (
                    <tr key={f.recordId} className={f.status === 'deleted' ? 'opacity-55' : ''}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5 font-semibold text-[#172D25]">
                          {f.isPrivate && <Lock className="w-3 h-3 text-amber-700 shrink-0" />}
                          <span className="truncate max-w-[220px]">{f.fileName}</span>
                          {f.status === 'deleted' && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px]">
                              DELETED
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#172D25]/55 font-mono-num mt-0.5">
                          {f.driveFileId}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#075B43]">{f.folderName}</p>
                        <p className="text-[10px] text-[#172D25]/60">{f.category}</p>
                      </td>
                      <td className="py-3 pr-3 font-mono-num">{formatBytesReadable(f.fileSize)}</td>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-[#172D25]">{f.uploadedByName}</p>
                        <p className="text-[10px] text-[#172D25]/55">
                          {formatDhakaDateTime(f.uploadDate)}
                        </p>
                      </td>
                      <td className="py-3 pr-3 text-[11px] text-[#172D25]/70">
                        {f.relatedEntityId ? `${f.relatedEntityType || 'ref'}: ${f.relatedEntityId}` : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {f.status !== 'deleted' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget({
                                    recordId: f.recordId,
                                    driveFileId: f.driveFileId,
                                    fileName: f.fileName,
                                    mimeType: f.mimeType,
                                    category: f.category,
                                    fileSize: f.fileSize,
                                    isPrivate: f.isPrivate,
                                    previewUrl: f.previewUrl,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#F3F7F4] text-[#075B43] font-semibold hover:bg-[#e5efe9] inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" /> Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(f)}
                                className="px-2.5 py-1 rounded-lg bg-[#F3F7F4] text-[#172D25] font-semibold hover:bg-[#e5efe9] inline-flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" /> Download
                              </button>
                            </>
                          )}
                          {canDeleteFile && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(f)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 font-semibold hover:bg-red-50 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold text-[#172D25]">
              Delete File from Google Drive?
            </h3>
            <p className="text-xs text-[#172D25]/75 leading-relaxed">
              This will permanently remove <strong>{deleteTarget.fileName}</strong> from Google Drive ({deleteTarget.folderName}) and mark its metadata record as deleted. All financial ledgers, deposit approvals, expense records, and audit logs will remain strictly preserved.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}

      <SecureDrivePreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
};
