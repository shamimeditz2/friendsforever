import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  Phone,
  Search,
  Upload,
  User,
  X,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ContributionType, PaymentMethod, PaymentRequestTracker } from '../../types/ffa';
import {
  formatBDT,
  formatDhakaDateTime,
  getDhakaNowParts,
  MONTHS_BN,
  MONTHS_SHORT_EN,
} from '../../lib/formatters';
import {
  recordDriveFileMetadata,
  submitPaymentRequest,
  trackPaymentByReference,
} from '../../lib/dbService';
import { uploadFileToDriveApi } from '../../lib/driveClient';
import { DRIVE_CATEGORY_SPECS, formatBytesReadable } from '../../lib/driveConstants';
import {
  formatReadableError,
  prepareFallbackDataUrlForFirestore,
  prepareOptimizedFileForDrive,
  ProcessedUploadFile,
} from '../../lib/uploadService';

export const PaymentPortalPage: React.FC = () => {
  const { user, userProfile, role, isStaff, driveTokenReady, getDriveAccessToken } = useAuth();
  const { members, paymentSettings, driveConfig } = useData();
  const { year: curYear, month: curMonth, dateIso } = getDhakaNowParts();

  const [memberId, setMemberId] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const memberPickerRef = useRef<HTMLDivElement>(null);

  const [contributionType, setContributionType] = useState<ContributionType>('Monthly Contribution');
  const [month, setMonth] = useState<number>(curMonth);
  const [year, setYear] = useState<number>(curYear);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, 'Cash'>>('bKash');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(dateIso);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotProcessed, setScreenshotProcessed] = useState<ProcessedUploadFile | null>(null);
  const [optimizingScreenshot, setOptimizingScreenshot] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [screenshotURL, setScreenshotURL] = useState('');
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedResult, setTrackedResult] = useState<PaymentRequestTracker | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const selectedMember = useMemo(
    () => activeMembers.find((m) => m.memberId === memberId) || null,
    [activeMembers, memberId]
  );

  const matchingMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return activeMembers.slice(0, 10);
    const qAsciiDigits = q
      .replace(/[০-৯]/g, (ch) => String(ch.charCodeAt(0) - 0x09e6))
      .replace(/[^\d]/g, '');
    return activeMembers.filter((m) => {
      const phoneDisplay = (
        m.contactPublic ? m.publicPhone || m.phoneHint || '' : m.phoneHint || m.publicPhone || ''
      ).toLowerCase();
      const phoneDigits = phoneDisplay.replace(/[^\d]/g, '');
      return (
        m.name.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        (m.fatherName || '').toLowerCase().includes(q) ||
        phoneDisplay.includes(q) ||
        (qAsciiDigits.length >= 2 && phoneDigits.includes(qAsciiDigits))
      );
    });
  }, [activeMembers, memberQuery]);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (memberPickerRef.current && !memberPickerRef.current.contains(ev.target as Node)) {
        setMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (screenshotProcessed?.previewObjectUrl) {
        URL.revokeObjectURL(screenshotProcessed.previewObjectUrl);
      }
    };
  }, [screenshotProcessed]);

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedText(val);
    setTimeout(() => setCopiedText(null), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setScreenshotError(null);
    setSubmittedRef(null);

    if (!selectedMember) {
      setSubmitError('তালিকা থেকে আপনার নাম ও মোবাইল নম্বর দেখে সঠিক সদস্য নির্বাচন করুন।');
      setMemberDropdownOpen(true);
      return;
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setSubmitError('সঠিক অনুদানের পরিমাণ (৳) লিখুন।');
      return;
    }

    if (transactionId.trim().length < 4) {
      setSubmitError('সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।');
      return;
    }

    if (screenshotError || (screenshotProcessed && screenshotProcessed.compressedBytes > DRIVE_CATEGORY_SPECS.payment_screenshot.maxBytes)) {
      setSubmitError('পেমেন্ট স্ক্রিনশট ৩০০ KB-এর বেশি হওয়ায় আপলোড বন্ধ আছে। অনুগ্রহ করে ফাইলটি ঠিক করুন।');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      let uploadedUrl = screenshotURL.trim();
      if (screenshotFile && screenshotProcessed) {
        const driveToken = isStaff && driveTokenReady ? getDriveAccessToken() : null;
        if (driveToken && user && userProfile) {
          setUploadProgress(10);
          const uploaded = await uploadFileToDriveApi({
            blob: screenshotProcessed.blob,
            fileName: screenshotProcessed.fileName,
            mimeType: screenshotProcessed.mimeType,
            category: 'payment_screenshot',
            driveAccessToken: driveToken,
            folderId: driveConfig?.subfolders?.['02_Payment_Screenshots'],
            relatedEntityType: 'paymentRequest',
            relatedEntityId: transactionId.trim(),
            allowDuplicate: true,
            onProgress: (pct) => setUploadProgress(pct),
          });
          await recordDriveFileMetadata(
            {
              uid: user.uid,
              name: userProfile.name || user.displayName || 'Staff',
              email: user.email || '',
              role: role === 'super_admin' || role === 'admin' ? role : 'moderator',
            },
            {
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
              relatedEntityId: transactionId.trim(),
            }
          );
          uploadedUrl = uploaded.previewUrl;
        } else {
          const compact = await prepareFallbackDataUrlForFirestore(screenshotFile, 'payment_screenshot');
          uploadedUrl = compact.dataUrl;
          setUploadProgress(100);
        }
      }

      const res = await submitPaymentRequest({
        memberId: selectedMember.memberId,
        memberName: selectedMember.name,
        contributionType,
        month,
        year,
        amount: numAmount,
        paymentMethod,
        transactionId: transactionId.trim(),
        paymentDate,
        screenshotURL: uploadedUrl,
        remarks: remarks.trim(),
      });

      setSubmittedRef(res.referenceCode);
      setTrackCode(res.referenceCode);
      setAmount('');
      setTransactionId('');
      setScreenshotFile(null);
      setScreenshotProcessed(null);
      setUploadProgress(0);
      setScreenshotURL('');
      setRemarks('');
    } catch (err) {
      setSubmitError(formatReadableError(err, 'পেমেন্ট রিকোয়েস্ট জমা দেওয়া যায়নি।'));
      setUploadProgress(0);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedResult(null);
    if (!trackCode.trim()) return;
    setTrackingLoading(true);
    try {
      const res = await trackPaymentByReference(trackCode);
      if (!res) {
        setTrackError('এই রেফারেন্স নম্বরে কোনো পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।');
      } else {
        setTrackedResult(res);
      }
    } catch {
      setTrackError('স্ট্যাটাস যাচাই করা যায়নি। রেফারেন্স নম্বরটি আবার পরীক্ষা করুন।');
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
          Voluntary Contribution · Manual Verification Workflow
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#172D25] mt-1">
          Monthly Donations · মাসিক অনুদান
        </h1>
        <p className="text-sm sm:text-base text-[#172D25]/75 mt-2 max-w-3xl leading-relaxed">
          {paymentSettings.instructions}
        </p>
      </div>

      {/* Payment Channel Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* bKash */}
        <div className="bg-white rounded-2xl border border-[#075B43]/15 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#E2136E] text-white font-bold text-sm flex items-center justify-center">
                bK
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#172D25]">bKash</h2>
                <p className="text-xs text-[#172D25]/60">{paymentSettings.bkashType || 'Personal'}</p>
              </div>
            </div>
          </div>
          <div className="bg-[#F3F7F4] rounded-xl p-3 flex items-center justify-between gap-2">
            <span className="font-mono-num text-sm font-bold text-[#172D25] tabular-nums">
              {paymentSettings.bkashNumber}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(paymentSettings.bkashNumber)}
              className="p-1.5 rounded-lg hover:bg-white text-[#075B43]"
              title="Copy Number"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#172D25]/65">
            {copiedText === paymentSettings.bkashNumber
              ? 'Copied to clipboard!'
              : 'Send Money করে TrxID সংরক্ষণ করুন।'}
          </p>
        </div>

        {/* Nagad */}
        <div className="bg-white rounded-2xl border border-[#075B43]/15 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F7941D] text-white font-bold text-sm flex items-center justify-center">
              Ng
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172D25]">Nagad</h2>
              <p className="text-xs text-[#172D25]/60">{paymentSettings.nagadType || 'Personal'}</p>
            </div>
          </div>
          <div className="bg-[#F3F7F4] rounded-xl p-3 flex items-center justify-between gap-2">
            <span className="font-mono-num text-sm font-bold text-[#172D25] tabular-nums">
              {paymentSettings.nagadNumber}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(paymentSettings.nagadNumber)}
              className="p-1.5 rounded-lg hover:bg-white text-[#075B43]"
              title="Copy Number"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#172D25]/65">
            {copiedText === paymentSettings.nagadNumber
              ? 'Copied to clipboard!'
              : 'Send Money করে TrxID সংরক্ষণ করুন।'}
          </p>
        </div>

        {/* Rocket */}
        <div className="bg-white rounded-2xl border border-[#075B43]/15 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#8C3494] text-white font-bold text-sm flex items-center justify-center">
              Rk
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172D25]">Rocket</h2>
              <p className="text-xs text-[#172D25]/60">{paymentSettings.rocketType || 'Personal'}</p>
            </div>
          </div>
          <div className="bg-[#F3F7F4] rounded-xl p-3 flex items-center justify-between gap-2">
            <span className="font-mono-num text-sm font-bold text-[#172D25] tabular-nums">
              {paymentSettings.rocketNumber}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(paymentSettings.rocketNumber)}
              className="p-1.5 rounded-lg hover:bg-white text-[#075B43]"
              title="Copy Number"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#172D25]/65">
            {copiedText === paymentSettings.rocketNumber
              ? 'Copied to clipboard!'
              : 'Send Money করে TrxID সংরক্ষণ করুন।'}
          </p>
        </div>

        {/* Bank Transfer */}
        <div className="bg-white rounded-2xl border border-[#075B43]/15 p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#075B43] text-white flex items-center justify-center">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#172D25]">Bank Transfer</h2>
              <p className="text-xs text-[#172D25]/60">{paymentSettings.bankName}</p>
            </div>
          </div>
          <div className="bg-[#F3F7F4] rounded-xl p-3 space-y-1 text-xs">
            <p className="font-semibold text-[#172D25] truncate">
              {paymentSettings.bankAccountName || 'Friends Forever Association'}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num font-bold text-[#075B43]">
                {paymentSettings.bankAccountNumber}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(paymentSettings.bankAccountNumber)}
                className="p-1 rounded hover:bg-white text-[#075B43]"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[#172D25]/60">{paymentSettings.bankBranch}</p>
          </div>
        </div>
      </div>

      {/* Main Split: Payment Request Form + Status Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#075B43]/15 p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-[#172D25]">
              অনুদান তথ্য জমা দিন · Submit Payment Verification Request
            </h2>
            <p className="text-xs text-[#172D25]/65 mt-1">
              জমা দেওয়ার পর রিকোয়েস্টটি Pending অবস্থায় থাকবে। অ্যাডমিন যাচাই করে অনুমোদন দিলে তহবিলে যোগ হবে।
            </p>
          </div>

          {submittedRef && (
            <div className="p-5 rounded-xl bg-[#F3F7F4] border border-[#15966B]/30 space-y-2">
              <div className="flex items-center gap-2 text-[#075B43] font-bold">
                <Clock className="w-5 h-5" />
                <span>পেমেন্ট রিকোয়েস্ট গ্রহণ করা হয়েছে (Pending Verification)</span>
              </div>
              <p className="text-sm text-[#172D25]/80">
                আপনার পেমেন্ট রেফারেন্স নম্বর:{' '}
                <strong className="font-mono-num text-[#075B43]">{submittedRef}</strong>
              </p>
              <p className="text-xs text-[#172D25]/65">
                এই রেফারেন্স নম্বরটি সংরক্ষণ করুন। অ্যাডমিন যাচাইয়ের পর অনুমোদিত হলে পাশের ট্র্যাকারে স্ট্যাটাস দেখতে পারবেন।
              </p>
            </div>
          )}

          {submitError && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div ref={memberPickerRef} className="relative">
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  1. Search & Select Member (আপনার নাম বা মোবাইল লিখুন) *
                </label>

                {selectedMember ? (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border-2 border-[#075B43] bg-[#F3F7F4]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#172D25] truncate">
                          {selectedMember.name}
                        </span>
                        <span className="text-[11px] font-mono-num font-bold text-[#075B43] shrink-0">
                          {selectedMember.memberId}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#172D25]/75">
                        {(selectedMember.contactPublic
                          ? selectedMember.publicPhone || selectedMember.phoneHint
                          : selectedMember.phoneHint || selectedMember.publicPhone) && (
                          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[#075B43]">
                            <Phone className="w-3 h-3" />
                            {selectedMember.contactPublic
                              ? selectedMember.publicPhone || selectedMember.phoneHint
                              : selectedMember.phoneHint || selectedMember.publicPhone}
                          </span>
                        )}
                        {selectedMember.fatherName && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <User className="w-3 h-3" />
                            {selectedMember.fatherName}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberId('');
                        setMemberQuery('');
                        setMemberDropdownOpen(true);
                      }}
                      title="Change Member"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#075B43]/20 text-[11px] font-semibold text-[#075B43] hover:bg-[#e5efe9] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#172D25]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={memberQuery}
                      onFocus={() => setMemberDropdownOpen(true)}
                      onChange={(e) => {
                        setMemberQuery(e.target.value);
                        setMemberDropdownOpen(true);
                      }}
                      placeholder="নাম, আইডি বা মোবাইল নম্বর লিখুন..."
                      autoComplete="off"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
                    />
                  </div>
                )}

                {memberDropdownOpen && !selectedMember && (
                  <div className="absolute left-0 right-0 z-30 mt-1.5 bg-white rounded-xl border border-[#075B43]/20 shadow-xl max-h-64 overflow-y-auto divide-y divide-[#075B43]/10">
                    {activeMembers.length === 0 ? (
                      <div className="p-3.5 text-xs text-amber-700 text-center">
                        এখনো কোনো সক্রিয় সদস্য যুক্ত হয়নি। অ্যাডমিন প্যানেল থেকে সদস্য যুক্ত করুন।
                      </div>
                    ) : matchingMembers.length === 0 ? (
                      <div className="p-3.5 text-xs text-[#172D25]/65 text-center">
                        কোনো সদস্য পাওয়া যায়নি — সঠিক নাম বা সদস্য আইডি লিখে আবার চেষ্টা করুন।
                      </div>
                    ) : (
                      matchingMembers.map((m) => {
                        const phoneDisplay = m.contactPublic
                          ? m.publicPhone || m.phoneHint || ''
                          : m.phoneHint || m.publicPhone || '';
                        return (
                          <button
                            key={m.memberId}
                            type="button"
                            onClick={() => {
                              setMemberId(m.memberId);
                              setMemberQuery(m.name);
                              setMemberDropdownOpen(false);
                              setSubmitError(null);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-[#F3F7F4] transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-[#172D25] truncate">
                                  {m.name}
                                </span>
                                <span className="text-[11px] font-mono-num font-bold text-[#075B43] shrink-0">
                                  {m.memberId}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#172D25]/70 mt-0.5">
                                <span className="inline-flex items-center gap-1 font-mono-num font-medium text-[#075B43]">
                                  <Phone className="w-3 h-3" />
                                  {phoneDisplay || 'নম্বর সংরক্ষিত নয়'}
                                </span>
                                {m.fatherName && (
                                  <span className="truncate text-[#172D25]/60">
                                    Father: {m.fatherName}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {activeMembers.length === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    এখনো কোনো পাবলিক সদস্য যুক্ত হয়নি। অ্যাডমিন প্যানেল থেকে সদস্য যুক্ত করুন।
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  2. Contribution Type (অনুদানের ধরন) *
                </label>
                <select
                  value={contributionType}
                  onChange={(e) => setContributionType(e.target.value as ContributionType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
                >
                  <option value="Monthly Contribution">Monthly Contribution (মাসিক অনুদান)</option>
                  <option value="Special Donation">Special Donation (বিশেষ অনুদান)</option>
                  <option value="Emergency Donation">Emergency Donation (জরুরি অনুদান)</option>
                  <option value="Other Contribution">Other Contribution (অন্যান্য)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  3. Contribution Month (মাস) *
                </label>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                >
                  {MONTHS_BN.map((mBn, idx) => (
                    <option key={idx} value={idx + 1}>
                      {MONTHS_SHORT_EN[idx]} · {mBn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  Year (বছর) *
                </label>
                <input
                  type="number"
                  min={2017}
                  max={2100}
                  required
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  4. Amount in BDT (৳) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="যেমন: 500"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  5. Payment Method *
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as Exclude<PaymentMethod, 'Cash'>)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                >
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Rocket">Rocket</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  6. Transaction ID (TrxID) *
                </label>
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="যেমন: BGH7X92K10"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  7. Payment Date *
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#172D25]">
                  8. Transaction Screenshot (অপশনাল স্ক্রিনশট আপলোড বা লিংক)
                </label>
                <span className="text-[11px] font-semibold text-[#075B43]">
                  Max: 300 KB (307,200 bytes) · Formats: JPG, PNG, WebP (Legible TrxID)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#075B43]/30 bg-[#F3F7F4] text-xs font-medium text-[#075B43] cursor-pointer hover:bg-[#e5efe8]">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {optimizingScreenshot
                      ? 'Optimizing & Checking 300 KB limit...'
                      : screenshotFile
                        ? screenshotFile.name
                        : 'Upload Screenshot (Max 300 KB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      setScreenshotError(null);
                      setUploadProgress(0);
                      if (screenshotProcessed?.previewObjectUrl) {
                        URL.revokeObjectURL(screenshotProcessed.previewObjectUrl);
                      }
                      setScreenshotProcessed(null);

                      if (!f) {
                        setScreenshotFile(null);
                        return;
                      }
                      setScreenshotFile(f);
                      setOptimizingScreenshot(true);
                      try {
                        const opt = await prepareOptimizedFileForDrive(f, 'payment_screenshot');
                        setScreenshotProcessed(opt);
                      } catch (err) {
                        setScreenshotError(
                          formatReadableError(
                            err,
                            'স্ক্রিনশটটি ৩০০ KB সীমার মধ্যে প্রক্রিয়া করা যায়নি।'
                          )
                        );
                      } finally {
                        setOptimizingScreenshot(false);
                      }
                    }}
                  />
                </label>
                <input
                  type="url"
                  value={screenshotURL}
                  onChange={(e) => setScreenshotURL(e.target.value)}
                  placeholder="অথবা স্ক্রিনশট URL দিন (Optional)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-xs"
                />
              </div>

              {screenshotProcessed && !optimizingScreenshot && (
                <div className="rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 p-3 flex flex-wrap items-center gap-3">
                  {screenshotProcessed.previewObjectUrl && (
                    <img
                      src={screenshotProcessed.previewObjectUrl}
                      alt="Screenshot Preview"
                      className="w-12 h-12 rounded-lg object-cover border border-[#075B43]/20"
                    />
                  )}
                  <div className="flex-1 min-w-[180px] text-[11px] space-y-0.5">
                    <p className="font-semibold text-[#172D25]">
                      Selected: {formatBytesReadable(screenshotProcessed.originalBytes)} → Optimized:{' '}
                      <span className="text-[#075B43]">
                        {formatBytesReadable(screenshotProcessed.compressedBytes)}
                      </span>{' '}
                      / 300 KB
                    </p>
                    <p className="text-[#15966B] font-medium">
                      {screenshotProcessed.compressionSummary} · TrxID &amp; Amount legibility preserved
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (screenshotProcessed.previewObjectUrl) {
                        URL.revokeObjectURL(screenshotProcessed.previewObjectUrl);
                      }
                      setScreenshotFile(null);
                      setScreenshotProcessed(null);
                      setScreenshotError(null);
                    }}
                    className="text-xs text-red-700 font-semibold hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}

              {submitting && screenshotFile && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#075B43]">
                    <span>Uploading Screenshot...</span>
                    <span className="font-mono-num">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#075B43]/15 overflow-hidden">
                    <div
                      className="h-full bg-[#075B43] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {screenshotError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 font-medium">
                  {screenshotError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                9. Optional Remarks (মন্তব্য)
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="কোনো বিশেষ তথ্য বা প্রেরকের নম্বর লিখতে পারেন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={
                submitting ||
                optimizingScreenshot ||
                Boolean(screenshotError) ||
                activeMembers.length === 0
              }
              className="w-full py-3.5 px-6 rounded-xl bg-[#075B43] text-white text-sm font-bold hover:bg-[#15966B] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting
                ? 'Submitting Request...'
                : '10. Submit Payment Request · পেমেন্ট রিকোয়েস্ট পাঠান'}
            </button>
          </form>
        </div>

        {/* Reference Status Tracker */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#075B43]/15 p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-[#172D25]">
              Payment Status Tracker · পেমেন্ট যাচাই ট্র্যাকার
            </h2>
            <p className="text-xs text-[#172D25]/65 mt-1">
              পেমেন্ট রিকোয়েস্ট জমা দেওয়ার পর প্রাপ্ত রেফারেন্স নম্বর দিয়ে বর্তমান অবস্থা জানুন।
            </p>
          </div>

          <form onSubmit={handleTrack} className="flex gap-2">
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="FFA-PAY-XXXXXX"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm font-mono-num uppercase"
            />
            <button
              type="submit"
              disabled={trackingLoading}
              className="px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Track
            </button>
          </form>

          {trackError && (
            <p className="text-sm text-red-700 bg-red-50 rounded-xl p-3.5">{trackError}</p>
          )}

          {trackedResult && (
            <div className="rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-sm font-bold text-[#075B43]">
                  {trackedResult.referenceCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    trackedResult.status === 'approved'
                      ? 'text-[#075B43]'
                      : trackedResult.status === 'rejected'
                        ? 'text-red-700'
                        : 'text-amber-700'
                  }`}
                >
                  {trackedResult.status === 'approved' && <CheckCircle2 className="w-4 h-4" />}
                  {trackedResult.status === 'rejected' && <XCircle className="w-4 h-4" />}
                  {trackedResult.status === 'pending' && <Clock className="w-4 h-4" />}
                  {trackedResult.status.toUpperCase()}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-[#172D25]/80 pt-2 border-t border-[#075B43]/10">
                <div className="flex justify-between">
                  <span>Amount:</span>
                  <strong className="font-mono-num">{formatBDT(trackedResult.amount)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Period:</span>
                  <span>
                    {MONTHS_SHORT_EN[trackedResult.month - 1]} {trackedResult.year}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Method:</span>
                  <span>{trackedResult.paymentMethod}</span>
                </div>
                <div className="flex justify-between">
                  <span>Submitted:</span>
                  <span>{formatDhakaDateTime(trackedResult.submittedAt)}</span>
                </div>
                {Boolean(trackedResult.reviewedAt) && (
                  <div className="flex justify-between">
                    <span>Reviewed:</span>
                    <span>{formatDhakaDateTime(trackedResult.reviewedAt)}</span>
                  </div>
                )}
              </div>

              {trackedResult.rejectionReason && (
                <p className="text-xs text-red-700 bg-red-50 rounded-lg p-2.5">
                  Reason: {trackedResult.rejectionReason}
                </p>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-[#075B43]/10 space-y-2 text-xs text-[#172D25]/70">
            <p className="font-semibold text-[#172D25]">Verification Policy:</p>
            <p>
              ১. পেমেন্ট রিকোয়েস্ট জমা দেওয়ার সাথে সাথে ডিপোজিট তৈরি হয় না।
            </p>
            <p>
              ২. একই ট্রানজেকশন আইডি (TrxID) দিয়ে একাধিকবার অনুমোদন সিস্টেম কর্তৃক স্বয়ংক্রিয়ভাবে ব্লক করা হয়।
            </p>
            <p>
              ৩. অনুমোদিত হওয়ার পর আপনার নাম ও অনুদান আর্থিক স্বচ্ছতা ড্যাশবোর্ডে যুক্ত হবে।
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
