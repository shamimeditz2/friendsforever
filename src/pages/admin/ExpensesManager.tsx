import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, RotateCcw, Tags, Upload, X, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Expense } from '../../types/ffa';
import {
  approveOrRejectExpense,
  createExpense,
  createExpenseCategory,
  reverseExpense,
  toggleExpenseCategory,
} from '../../lib/dbService';
import { formatReadableError, uploadFileToStorage, validateUploadFile } from '../../lib/uploadService';
import { formatBDT, getDhakaNowParts } from '../../lib/formatters';

export const ExpensesManager: React.FC = () => {
  const { user, userProfile, role, hasPermission, isAdmin } = useAuth();
  const { expenses, expenseCategories, activities } = useData();
  const { dateIso } = getDhakaNowParts();

  const [modalOpen, setModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<Expense | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(expenseCategories[0]?.name || 'Winter Clothing Distribution');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(dateIso);
  const [location, setLocation] = useState('');
  const [beneficiaryDetails, setBeneficiaryDetails] = useState('');
  const [description, setDescription] = useState('');
  const [activityId, setActivityId] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptURL, setReceiptURL] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatBn, setNewCatBn] = useState('');

  const canAdd = hasPermission('add_expenses');
  const canApprove = hasPermission('manage_finances');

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

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError('Amount must be a positive number.');
      return;
    }
    setSaving(true);
    try {
      let finalReceipt = receiptURL.trim();
      if (receiptFile) {
        finalReceipt = await uploadFileToStorage(receiptFile, 'receipts', 'receipt');
      }
      const linkedAct = activities.find((a) => a.activityId === activityId);

      await createExpense(actor, {
        title,
        category,
        amount: numAmt,
        date,
        location,
        beneficiaryDetails,
        description,
        receiptURL: finalReceipt,
        activityId: linkedAct?.activityId,
        activityTitle: linkedAct?.title,
        autoApprove: canApprove,
      });

      setModalOpen(false);
      setTitle('');
      setAmount('');
      setLocation('');
      setBeneficiaryDetails('');
      setDescription('');
      setReceiptFile(null);
      setReceiptURL('');
    } catch (err) {
      setError(formatReadableError(err, 'Failed to save expense.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await createExpenseCategory(actor, newCatName.trim(), newCatBn.trim());
    setNewCatName('');
    setNewCatBn('');
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    await reverseExpense(actor, reverseTarget, reverseReason);
    setReverseTarget(null);
    setReverseReason('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Expense Management · ব্যয় ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Track social welfare and operational expenditures with receipt archiving and approval control.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              onClick={() => setCatModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-sm font-semibold hover:bg-[#F3F7F4]"
            >
              <Tags className="w-4 h-4" />
              Categories
            </button>
          )}
          {canAdd && (
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
              <tr>
                <th className="text-left px-5 py-3">Expense Details</th>
                <th className="text-left px-4 py-3">Category & Activity</th>
                <th className="text-left px-4 py-3">Attribution</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {expenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#172D25]/60">
                    No expenses recorded yet.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.expenseId} className="hover:bg-[#F3F7F4]/50">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#172D25]">{exp.title}</p>
                      <p className="text-xs text-[#172D25]/60">
                        {exp.date} {exp.location ? `· ${exp.location}` : ''}
                      </p>
                      {exp.receiptURL && (
                        <a
                          href={exp.receiptURL}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-[#075B43] underline"
                        >
                          View Receipt
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium">{exp.category}</p>
                      {exp.activityTitle && (
                        <p className="text-[#15966B]">{exp.activityTitle}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-[#172D25]/70">
                      <p>Added by: {exp.createdByName}</p>
                      <p>Last modified by: {exp.updatedByName}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-bold">
                      <span
                        className={
                          exp.status === 'approved'
                            ? 'text-[#075B43]'
                            : exp.status === 'pending'
                              ? 'text-amber-700'
                              : 'text-red-700'
                        }
                      >
                        {exp.status.toUpperCase()}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono-num font-bold tabular-nums ${
                        exp.status === 'reversed' ? 'line-through text-[#172D25]/40' : 'text-[#172D25]'
                      }`}
                    >
                      {formatBDT(exp.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                      {canApprove && exp.status === 'pending' && (
                        <>
                          <button
                            onClick={() => approveOrRejectExpense(actor, exp, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#075B43] text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() => approveOrRejectExpense(actor, exp, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                      {canApprove && exp.status === 'approved' && (
                        <button
                          onClick={() => setReverseTarget(exp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-semibold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reverse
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

      {/* Create Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#172D25]">Record Expense</h2>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl hover:bg-[#F3F7F4]">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}
            <form onSubmit={handleSaveExpense} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Expense Title *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    {expenseCategories
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.categoryId} value={c.name}>
                          {c.name} {c.nameBn ? `(${c.nameBn})` : ''}
                        </option>
                      ))}
                  </select>
                </div>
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
                  <label className="block text-xs font-semibold mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Related Activity (Optional)</label>
                  <select
                    value={activityId}
                    onChange={(e) => setActivityId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="">-- None --</option>
                    {activities.map((a) => (
                      <option key={a.activityId} value={a.activityId}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Beneficiary Details (Optional)</label>
                <input
                  type="text"
                  value={beneficiaryDetails}
                  onChange={(e) => setBeneficiaryDetails(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#075B43]/30 text-xs cursor-pointer">
                  <Upload className="w-4 h-4 text-[#075B43]" />
                  <span className="truncate">{receiptFile ? receiptFile.name : 'Upload Receipt (Image ≤ 250 KB / PDF)'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      if (!f) {
                        setReceiptFile(null);
                        return;
                      }
                      const err = validateUploadFile(f, 'receipt');
                      if (err) {
                        setError(err);
                        setReceiptFile(null);
                        return;
                      }
                      setError(null);
                      setReceiptFile(f);
                    }}
                  />
                </label>
                <input
                  type="url"
                  value={receiptURL}
                  onChange={(e) => setReceiptURL(e.target.value)}
                  placeholder="Or paste receipt URL..."
                  className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
                >
                  {saving ? 'Saving...' : canApprove ? 'Save & Approve' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Manage Expense Categories</h2>
              <button onClick={() => setCatModalOpen(false)} className="p-2 rounded-xl hover:bg-[#F3F7F4]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="English Name"
                className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
              />
              <input
                type="text"
                value={newCatBn}
                onChange={(e) => setNewCatBn(e.target.value)}
                placeholder="বাংলা নাম"
                className="px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold"
              >
                Add Category
              </button>
            </form>

            <div className="divide-y divide-[#075B43]/10 text-xs">
              {expenseCategories.map((c) => (
                <div key={c.categoryId} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-[#172D25]">{c.name}</p>
                    {c.nameBn && <p className="text-[#172D25]/60">{c.nameBn}</p>}
                  </div>
                  <button
                    onClick={() => toggleExpenseCategory(actor, c, !c.active)}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      c.active ? 'bg-[#F3F7F4] text-[#075B43]' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {c.active ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {reverseTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleReverse} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Reverse Expense ({reverseTarget.expenseId})</h2>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Reason for reversal..."
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReverseTarget(null)} className="px-4 py-2 rounded-xl border text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-amber-700 text-white text-sm font-semibold">
                Confirm Reversal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
