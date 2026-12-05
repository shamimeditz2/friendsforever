import React, { useEffect, useState } from 'react';
import { Download, FileText, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  DriveApiClientError,
  extractDriveFileIdFromRef,
  fetchAuthorizedDriveBlob,
} from '../lib/driveClient';
import { formatBytesReadable } from '../lib/driveConstants';
import { recordDriveFileAuditAction } from '../lib/dbService';
import { formatReadableError } from '../lib/uploadService';

export interface SecurePreviewTarget {
  recordId?: string;
  driveFileId?: string;
  fileName: string;
  mimeType?: string;
  category?: string;
  fileSize?: number;
  isPrivate?: boolean;
  previewUrl: string;
}

interface SecureDrivePreviewModalProps {
  target: SecurePreviewTarget | null;
  onClose: () => void;
}

export const SecureDrivePreviewModal: React.FC<SecureDrivePreviewModalProps> = ({
  target,
  onClose,
}) => {
  const {
    user,
    userProfile,
    role,
    connectGoogleDrive,
    getDriveAccessToken,
    driveTokenReady,
    driveAccountEmail,
  } = useAuth();
  const { driveConfig } = useData();

  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsDriveConnect, setNeedsDriveConnect] = useState(false);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = useState<string>('');

  const driveFileId =
    target?.driveFileId || extractDriveFileIdFromRef(target?.previewUrl) || undefined;
  const isAuthenticatedPrivateRef = Boolean(
    target?.previewUrl?.startsWith('/api/drive/files/') ||
      (target?.isPrivate && driveFileId && !target?.previewUrl?.startsWith('data:'))
  );

  useEffect(() => {
    let cancelled = false;
    let activeBlobUrl: string | null = null;

    const cleanup = () => {
      if (activeBlobUrl) {
        URL.revokeObjectURL(activeBlobUrl);
        activeBlobUrl = null;
      }
      setObjectUrl(null);
    };

    if (!target) {
      cleanup();
      return;
    }

    setError(null);
    setNeedsDriveConnect(false);
    setResolvedMime(target.mimeType || '');

    if (!isAuthenticatedPrivateRef) {
      return;
    }

    const token = getDriveAccessToken();
    if (!token || !driveFileId) {
      setNeedsDriveConnect(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchAuthorizedDriveBlob(driveFileId, token, false)
      .then(async ({ blob, mimeType }) => {
        if (cancelled) return;
        activeBlobUrl = URL.createObjectURL(blob);
        setObjectUrl(activeBlobUrl);
        setResolvedMime(mimeType);
        setNeedsDriveConnect(false);

        if (user && userProfile && target.recordId) {
          await recordDriveFileAuditAction(
            {
              uid: user.uid,
              name: userProfile.name || user.displayName || 'Staff',
              email: user.email || '',
              role: role === 'super_admin' || role === 'admin' ? role : 'moderator',
            },
            'PREVIEW_DRIVE_FILE',
            {
              recordId: target.recordId,
              driveFileId,
              fileName: target.fileName,
              category: target.category || 'private_file',
            }
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof DriveApiClientError && (err.status === 401 || err.code === 'DRIVE_AUTH_REQUIRED')) {
          setNeedsDriveConnect(true);
        }
        setError(formatReadableError(err, 'Could not load private Drive file.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeBlobUrl) {
        URL.revokeObjectURL(activeBlobUrl);
      }
    };
  }, [
    target,
    isAuthenticatedPrivateRef,
    driveFileId,
    driveTokenReady,
    getDriveAccessToken,
    user,
    userProfile,
    role,
  ]);

  if (!target) return null;

  const effectiveUrl = isAuthenticatedPrivateRef ? objectUrl : target.previewUrl;
  const effectiveMime = resolvedMime || target.mimeType || '';
  const isImage =
    effectiveMime.startsWith('image/') ||
    target.previewUrl.startsWith('data:image/') ||
    /\.(jpe?g|png|webp|gif)$/i.test(target.fileName);
  const isPdf =
    effectiveMime === 'application/pdf' ||
    target.previewUrl.startsWith('data:application/pdf') ||
    /\.pdf$/i.test(target.fileName);

  const handleConnectDrive = async () => {
    setError(null);
    try {
      await connectGoogleDrive(driveConfig?.accountEmail || driveAccountEmail || undefined);
      setNeedsDriveConnect(false);
    } catch (err) {
      setError(formatReadableError(err, 'Could not connect Organizational Google Drive.'));
    }
  };

  const handleDownload = async () => {
    setError(null);
    setDownloading(true);
    try {
      if (isAuthenticatedPrivateRef && driveFileId) {
        let token = getDriveAccessToken();
        if (!token) {
          const connected = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
          token = connected?.accessToken || null;
        }
        if (!token) throw new Error('Organizational Google Drive connection is required.');
        const { blob } = await fetchAuthorizedDriveBlob(driveFileId, token, true);
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = target.fileName || `ffa-file-${driveFileId}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);

        if (user && userProfile && target.recordId) {
          await recordDriveFileAuditAction(
            {
              uid: user.uid,
              name: userProfile.name || user.displayName || 'Staff',
              email: user.email || '',
              role: role === 'super_admin' || role === 'admin' ? role : 'moderator',
            },
            'DOWNLOAD_DRIVE_FILE',
            {
              recordId: target.recordId,
              driveFileId,
              fileName: target.fileName,
              category: target.category || 'private_file',
            }
          );
        }
      } else {
        const res = await fetch(target.previewUrl);
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = target.fileName || 'ffa-media';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      }
    } catch (err) {
      setError(formatReadableError(err, 'Download failed.'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-xl border border-[#075B43]/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#075B43]/12 flex items-center justify-between gap-3 bg-[#F3F7F4]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {target.isPrivate && <Lock className="w-4 h-4 text-[#075B43] shrink-0" />}
              <h3 className="font-display text-sm font-bold text-[#172D25] truncate">
                {target.fileName}
              </h3>
            </div>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">
              {target.category ? `${target.category} · ` : ''}
              {target.fileSize ? formatBytesReadable(target.fileSize) : 'Verified File'}
              {driveFileId ? ` · Drive ID: ${driveFileId}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || (isAuthenticatedPrivateRef && needsDriveConnect && !driveTokenReady)}
              className="px-3 py-1.5 rounded-xl bg-[#075B43] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Downloading...' : 'Download'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl border border-[#075B43]/15 bg-white text-[#172D25]/70 hover:text-[#172D25]"
              aria-label="Close Preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 bg-[#F9FBFA] min-h-[300px] max-h-[75vh] overflow-auto flex flex-col items-center justify-center">
          {loading && (
            <div className="py-12 text-center space-y-2">
              <RefreshCw className="w-6 h-6 text-[#075B43] animate-spin mx-auto" />
              <p className="text-xs font-semibold text-[#172D25]/70">
                Fetching encrypted stream via authenticated FFA backend...
              </p>
            </div>
          )}

          {!loading && needsDriveConnect && (
            <div className="max-w-md bg-white border border-[#075B43]/15 rounded-2xl p-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#075B43]/10 text-[#075B43] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h4 className="font-display text-sm font-bold text-[#172D25]">
                Private Organizational Google Drive Authorization Needed
              </h4>
              <p className="text-xs text-[#172D25]/70 leading-relaxed">
                This file is stored securely on the organization Google Drive without public links.
                Connect {driveConfig?.accountEmail ? `(${driveConfig.accountEmail}) ` : ''}to preview or download.
              </p>
              <button
                type="button"
                onClick={handleConnectDrive}
                className="px-4 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#054533]"
              >
                Connect Organizational Google Drive
              </button>
            </div>
          )}

          {!loading && error && !needsDriveConnect && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 max-w-md text-center">
              {error}
            </div>
          )}

          {!loading && !needsDriveConnect && effectiveUrl && isImage && (
            <img
              src={effectiveUrl}
              alt={target.fileName}
              className="max-h-[66vh] max-w-full rounded-xl object-contain border border-[#075B43]/10 bg-white"
            />
          )}

          {!loading && !needsDriveConnect && effectiveUrl && !isImage && isPdf && (
            <iframe
              src={effectiveUrl}
              title={target.fileName}
              className="w-full h-[64vh] rounded-xl border border-[#075B43]/15 bg-white"
            />
          )}

          {!loading && !needsDriveConnect && effectiveUrl && !isImage && !isPdf && (
            <div className="text-center space-y-3 py-8">
              <FileText className="w-12 h-12 text-[#075B43] mx-auto" />
              <p className="text-sm font-semibold text-[#172D25]">{target.fileName}</p>
              <p className="text-xs text-[#172D25]/65">
                Inline preview is not available for {effectiveMime || 'this file type'}. Use Download above.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
