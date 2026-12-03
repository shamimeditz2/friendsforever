import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  Search,
  Upload,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import { ContributionType, PaymentMethod, PaymentRequestTracker } from '../../types/ffa';
import {
  formatBDT,
  formatDhakaDateTime,
  getDhakaNowParts,
  MONTHS_BN,
  MONTHS_SHORT_EN,
} from '../../lib/formatters';
import { submitPaymentRequest, trackPaymentByReference } from '../../lib/dbService';
import { formatReadableError, uploadFileToStorage, validateUploadFile } from '../../lib/uploadService';

export const PaymentPortalPage: React.FC = () => {
  const { members, paymentSettings } = useData();
  const { year: curYear, month: curMonth, dateIso } = getDhakaNowParts();

  const [memberId, setMemberId] = useState('');
  const [contributionType, setContributionType] = useState<ContributionType>('Monthly Contribution');
  const [month, setMonth] = useState<number>(curMonth);
  const [year, setYear] = useState<number>(curYear);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Exclude<PaymentMethod, 'Cash'>>('bKash');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(dateIso);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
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

  const activeMembers = members.filter((m) => m.status === 'active');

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

    const selectedMember = activeMembers.find((m) => m.memberId === memberId);
    if (!selectedMember) {
      setSubmitError('অনুগ্রহ করে সদস্যের নাম নির্বাচন করুন।');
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

    setSubmitting(true);
    try {
      let uploadedUrl = screenshotURL.trim();
      if (screenshotFile) {
        try {
          uploadedUrl = await uploadFileToStorage(screenshotFile, 'paymentScreenshots', 'image');
        } catch (uploadErr) {
          // If storage bucket isn't writable by public yet, surface clear message or allow URL fallback
          throw new Error(
            uploadErr instanceof Error
              ? `Screenshot upload failed: ${uploadErr.message}`
              : 'Screenshot upload failed.'
          );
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
      setScreenshotURL('');
      setRemarks('');
    } catch (err) {
      setSubmitError(formatReadableError(err, 'পেমেন্ট রিকোয়েস্ট জমা দেওয়া যায়নি।'));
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
              <div>
                <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                  1. Member Name (সদস্য নির্বাচন করুন) *
                </label>
                <select
                  required
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#075B43]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#075B43]"
                >
                  <option value="">-- সদস্য নির্বাচন করুন --</option>
                  {activeMembers.map((m) => (
                    <option key={m.memberId} value={m.memberId}>
                      {m.memberId} · {m.name}
                    </option>
                  ))}
                </select>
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

            <div>
              <label className="block text-xs font-semibold text-[#172D25] mb-1.5">
                8. Transaction Screenshot (অপশনাল স্ক্রিনশট আপলোড বা লিংক)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#075B43]/30 bg-[#F3F7F4] text-xs font-medium text-[#075B43] cursor-pointer hover:bg-[#e5efe8]">
                  <Upload className="w-4 h-4" />
                  <span className="truncate">
                    {screenshotFile ? screenshotFile.name : 'Upload Screenshot (Max 250 KB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      if (!f) {
                        setScreenshotFile(null);
                        setScreenshotError(null);
                        return;
                      }
                      const err = validateUploadFile(f, 'image');
                      if (err) {
                        setScreenshotError(err);
                        setScreenshotFile(null);
                        return;
                      }
                      setScreenshotError(null);
                      setScreenshotFile(f);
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
              {screenshotError && (
                <p className="text-xs text-red-700 mt-1.5 font-medium">{screenshotError}</p>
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
              disabled={submitting || activeMembers.length === 0}
              className="w-full py-3.5 px-6 rounded-xl bg-[#075B43] text-white text-sm font-bold hover:bg-[#15966B] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Submitting Request...' : '10. Submit Payment Request · পেমেন্ট রিকোয়েস্ট পাঠান'}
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
