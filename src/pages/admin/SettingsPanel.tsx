import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { updateAssociationSettings, updatePaymentSettings } from '../../lib/dbService';

export const SettingsPanel: React.FC = () => {
  const { user, userProfile, role, hasPermission } = useAuth();
  const { associationSettings, paymentSettings } = useData();

  const [assocForm, setAssocForm] = useState(associationSettings);
  const [payForm, setPayForm] = useState(paymentSettings);
  const [savingAssoc, setSavingAssoc] = useState(false);
  const [savingPay, setSavingPay] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setAssocForm(associationSettings);
  }, [associationSettings]);

  useEffect(() => {
    setPayForm(paymentSettings);
  }, [paymentSettings]);

  const actor = {
    uid: user?.uid || '',
    name: userProfile?.name || user?.displayName || 'Admin',
    email: user?.email || '',
    role: (role === 'super_admin' || role === 'admin' ? role : 'admin') as 'super_admin' | 'admin',
  };

  const canAssoc = hasPermission('manage_settings');
  const canPay = hasPermission('manage_payment_settings');

  const handleSaveAssoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAssoc(true);
    setSavedMsg(null);
    try {
      await updateAssociationSettings(actor, associationSettings, assocForm);
      setSavedMsg('General & Privacy settings updated.');
    } finally {
      setSavingAssoc(false);
    }
  };

  const handleSavePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPay(true);
    setSavedMsg(null);
    try {
      await updatePaymentSettings(actor, paymentSettings, payForm);
      setSavedMsg('Payment account settings updated.');
    } finally {
      setSavingPay(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          Association & Payment Settings · সেটিংস
        </h1>
        <p className="text-xs text-[#172D25]/65 mt-0.5">
          Configure public branding, contact details, payment accounts, and privacy visibility.
        </p>
      </div>

      {savedMsg && (
        <div className="p-4 rounded-xl bg-[#F3F7F4] border border-[#15966B]/30 text-sm text-[#075B43] font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {savedMsg}
        </div>
      )}

      {/* General & Privacy Settings */}
      <form
        onSubmit={handleSaveAssoc}
        className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-[#172D25]">
          General, Homepage & Privacy Settings
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Association Name</label>
            <input
              required
              disabled={!canAssoc}
              value={assocForm.name}
              onChange={(e) => setAssocForm({ ...assocForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Short Name</label>
            <input
              required
              disabled={!canAssoc}
              value={assocForm.shortName}
              onChange={(e) => setAssocForm({ ...assocForm, shortName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Tagline</label>
            <input
              required
              disabled={!canAssoc}
              value={assocForm.tagline}
              onChange={(e) => setAssocForm({ ...assocForm, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input
              disabled={!canAssoc}
              value={assocForm.email || ''}
              onChange={(e) => setAssocForm({ ...assocForm, email: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone</label>
            <input
              disabled={!canAssoc}
              value={assocForm.phone || ''}
              onChange={(e) => setAssocForm({ ...assocForm, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Address</label>
            <input
              disabled={!canAssoc}
              value={assocForm.address || ''}
              onChange={(e) => setAssocForm({ ...assocForm, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Homepage Hero Heading (Bengali)</label>
            <input
              disabled={!canAssoc}
              value={assocForm.heroHeading || ''}
              onChange={(e) => setAssocForm({ ...assocForm, heroHeading: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">About Text</label>
            <textarea
              rows={3}
              disabled={!canAssoc}
              value={assocForm.aboutText || ''}
              onChange={(e) => setAssocForm({ ...assocForm, aboutText: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canAssoc}
              checked={assocForm.showMemberDirectoryPublic}
              onChange={(e) =>
                setAssocForm({ ...assocForm, showMemberDirectoryPublic: e.target.checked })
              }
              className="accent-[#075B43]"
            />
            Show Member Directory publicly
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canAssoc}
              checked={assocForm.showFinancialReportsPublic}
              onChange={(e) =>
                setAssocForm({ ...assocForm, showFinancialReportsPublic: e.target.checked })
              }
              className="accent-[#075B43]"
            />
            Show Financial Transparency Reports publicly
          </label>
        </div>

        {canAssoc && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingAssoc}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
            >
              <Save className="w-4 h-4" />
              {savingAssoc ? 'Saving...' : 'Save General Settings'}
            </button>
          </div>
        )}
      </form>

      {/* Payment Account Settings */}
      <form
        onSubmit={handleSavePay}
        className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-[#172D25]">
          Payment Account Settings (bKash / Nagad / Rocket / Bank)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">bKash Number</label>
            <input
              required
              disabled={!canPay}
              value={payForm.bkashNumber}
              onChange={(e) => setPayForm({ ...payForm, bkashNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">bKash Account Type</label>
            <input
              disabled={!canPay}
              value={payForm.bkashType || ''}
              onChange={(e) => setPayForm({ ...payForm, bkashType: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Nagad Number</label>
            <input
              required
              disabled={!canPay}
              value={payForm.nagadNumber}
              onChange={(e) => setPayForm({ ...payForm, nagadNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Rocket Number</label>
            <input
              required
              disabled={!canPay}
              value={payForm.rocketNumber}
              onChange={(e) => setPayForm({ ...payForm, rocketNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Name</label>
            <input
              required
              disabled={!canPay}
              value={payForm.bankName}
              onChange={(e) => setPayForm({ ...payForm, bankName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Account Holder</label>
            <input
              disabled={!canPay}
              value={payForm.bankAccountName || ''}
              onChange={(e) => setPayForm({ ...payForm, bankAccountName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Account Number</label>
            <input
              required
              disabled={!canPay}
              value={payForm.bankAccountNumber}
              onChange={(e) => setPayForm({ ...payForm, bankAccountNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Branch</label>
            <input
              disabled={!canPay}
              value={payForm.bankBranch || ''}
              onChange={(e) => setPayForm({ ...payForm, bankBranch: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Public Payment Instructions</label>
            <textarea
              rows={3}
              disabled={!canPay}
              value={payForm.instructions || ''}
              onChange={(e) => setPayForm({ ...payForm, instructions: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
            />
          </div>
        </div>

        {canPay && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPay}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B]"
            >
              <Save className="w-4 h-4" />
              {savingPay ? 'Saving...' : 'Save Payment Accounts'}
            </button>
          </div>
        )}
      </form>

      {/* Security & Accounting Governance Summary */}
      <div className="bg-[#F3F7F4] rounded-2xl border border-[#075B43]/15 p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#075B43] font-display font-bold text-base">
          <ShieldCheck className="w-5 h-5" />
          <span>Security, Accounting & Privacy Architecture</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#172D25]/80">
          <div className="bg-white rounded-xl p-3.5 border border-[#075B43]/10">
            <p className="font-semibold text-[#172D25]">PII Privacy Isolation</p>
            <p className="mt-0.5 text-[#172D25]/65">
              Personal phone numbers, emails, and addresses are stored in staff-only subcollections unless explicitly opted in.
            </p>
          </div>
          <div className="bg-white rounded-xl p-3.5 border border-[#075B43]/10">
            <p className="font-semibold text-[#172D25]">Duplicate TrxID Lock</p>
            <p className="mt-0.5 text-[#172D25]/65">
              Transaction IDs are verified atomically so the same TrxID cannot be approved twice across deposits.
            </p>
          </div>
          <div className="bg-white rounded-xl p-3.5 border border-[#075B43]/10">
            <p className="font-semibold text-[#172D25]">Integer-Poisha Accounting</p>
            <p className="mt-0.5 text-[#172D25]/65">
              All BDT (৳) totals reconcile approved deposits minus approved expenses in Asia/Dhaka timezone.
            </p>
          </div>
          <div className="bg-white rounded-xl p-3.5 border border-[#075B43]/10">
            <p className="font-semibold text-[#172D25]">Immutable Audit Trail</p>
            <p className="mt-0.5 text-[#172D25]/65">
              Every financial approval, reversal, member edit, and role update writes an append-only audit log.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
