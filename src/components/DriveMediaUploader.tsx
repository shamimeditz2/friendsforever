import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Crop,
  FileText,
  FolderOpen,
  HardDrive,
  Lock,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  DRIVE_CATEGORY_SPECS,
  DriveFileCategory,
  formatBytesReadable,
} from '../lib/driveConstants';
import {
  DriveApiClientError,
  DriveUploadResult,
  ensureDriveFoldersApi,
  uploadFileToDriveApi,
} from '../lib/driveClient';
import {
  formatReadableError,
  isImageFile,
  MemberCropFocus,
  prepareFallbackDataUrlForFirestore,
  prepareOptimizedFileForDrive,
  ProcessedUploadFile,
} from '../lib/uploadService';
import { recordDriveFileMetadata, saveDriveOrganizationConfig } from '../lib/dbService';
import { SafeImage } from './SafeImage';
import { SecureDrivePreviewModal, SecurePreviewTarget } from './SecureDrivePreviewModal';

interface DriveMediaUploaderProps {
  category: DriveFileCategory;
  value?: string;
  onChange: (valueUrl: string, driveResult?: DriveUploadResult) => void;
  relatedEntityType?: string;
  relatedEntityId?: string;
  label?: string;
  allowLocalFallback?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

export const DriveMediaUploader: React.FC<DriveMediaUploaderProps> = ({
  category,
  value,
  onChange,
  relatedEntityType,
  relatedEntityId,
  label,
  allowLocalFallback = true,
  disabled = false,
  compact = false,
}) => {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const spec = DRIVE_CATEGORY_SPECS[category];

  const {
    user,
    userProfile,
    role,
    isStaff,
    connectGoogleDrive,
    getDriveAccessToken,
    driveTokenReady,
    driveAccountEmail,
  } = useAuth();
  const { driveConfig } = useData();

  const [memberCropSquare, setMemberCropSquare] = useState(true);
  const [memberCropFocus, setMemberCropFocus] = useState<MemberCropFocus>('upper_center');
  const [rawSelectedFile, setRawSelectedFile] = useState<File | null>(null);
  const [processed, setProcessed] = useState<ProcessedUploadFile | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [duplicateCandidate, setDuplicateCandidate] = useState<DriveApiClientError['duplicate'] | null>(
    null
  );
  const [previewModalTarget, setPreviewModalTarget] = useState<SecurePreviewTarget | null>(null);

  useEffect(() => {
    return () => {
      if (processed?.previewObjectUrl) {
        URL.revokeObjectURL(processed.previewObjectUrl);
      }
    };
  }, [processed]);

  const runOptimize = async (file: File, square = memberCropSquare, focus = memberCropFocus) => {
    setError(null);
    setSuccessMsg(null);
    setDuplicateCandidate(null);
    setOptimizing(true);
    setUploadProgress(0);

    if (processed?.previewObjectUrl) {
      URL.revokeObjectURL(processed.previewObjectUrl);
    }
    setProcessed(null);

    try {
      const optimized = await prepareOptimizedFileForDrive(file, category, {
        memberCropSquare: square,
        memberCropFocus: focus,
      });
      setProcessed(optimized);
    } catch (err) {
      setError(formatReadableError(err, 'File validation or compression failed.'));
    } finally {
      setOptimizing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRawSelectedFile(file);
    await runOptimize(file, memberCropSquare, memberCropFocus);
  };

  const handleCropSettingChange = async (nextSquare: boolean, nextFocus: MemberCropFocus) => {
    setMemberCropSquare(nextSquare);
    setMemberCropFocus(nextFocus);
    if (rawSelectedFile && category === 'member_photo') {
      await runOptimize(rawSelectedFile, nextSquare, nextFocus);
    }
  };

  const resolveDriveFolderAndUpload = async (allowDuplicate = false) => {
    if (!processed) return;
    if (processed.compressedBytes > spec.maxBytes) {
      setError(
        `${spec.label} (${formatBytesReadable(processed.compressedBytes)}) exceeds strict maximum ${spec.maxLabel}. Upload blocked.`
      );
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setDuplicateCandidate(null);
    setUploading(true);
    setUploadProgress(5);

    try {
      let token = getDriveAccessToken();
      let connectedEmail = driveAccountEmail || driveConfig?.accountEmail || '';
      if (!token) {
        const connected = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        if (!connected?.accessToken) {
          throw new Error('Organizational Google Drive authorization was not granted.');
        }
        token = connected.accessToken;
        connectedEmail = connected.email;
      }

      let targetFolderId = driveConfig?.subfolders?.[spec.folderName];
      if (!targetFolderId) {
        const ensured = await ensureDriveFoldersApi(token);
        targetFolderId = ensured.subfolders[spec.folderName];
        if (user && userProfile && isStaff) {
          const limitNum = ensured.storageQuota.limit ? Number(ensured.storageQuota.limit) : undefined;
          const usageNum = ensured.storageQuota.usage ? Number(ensured.storageQuota.usage) : undefined;
          await saveDriveOrganizationConfig(
            {
              uid: user.uid,
              name: userProfile.name || user.displayName || 'Staff',
              email: user.email || '',
              role: role === 'super_admin' || role === 'admin' ? role : 'moderator',
            },
            {
              accountEmail: ensured.driveUser.emailAddress || connectedEmail || 'Organizational Drive',
              rootFolderId: ensured.rootFolderId,
              rootFolderName: ensured.rootFolderName,
              subfolders: ensured.subfolders,
              quotaLimitBytes: limitNum,
              quotaUsageBytes: usageNum,
            }
          ).catch(() => undefined);
        }
      }

      const result = await uploadFileToDriveApi({
        blob: processed.blob,
        fileName: processed.fileName,
        mimeType: processed.mimeType,
        category,
        driveAccessToken: token,
        folderId: targetFolderId,
        relatedEntityType,
        relatedEntityId,
        allowDuplicate,
        onProgress: (pct) => setUploadProgress(pct),
      });

      if (user && userProfile && isStaff) {
        await recordDriveFileMetadata(
          {
            uid: user.uid,
            name: userProfile.name || user.displayName || 'Staff',
            email: user.email || '',
            role: role === 'super_admin' || role === 'admin' ? role : 'moderator',
          },
          {
            driveFileId: result.driveFileId,
            folderId: result.folderId,
            folderName: result.folderName,
            category: result.category,
            fileName: result.fileName,
            mimeType: result.mimeType,
            fileSize: result.fileSize,
            sha256: result.sha256,
            isPrivate: result.isPrivate,
            previewUrl: result.previewUrl,
            uploadDate: result.uploadDateIso,
            relatedEntityType,
            relatedEntityId,
          }
        );
      }

      onChange(result.previewUrl, result);
      setSuccessMsg(
        `Uploaded to ${result.folderName} (${formatBytesReadable(result.fileSize)} · Drive ID: ${result.driveFileId})`
      );
      setUploadProgress(100);
    } catch (err) {
      if (err instanceof DriveApiClientError && err.status === 409 && err.duplicate) {
        setDuplicateCandidate(err.duplicate);
      }
      setError(formatReadableError(err, 'Google Drive upload failed.'));
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveLocalCompact = async () => {
    if (!rawSelectedFile || !isImageFile(rawSelectedFile)) {
      setError('Non-image documents (PDF/CSV/Excel) require Google Drive upload.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setUploading(true);
    try {
      const compactRes = await prepareFallbackDataUrlForFirestore(rawSelectedFile, category);
      onChange(compactRes.dataUrl);
      setSuccessMsg(`Prepared compact photo locally (${compactRes.summary}). You can sync to Drive anytime.`);
    } catch (err) {
      setError(formatReadableError(err, 'Could not compress photo for local storage.'));
    } finally {
      setUploading(false);
    }
  };

  const handleReuseDuplicate = () => {
    if (!duplicateCandidate) return;
    onChange(duplicateCandidate.previewUrl);
    setSuccessMsg(
      `Linked existing Drive file "${duplicateCandidate.fileName}" (${duplicateCandidate.driveFileId}).`
    );
    setDuplicateCandidate(null);
    setError(null);
  };

  const exceedsStrictLimit = Boolean(processed && processed.compressedBytes > spec.maxBytes);
  const uploadButtonDisabled =
    disabled || optimizing || uploading || !processed || Boolean(error && !duplicateCandidate) || exceedsStrictLimit;

  return (
    <div className="rounded-2xl border border-[#075B43]/15 bg-[#F3F7F4]/70 p-4 space-y-3">
      {/* Category Header + Limits */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#172D25] flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5 text-[#075B43]" />
            {label || spec.label}
            {spec.isPrivate && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                <Lock className="w-2.5 h-2.5" /> Private
              </span>
            )}
          </p>
          <p className="text-[11px] text-[#172D25]/65 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Max Size: <strong className="text-[#075B43]">{spec.maxLabel}</strong>
            </span>
            <span>·</span>
            <span>Formats: {spec.formatsLabel}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <FolderOpen className="w-3 h-3 text-[#075B43]" />
              {spec.folderName}
            </span>
          </p>
        </div>

        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setSuccessMsg(null);
            }}
            className="px-2 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[11px] font-semibold flex items-center gap-1 hover:bg-red-50"
          >
            <Trash2 className="w-3 h-3" /> Clear
          </button>
        )}
      </div>

      {/* Category-specific crop controls */}
      {category === 'member_photo' && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] bg-white rounded-xl border border-[#075B43]/12 px-3 py-2">
          <label className="flex items-center gap-1.5 font-semibold text-[#172D25] cursor-pointer">
            <input
              type="checkbox"
              checked={memberCropSquare}
              onChange={(e) => handleCropSettingChange(e.target.checked, memberCropFocus)}
              className="w-3.5 h-3.5 accent-[#075B43]"
            />
            <Crop className="w-3.5 h-3.5 text-[#075B43]" />
            Square Crop (600×600 px)
          </label>
          {memberCropSquare && (
            <div className="flex items-center gap-1.5">
              <span className="text-[#172D25]/60">Face Focus:</span>
              <select
                value={memberCropFocus}
                onChange={(e) =>
                  handleCropSettingChange(memberCropSquare, e.target.value as MemberCropFocus)
                }
                className="px-2 py-0.5 rounded-lg border border-[#075B43]/20 bg-[#F3F7F4] text-[11px] font-medium"
              >
                <option value="upper_center">Upper-Center (Face Safe)</option>
                <option value="center">Center</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* Existing Saved File Preview + File Picker */}
      <div className={`flex flex-wrap items-center gap-3 ${compact ? '' : 'pt-0.5'}`}>
        {value && (
          <div className="shrink-0">
            {value.startsWith('/api/drive/files/') ? (
              <button
                type="button"
                onClick={() =>
                  setPreviewModalTarget({
                    fileName: processed?.fileName || `${spec.label} (${relatedEntityId || 'Drive'})`,
                    category,
                    mimeType: processed?.mimeType,
                    fileSize: processed?.compressedBytes,
                    isPrivate: true,
                    previewUrl: value,
                  })
                }
                className="px-3 py-2 rounded-xl bg-white border border-[#075B43]/20 text-xs font-semibold text-[#075B43] flex items-center gap-1.5 hover:bg-[#075B43]/5"
              >
                <FileText className="w-4 h-4" /> Preview Private Drive File
              </button>
            ) : (
              <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#075B43]/20 bg-white">
                <SafeImage src={value} alt={spec.label} fallbackText={spec.label} />
              </div>
            )}
          </div>
        )}

        <div className="flex-1 min-w-[200px] space-y-2">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            disabled={disabled || optimizing || uploading}
            accept={spec.allowedMimeTypes.join(',')}
            onChange={handleFileChange}
            className="text-xs block w-full text-[#172D25]/80 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#075B43] file:text-white hover:file:bg-[#054533] cursor-pointer"
          />
          {!driveTokenReady && isStaff && (
            <p className="text-[11px] text-amber-700">
              Drive session not connected yet — clicking Upload will prompt Organizational Gmail login.
            </p>
          )}
        </div>
      </div>

      {/* Selected & Optimized File Info */}
      {optimizing && (
        <div className="flex items-center gap-2 text-xs text-[#075B43] bg-white rounded-xl px-3 py-2 border border-[#075B43]/15">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Optimizing & verifying file size limit ({spec.maxLabel})...</span>
        </div>
      )}

      {processed && !optimizing && (
        <div className="bg-white rounded-xl border border-[#075B43]/15 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            {processed.previewObjectUrl && (
              <img
                src={processed.previewObjectUrl}
                alt="Optimized Preview"
                className="w-14 h-14 rounded-xl object-cover border border-[#075B43]/15"
              />
            )}
            <div className="flex-1 min-w-[180px] text-[11px] space-y-0.5">
              <p className="font-bold text-[#172D25] truncate">{processed.fileName}</p>
              <p className="text-[#172D25]/70">
                Original: <strong>{formatBytesReadable(processed.originalBytes)}</strong> → Optimized:{' '}
                <strong className={exceedsStrictLimit ? 'text-red-700' : 'text-[#075B43]'}>
                  {formatBytesReadable(processed.compressedBytes)}
                </strong>{' '}
                (Limit: {spec.maxLabel})
              </p>
              <p className="text-[#15966B] font-medium">{processed.compressionSummary}</p>
            </div>
          </div>

          {/* Progress Bar */}
          {(uploading || uploadProgress > 0) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#075B43]">
                <span>{uploading ? 'Uploading to Google Drive...' : 'Upload Complete'}</span>
                <span className="font-mono-num">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#075B43]/12 overflow-hidden">
                <div
                  className="h-full bg-[#075B43] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploadButtonDisabled}
              onClick={() => resolveDriveFolderAndUpload(false)}
              className="px-3.5 py-1.5 rounded-xl bg-[#075B43] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed hover:bg-[#054533]"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {uploading
                ? 'Uploading...'
                : driveTokenReady
                  ? 'Upload to Google Drive'
                  : 'Connect Drive & Upload'}
            </button>

            {allowLocalFallback && !driveTokenReady && isImageFile(rawSelectedFile || processed.file) && (
              <button
                type="button"
                disabled={uploading || disabled}
                onClick={handleSaveLocalCompact}
                className="px-3 py-1.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/20 text-[#075B43] text-xs font-semibold hover:bg-[#e5efe9]"
              >
                Use Locally (Sync Later)
              </button>
            )}

            {error && !duplicateCandidate && (
              <button
                type="button"
                disabled={uploading || exceedsStrictLimit}
                onClick={() => resolveDriveFolderAndUpload(false)}
                className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Retry Upload
              </button>
            )}
          </div>
        </div>
      )}

      {/* Duplicate Detection Notice */}
      {duplicateCandidate && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
          <p className="font-semibold">
            Duplicate file detected in Google Drive: "{duplicateCandidate.fileName}" (
            {formatBytesReadable(duplicateCandidate.fileSize)}).
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleReuseDuplicate}
              className="px-3 py-1 rounded-lg bg-[#075B43] text-white font-semibold"
            >
              Use Existing Drive File
            </button>
            <button
              type="button"
              onClick={() => resolveDriveFolderAndUpload(true)}
              className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold"
            >
              Upload New Copy Anyway
            </button>
          </div>
        </div>
      )}

      {/* Clear Error Message */}
      {error && !duplicateCandidate && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Clear Success Message */}
      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <SecureDrivePreviewModal
        target={previewModalTarget}
        onClose={() => setPreviewModalTarget(null)}
      />
    </div>
  );
};
