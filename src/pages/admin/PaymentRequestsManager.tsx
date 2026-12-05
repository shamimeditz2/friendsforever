import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  ExternalLink,
  MessageCircle,
  Share2,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { PaymentRequest } from '../../types/ffa';
import {
  approvePaymentRequest,
  deletePaymentRequest,
  fetchPaymentRequestById,
  migratePaymentRequestScreenshotToDrive,
  recordDriveFileMetadata,
  rejectPaymentRequest,
} from '../../lib/dbService';
import { ensureDriveFoldersApi, uploadFileToDriveApi } from '../../lib/driveClient';
import { DRIVE_CATEGORY_SPECS } from '../../lib/driveConstants';
import { formatReadableError } from '../../lib/uploadService';
import { SecureDrivePreviewModal, SecurePreviewTarget } from '../../components/SecureDrivePreviewModal';
import { formatBDT, formatDhakaDateTime, MONTHS_SHORT_EN } from '../../lib/formatters';
import {
  buildApprovedPaymentWhatsAppMessage,
  buildWhatsAppShareUrl,
  copyTextToClipboard,
} from '../../lib/whatsappNotification';

interface ApprovedNotificationBanner {
  requestId: string;
  referenceCode: string;
  memberName: string;
  memberId: string;
  amount: number;
  transactionId: string;
  message: string;
  shareUrl: string;
}

export const PaymentRequestsManager: React.FC = () => {
  const { user, userProfile, role, isAdmin, hasPermission, connectGoogleDrive, getDriveAccessToken } =
    useAuth();
  const { paymentRequests, driveConfig } = useData();

  const [statusTab, setStatusTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [syncingShotId, setSyncingShotId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<PaymentRequest | null>(null);
  const [previewTarget, setPreviewTarget] = useState<SecurePreviewTarget | null>(null);

  const [approvedBanner, setApprovedBanner] = useState<ApprovedNotificationBanner | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyWarning, setCopyWarning] = useState<string | null>(null);
  const generatedNotificationIdsRef = useRef<Set<string>>(new Set());

  const canApprove = hasPermission('approve_payments');
  const canDelete = isAdmin || hasPermission('approve_payments') || hasPermission('manage_finances');

  const actor = useMemo(
    () => ({
      uid: user?.uid || '',
      name: userProfile?.name || user?.displayName || 'Staff',
      email: user?.email || '',
      role: (role === 'super_admin' || role === 'admin' || role === 'moderator' ? role : 'moderator') as
        | 'super_admin'
        | 'admin'
        | 'moderator',
    }),
    [user, userProfile, role]
  );

  const filtered = useMemo(
    () => paymentRequests.filter((r) => r.status === statusTab),
    [paymentRequests, statusTab]
  );

  const openWhatsAppNotificationForApproved = (verifiedReq: PaymentRequest, allowReopen = false) => {
    if (verifiedReq.status !== 'approved') return;
    if (!allowReopen && generatedNotificationIdsRef.current.has(verifiedReq.requestId)) {
      return;
    }

    const message = buildApprovedPaymentWhatsAppMessage(verifiedReq);
    if (!message) return;

    generatedNotificationIdsRef.current.add(verifiedReq.requestId);
    setCopyWarning(null);
    setCopiedId(null);
    setApprovedBanner({
      requestId: verifiedReq.requestId,
      referenceCode: verifiedReq.referenceCode,
      memberName: verifiedReq.memberName,
      memberId: verifiedReq.memberId,
      amount: verifiedReq.amount,
      transactionId: verifiedReq.transactionId,
      message,
      shareUrl: buildWhatsAppShareUrl(message),
    });
  };

  const handleApprove = async (req: PaymentRequest) => {
    if (!canApprove) return;
    setActionError(null);
    setProcessingId(req.requestId);
    try {
      await approvePaymentRequest(actor, req);
      const dbRecord = await fetchPaymentRequestById(req.requestId);
      if (dbRecord && dbRecord.status === 'approved') {
        openWhatsAppNotificationForApproved(dbRecord, false);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCopyMessage = async (banner: ApprovedNotificationBanner) => {
    setCopyWarning(null);
    const ok = await copyTextToClipboard(banner.message);
    if (ok) {
      setCopiedId(banner.requestId);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === banner.requestId ? null : cur));
      }, 2500);
    } else {
      setCopyWarning('Could not access clipboard automatically. Please select and copy the message text below.');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !canApprove) return;
    setActionError(null);
    setProcessingId(rejectTarget.requestId);
    try {
      await rejectPaymentRequest(actor, rejectTarget, rejectReason);
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      setActionError(formatReadableError(err, 'Rejection failed.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    setActionError(null);
    setProcessingId(deleteTarget.requestId);
    try {
      await deletePaymentRequest(actor, deleteTarget);
      if (approvedBanner?.requestId === deleteTarget.requestId) {
        setApprovedBanner(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(formatReadableError(err, 'Failed to delete payment request.'));
      setDeleteTarget(null);
    } finally {
      setProcessingId(null);
    }
  };

  const handleSyncRowScreenshotToDrive = async (req: PaymentRequest) => {
    if (!req.screenshotURL?.startsWith('data:image/')) return;
    setActionError(null);
    setSyncingShotId(req.requestId);
    try {
      let token = getDriveAccessToken();
      if (!token) {
        const res = await connectGoogleDrive(driveConfig?.accountEmail || undefined);
        token = res?.accessToken || null;
      }
      if (!token) throw new Error('Organizational Google Drive connection required.');

      let folderId = driveConfig?.subfolders?.['02_Payment_Screenshots'];
      if (!folderId) {
        const ensured = await ensureDriveFoldersApi(token);
        folderId = ensured.subfolders['02_Payment_Screenshots'];
      }

      const res = await fetch(req.screenshotURL);
      const blob = await res.blob();
      if (blob.size > DRIVE_CATEGORY_SPECS.payment_screenshot.maxBytes) {
        throw new Error('Screenshot exceeds strict 300 KB limit.');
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
    } catch (err) {
      setActionError(formatReadableError(err, 'Could not move screenshot to Google Drive.'));
    } finally {
      setSyncingShotId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          Payment Verification Queue · পেমেন্ট যাচাই ও অনুমোদন
        </h1>
        <p className="text-xs text-[#172D25]/65 mt-0.5">
          Verify Transaction IDs carefully before approving. Duplicate TrxIDs are blocked atomically on the server.
        </p>
      </div>

      {actionError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {actionError}
        </div>
      )}

      {/* WhatsApp Copy & Share Notification Banner (Generated only after payment approval) */}
      {approvedBanner && (
        <div className="bg-white rounded-2xl border-2 border-[#15966B]/35 shadow-sm overflow-hidden">
          <div className="bg-[#075B43] text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#D9B65B] shrink-0" />
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold">
                  Payment Approved! WhatsApp Notification Ready
                </h2>
                <p className="text-[11px] text-white/80">
                  {approvedBanner.memberName} ({approvedBanner.memberId}) · {formatBDT(approvedBanner.amount)} · TrxID: {approvedBanner.transactionId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setApprovedBanner(null)}
              aria-label="Close WhatsApp notification"
              className="self-end sm:self-auto p-1 rounded-lg text-white/75 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#172D25]/70 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                Auto-Generated WhatsApp Notification Preview (Review &amp; choose your group to send):
              </p>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-[#172D25] bg-[#F3F7F4] border border-[#075B43]/15 rounded-xl p-4 leading-relaxed select-all">
                {approvedBanner.message}
              </pre>
            </div>

            {copyWarning && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
                {copyWarning}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={approvedBanner.shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1FB858] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
              >
                <Share2 className="w-4 h-4" />
                Share to WhatsApp
              </a>

              <button
                type="button"
                onClick={() => handleCopyMessage(approvedBanner)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#075B43]/25 bg-white hover:bg-[#F3F7F4] text-[#075B43] text-xs sm:text-sm font-bold transition-colors"
              >
                {copiedId === approvedBanner.requestId ? (
                  <>
                    <Check className="w-4 h-4 text-[#15966B]" />
                    <span>Message Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Message</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#075B43]/15 rounded-xl">
        {(['pending', 'approved', 'rejected'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setStatusTab(s)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize ${
              statusTab === s ? 'bg-[#075B43] text-white' : 'text-[#172D25]/75'
            }`}
          >
            {s} ({paymentRequests.filter((r) => r.status === s).length})
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
              <tr>
                <th className="text-left px-5 py-3">Reference & Member</th>
                <th className="text-left px-4 py-3">Channel & TrxID</th>
                <th className="text-left px-4 py-3">Period & Submitted</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-right px-5 py-3">Review Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#172D25]/60">
                    No {statusTab} payment requests.
                  </td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.requestId} className="hover:bg-[#F3F7F4]/50">
                    <td className="px-5 py-3.5">
                      <p className="font-mono-num text-xs font-bold text-[#075B43]">
                        {req.referenceCode}
                      </p>
                      <p className="font-semibold text-[#172D25]">
                        {req.memberName} ({req.memberId})
                      </p>
                      {req.remarks && (
                        <p className="text-xs text-[#172D25]/65 mt-0.5">{req.remarks}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-semibold">{req.paymentMethod}</p>
                      <p className="font-mono-num text-[#172D25]/80">{req.transactionId}</p>
                      {req.screenshotURL && (
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTarget({
                                fileName: `${req.referenceCode}_${req.memberName}`,
                                category: 'payment_screenshot',
                                isPrivate: req.screenshotURL?.startsWith('/api/drive/files/'),
                                previewUrl: req.screenshotURL!,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[#075B43] underline"
                          >
                            View Screenshot <ExternalLink className="w-3 h-3" />
                          </button>
                          {req.screenshotURL.startsWith('data:image/') && (
                            <button
                              type="button"
                              disabled={syncingShotId === req.requestId}
                              onClick={() => handleSyncRowScreenshotToDrive(req)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold hover:bg-amber-200 disabled:opacity-50"
                            >
                              <CloudUpload className="w-2.5 h-2.5" />
                              {syncingShotId === req.requestId ? 'Syncing...' : 'Sync to Drive'}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#172D25]/75">
                      <p>
                        {MONTHS_SHORT_EN[req.month - 1]} {req.year} · {req.contributionType}
                      </p>
                      <p>Paid: {req.paymentDate}</p>
                      <p className="text-[11px] text-[#172D25]/55">
                        Submitted: {formatDhakaDateTime(req.submittedAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num font-bold text-[#075B43] tabular-nums">
                      {formatBDT(req.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {req.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          {canApprove ? (
                            <>
                              <button
                                disabled={processingId === req.requestId}
                                onClick={() => handleApprove(req)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#075B43] text-white text-xs font-semibold hover:bg-[#15966B] disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve
                              </button>
                              <button
                                disabled={processingId === req.requestId}
                                onClick={() => setRejectTarget(req)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-[#172D25]/55">View Only</span>
                          )}
                          {canDelete && (
                            <button
                              disabled={processingId === req.requestId}
                              onClick={() => setDeleteTarget(req)}
                              className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-50"
                              title="Delete Payment Request"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2.5 justify-end">
                          <div className="text-xs text-[#172D25]/70 text-right">
                            <p className="font-semibold">{req.reviewedByName || 'Reviewer'}</p>
                            {req.rejectionReason && (
                              <p className="text-red-700 text-[11px]">{req.rejectionReason}</p>
                            )}
                          </div>
                          {req.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => openWhatsAppNotificationForApproved(req, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366]/12 text-[#075B43] hover:bg-[#25D366]/25 text-xs font-semibold transition-colors"
                              title="Open WhatsApp Share & Copy Message"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-[#1FB858]" />
                              WhatsApp
                            </button>
                          )}
                          {canDelete && (
                            <button
                              disabled={processingId === req.requestId}
                              onClick={() => setDeleteTarget(req)}
                              className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-50"
                              title="Delete Payment Request"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReject}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#172D25]">
              Reject Payment Request ({rejectTarget.referenceCode})
            </h2>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this transaction could not be verified..."
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processingId === rejectTarget.requestId}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#172D25]">
              Delete Payment Request?
            </h2>
            <p className="text-xs text-[#172D25]/75">
              Are you sure you want to permanently delete the {formatBDT(deleteTarget.amount)} payment request from{' '}
              <strong>{deleteTarget.memberName}</strong> ({deleteTarget.referenceCode})?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={processingId === deleteTarget.requestId}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingId === deleteTarget.requestId}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {processingId === deleteTarget.requestId ? 'Deleting...' : 'Delete Payment'}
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
