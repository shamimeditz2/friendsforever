import React, { useMemo, useState } from 'react';
import { Edit2, FileText, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ContributionType, Deposit, PaymentMethod } from '../../types/ffa';
import { createDirectDeposit, deleteDeposit, reverseDeposit, updateDeposit } from '../../lib/dbService';
import { computeContributionMatrix } from '../../lib/financialService';
import { formatBDT, formatDhakaDateTime, getDhakaNowParts, MONTHS_BN, MONTHS_SHORT_EN } from '../../lib/formatters';
import { formatReadableError } from '../../lib/uploadService';
import { ReceiptModal } from '../../components/ReceiptModal';

export const DepositsManager: React.FC = () => {
  const { user, userProfile, role, isAdmin, hasPermission } = useAuth();
  const { members, deposits } = useData();
  const { year: curYear, month: curMonth } = getDhakaNowParts();

  const [viewMode, setViewMode] = useState<'ledger' | 'matrix' | 'monthlyStatus'>('ledger');
  const [selectedYear, setSelectedYear] = useState(curYear);
  const [selectedMonth, setSelectedMonth] = useState(curMonth);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDeposit, setEditingDeposit] = useState<Deposit | null>(null);
  const [receiptDeposit, setReceiptDeposit] = useState<Deposit | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Deposit | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Deposit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [memberId, setMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [month, setMonth] = useState(curMonth);
  const [year, setYear] = useState(curYear);
  const [type, setType] = useState<ContributionType>('Monthly Contribution');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bKash');
  const [transactionId, setTransactionId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canAdd = hasPermission('add_deposits');
  const canEdit = isAdmin || hasPermission('manage_finances');
  const canReverse = hasPermission('manage_finances');
  const canDelete = isAdmin || hasPermission('manage_finances');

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

  const matrixRows = useMemo(
    () => computeContributionMatrix(members, deposits, selectedYear),
    [members, deposits, selectedYear]
  );

  const { contributedThisMonth, notYetContributed } = useMemo(() => {
    const active = members.filter((m) => m.status === 'active');
    const paidIds = new Set(
      deposits
        .filter((d) => d.status === 'approved' && !d.isReversal && d.year === selectedYear && d.month === selectedMonth)
        .map((d) => d.memberId)
    );
    return {
      contributedThisMonth: active.filter((m) => paidIds.has(m.memberId)),
      notYetContributed: active.filter((m) => !paidIds.has(m.memberId)),
    };
  }, [members, deposits, selectedYear, selectedMonth]);

  const openCreateModal = () => {
    setEditingDeposit(null);
    setError(null);
    setMemberId('');
    setAmount('');
    setMonth(curMonth);
    setYear(curYear);
    setType('Monthly Contribution');
    setPaymentMethod('bKash');
    setTransactionId('');
    setRemarks('');
    setModalOpen(true);
  };

  const openEditModal = (d: Deposit) => {
    setEditingDeposit(d);
    setError(null);
    setMemberId(d.memberId);
    setAmount(String(d.amount));
    setMonth(d.month);
    setYear(d.year);
    setType(d.type);
    setPaymentMethod(d.paymentMethod);
    setTransactionId(d.transactionId);
    setRemarks(d.remarks || '');
    setModalOpen(true);
  };

  const handleSaveDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const m = members.find((item) => item.memberId === memberId);
    if (!m) {
      setError('Please select a member.');
      return;
    }
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError('Amount must be a positive number.');
      return;
    }
    setSaving(true);
    try {
      if (editingDeposit) {
        await updateDeposit(actor, editingDeposit, {
          memberId: m.memberId,
          memberName: m.name,
          amount: numAmt,
          month,
          year,
          type,
          paymentMethod,
          transactionId: transactionId.trim(),
          remarks: remarks.trim(),
        });
      } else {
        await createDirectDeposit(actor, {
          memberId: m.memberId,
          memberName: m.name,
          amount: numAmt,
          month,
          year,
          type,
          paymentMethod,
          transactionId: transactionId.trim(),
          remarks: remarks.trim(),
        });
      }
      setModalOpen(false);
      setEditingDeposit(null);
      setAmount('');
      setTransactionId('');
      setRemarks('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : editingDeposit
            ? 'Failed to update deposit.'
            : 'Failed to create deposit.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setActionError(null);
    setSaving(true);
    try {
      await reverseDeposit(actor, reverseTarget, reverseReason);
      setReverseTarget(null);
      setReverseReason('');
    } catch (err) {
      setActionError(formatReadableError(err, 'Failed to reverse deposit.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    setActionError(null);
    setDeleting(true);
    try {
      await deleteDeposit(actor, deleteTarget);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(formatReadableError(err, 'Failed to delete deposit.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Deposits & Contributions · অনুদান ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Voluntary monthly contributions with duplicate transaction protection and reversal audit trails.
          </p>
        </div>
        {canAdd && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Record Deposit
          </button>
        )}
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex justify-between items-center">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="font-bold">×</button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#075B43]/15 rounded-xl">
          {[
            { id: 'ledger', label: 'Deposits Ledger' },
            { id: 'matrix', label: 'Contribution Matrix' },
            { id: 'monthlyStatus', label: 'Monthly Participation' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setViewMode(t.id as 'ledger' | 'matrix' | 'monthlyStatus')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
                viewMode === t.id ? 'bg-[#075B43] text-white' : 'text-[#172D25]/75'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {viewMode === 'monthlyStatus' && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-[#075B43]/20 bg-white text-xs font-medium"
            >
              {MONTHS_SHORT_EN.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          )}
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-[#075B43]/20 bg-white text-xs font-medium"
          >
            {[curYear + 1, curYear, curYear - 1, curYear - 2].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'ledger' && (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
                <tr>
                  <th className="text-left px-5 py-3">Member & Period</th>
                  <th className="text-left px-4 py-3">Method & TrxID</th>
                  <th className="text-left px-4 py-3">Attribution</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-right px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B43]/10">
                {deposits.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#172D25]/60">
                      No deposits recorded yet.
                    </td>
                  </tr>
                ) : (
                  deposits.map((d) => (
                    <tr key={d.depositId} className="hover:bg-[#F3F7F4]/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#172D25]">
                          {d.memberName} ({d.memberId})
                        </p>
                        <p className="text-xs text-[#172D25]/60">
                          {MONTHS_SHORT_EN[d.month - 1]} {d.year} · {d.type}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-medium">{d.paymentMethod}</p>
                        <p className="font-mono-num text-[#172D25]/65">{d.transactionId}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[11px] text-[#172D25]/70">
                        <p>Added by: {d.createdByName}</p>
                        <p>Approved by: {d.approvedByName}</p>
                        <p>{formatDhakaDateTime(d.approvedAt || d.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-bold">
                        <span className={d.status === 'reversed' ? 'text-amber-700' : 'text-[#075B43]'}>
                          {d.status.toUpperCase()}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono-num font-bold tabular-nums ${
                          d.status === 'reversed' ? 'line-through text-[#172D25]/40' : 'text-[#075B43]'
                        }`}
                      >
                        {formatBDT(d.amount)}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => setReceiptDeposit(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#075B43]/20 text-xs font-medium text-[#075B43] hover:bg-[#F3F7F4]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                        {canEdit && d.status === 'approved' && (
                          <button
                            onClick={() => openEditModal(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#075B43]/25 text-xs font-medium text-[#075B43] hover:bg-[#F3F7F4]"
                            title="Edit Deposit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}
                        {canReverse && d.status === 'approved' && (
                          <button
                            onClick={() => setReverseTarget(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 text-xs font-medium text-amber-800 hover:bg-amber-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reverse
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setDeleteTarget(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50"
                            title="Delete Deposit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewMode === 'matrix' && (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F3F7F4] text-[#172D25]/70">
              <tr>
                <th className="text-left px-4 py-3">Member</th>
                {MONTHS_SHORT_EN.map((m) => (
                  <th key={m} className="text-right px-3 py-3">
                    {m}
                  </th>
                ))}
                <th className="text-right px-4 py-3 text-[#075B43]">Year Total</th>
                <th className="text-right px-4 py-3">All Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {matrixRows.map((r) => (
                <tr key={r.memberId}>
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                    <span className="font-mono-num text-[#075B43] mr-1">{r.memberId}</span>
                    {r.memberName}
                  </td>
                  {r.months.map((val, idx) => (
                    <td
                      key={idx}
                      className={`px-3 py-2.5 text-right font-mono-num tabular-nums ${
                        val > 0 ? 'text-[#075B43] font-semibold' : 'text-[#172D25]/35'
                      }`}
                    >
                      {val > 0 ? val : '—'}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right font-mono-num font-bold text-[#075B43]">
                    {formatBDT(r.totalYear)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-[#172D25]/75">
                    {formatBDT(r.totalAllTime)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewMode === 'monthlyStatus' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#075B43]">
              Contributed in {MONTHS_SHORT_EN[selectedMonth - 1]} {selectedYear} ({contributedThisMonth.length})
            </h2>
            {contributedThisMonth.length === 0 ? (
              <p className="text-xs text-[#172D25]/60">No approved contributions for this month yet.</p>
            ) : (
              <ul className="divide-y divide-[#075B43]/10 text-sm">
                {contributedThisMonth.map((m) => (
                  <li key={m.memberId} className="py-2 flex justify-between">
                    <span>{m.name}</span>
                    <span className="font-mono-num text-xs text-[#075B43]">{m.memberId}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#172D25]">
              Not Yet Contributed in {MONTHS_SHORT_EN[selectedMonth - 1]} ({notYetContributed.length})
            </h2>
            <p className="text-xs text-[#172D25]/60">
              সদস্যদের অনুদান সম্পূর্ণ স্বেচ্ছামূলক—কেউ অনুদান না দিলে বকেয়া বা খেলাপি হিসেবে গণ্য করা হয় না।
            </p>
            <ul className="divide-y divide-[#075B43]/10 text-sm">
              {notYetContributed.map((m) => (
                <li key={m.memberId} className="py-2 flex justify-between text-[#172D25]/75">
                  <span>{m.name}</span>
                  <span className="font-mono-num text-xs">{m.memberId}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Direct Deposit / Edit Deposit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#172D25]">
                {editingDeposit
                  ? `Edit Deposit (${editingDeposit.depositId})`
                  : 'Record Official Deposit'}
              </h2>
              <button
                onClick={() => {
                  setModalOpen(false);
                  setEditingDeposit(null);
                }}
                className="p-2 rounded-xl hover:bg-[#F3F7F4]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}
            <form onSubmit={handleSaveDeposit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Member *</label>
                <select
                  required
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                >
                  <option value="">-- Select Member --</option>
                  {members
                    .filter((m) => m.status === 'active' || m.memberId === memberId)
                    .map((m) => (
                      <option key={m.memberId} value={m.memberId}>
                        {m.memberId} · {m.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Amount (BDT) *</label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Type *</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ContributionType)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="Monthly Contribution">Monthly Contribution</option>
                    <option value="Special Donation">Special Donation</option>
                    <option value="Emergency Donation">Emergency Donation</option>
                    <option value="Other Contribution">Other Contribution</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Month *</label>
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    {MONTHS_BN.map((bn, idx) => (
                      <option key={idx} value={idx + 1}>
                        {MONTHS_SHORT_EN[idx]} · {bn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Year *</label>
                  <input
                    type="number"
                    min={2017}
                    max={2100}
                    required
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Method *</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Transaction ID *</label>
                  <input
                    type="text"
                    required={paymentMethod !== 'Cash'}
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                    placeholder={paymentMethod === 'Cash' ? 'Optional for Cash' : 'TrxID'}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Remarks</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingDeposit(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
                >
                  {saving
                    ? editingDeposit
                      ? 'Saving Changes...'
                      : 'Recording...'
                    : editingDeposit
                      ? 'Save Changes'
                      : 'Save Approved Deposit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reversal Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleReverse}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#172D25]">
              Reverse Deposit ({reverseTarget.depositId})
            </h2>
            <p className="text-xs text-[#172D25]/70">
              Historical financial records are never deleted. Reversing marks this {formatBDT(reverseTarget.amount)} deposit as REVERSED and logs an audit entry.
            </p>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Reason for reversal..."
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-amber-700 text-white text-sm font-semibold"
              >
                Confirm Reversal
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#172D25]">
              Delete Deposit ({deleteTarget.depositId})?
            </h2>
            <p className="text-xs text-[#172D25]/75">
              Are you sure you want to permanently delete this {formatBDT(deleteTarget.amount)} deposit for{' '}
              <strong>{deleteTarget.memberName}</strong>? Total fund balance will be recalculated automatically and this deletion will be logged.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Deposit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptDeposit && (
        <ReceiptModal deposit={receiptDeposit} onClose={() => setReceiptDeposit(null)} />
      )}
    </div>
  );
};
