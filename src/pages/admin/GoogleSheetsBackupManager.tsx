import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import { formatBDT, formatDhakaDateTime } from '../../lib/formatters';

type PendingConfirmAction =
  | { kind: 'create_sheet' }
  | { kind: 'link_sheet'; urlOrId: string }
  | { kind: 'sync_now' }
  | { kind: 'enable_auto' }
  | { kind: 'unlink' }
  | null;

export const GoogleSheetsBackupManager: React.FC = () => {
  const { user, sheetsTokenReady, connectGoogleSheets, hasPermission, isAdmin } = useAuth();
  const { backupSettings, deposits, paymentRequests, expenses, members, summary } = useData();
  const {
    syncState,
    syncError,
    lastRunMessage,
    clearSyncFeedback,
    createAndLinkSheet,
    linkExistingSheet,
    unlinkSheet,
    toggleAutoSync,
    runBackupNow,
  } = useGoogleSheets();

  const [sheetInput, setSheetInput] = useState('');
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction>(null);
  const [busy, setBusy] = useState(false);

  const canConfigure = hasPermission('manage_settings') || hasPermission('manage_reports') || isAdmin;
  const isBusy = busy || syncState === 'syncing';

  const handleGoogleConnect = async () => {
    clearSyncFeedback();
    setBusy(true);
    try {
      await connectGoogleSheets();
    } catch {
      // Handled via authError/syncError
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    setBusy(true);
    try {
      if (action.kind === 'create_sheet') {
        await createAndLinkSheet();
      } else if (action.kind === 'link_sheet') {
        await linkExistingSheet(action.urlOrId, true);
        setSheetInput('');
      } else if (action.kind === 'sync_now') {
        await runBackupNow();
      } else if (action.kind === 'enable_auto') {
        await toggleAutoSync(true);
      } else if (action.kind === 'unlink') {
        await unlinkSheet();
      }
    } catch {
      // Error already surfaced via syncError
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoSwitch = async () => {
    clearSyncFeedback();
    if (!backupSettings.autoSyncEnabled) {
      setConfirmAction({ kind: 'enable_auto' });
    } else {
      setBusy(true);
      try {
        await toggleAutoSync(false);
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          Google Sheets Automatic Backup · স্বয়ংক্রিয় ব্যাকআপ
        </h1>
        <p className="text-xs text-[#172D25]/65 mt-0.5">
          Automatically back up all Deposits, Payment Requests, Expenses, and Member Records directly to your Google Sheet.
        </p>
      </div>

      {lastRunMessage && !syncError && (
        <div className="p-4 rounded-xl bg-[#F3F7F4] border border-[#15966B]/30 text-sm text-[#075B43] font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{lastRunMessage}</span>
          </div>
          <button
            type="button"
            onClick={clearSyncFeedback}
            className="text-[#075B43]/60 hover:text-[#075B43]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {syncError && (
        <div className="p-4 rounded-xl bg-[#FFF5F5] border border-[#E63946]/30 text-sm text-[#B4232E] font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={clearSyncFeedback}
            className="text-[#B4232E]/60 hover:text-[#B4232E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step 1: Google Sheets Authorization Card */}
      <div className="bg-white rounded-2xl border border-[#075B43]/15 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#075B43]" />
            <h2 className="font-display text-base font-bold text-[#172D25]">
              1. Google Sheets Account Connection
            </h2>
          </div>
          <p className="text-xs text-[#172D25]/70 max-w-2xl">
            {sheetsTokenReady
              ? `Connected as ${user?.email || 'Authorized Staff'}. Automatic & one-click Google Sheets sync is active for this session.`
              : 'Authorize Google Sheets access for this session so the app can create and update your backup spreadsheet.'}
          </p>
        </div>

        {sheetsTokenReady ? (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F3F7F4] border border-[#15966B]/30 text-xs font-bold text-[#075B43] shrink-0">
            <CheckCircle2 className="w-4 h-4 text-[#15966B]" />
            <span>Google Sheets Connected</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={handleGoogleConnect}
            className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white border border-[#747775]/40 hover:bg-[#F8F9FA] text-[#1F1F1F] text-sm font-medium shadow-xs transition-colors shrink-0 disabled:opacity-60"
          >
            <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>Sign in with Google</span>
          </button>
        )}
      </div>

      {/* Step 2: Spreadsheet Setup / Active Backup Control */}
      <div className="bg-white rounded-2xl border border-[#075B43]/15 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#172D25]">
              2. Linked Google Spreadsheet & Automatic Sync
            </h2>
            <p className="text-xs text-[#172D25]/65 mt-0.5">
              Create a dedicated backup spreadsheet with one click or link an existing Google Sheet URL.
            </p>
          </div>

          {backupSettings.spreadsheetId && canConfigure && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleToggleAutoSwitch}
              className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                backupSettings.autoSyncEnabled
                  ? 'bg-[#075B43] text-white border-[#075B43]'
                  : 'bg-[#F3F7F4] text-[#172D25] border-[#075B43]/20 hover:border-[#075B43]'
              }`}
            >
              <span>
                Auto-Backup on Changes: {backupSettings.autoSyncEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
          )}
        </div>

        {backupSettings.spreadsheetId ? (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#075B43] shrink-0" />
                  <p className="font-bold text-sm text-[#172D25] truncate">
                    {backupSettings.spreadsheetTitle || 'FFA-17 Google Sheet Backup'}
                  </p>
                </div>
                <p className="text-[11px] font-mono-num text-[#172D25]/60 truncate">
                  Sheet ID: {backupSettings.spreadsheetId}
                </p>
                <p className="text-xs text-[#172D25]/75">
                  Last Sync:{' '}
                  <strong>
                    {backupSettings.lastSyncedAtIso
                      ? `${formatDhakaDateTime(backupSettings.lastSyncedAtIso)} (Asia/Dhaka)`
                      : 'Not synced yet'}
                  </strong>
                  {backupSettings.lastSyncedBy ? ` · by ${backupSettings.lastSyncedBy}` : ''}
                </p>
                {backupSettings.lastSyncCounts && (
                  <p className="text-[11px] text-[#075B43] font-medium">
                    {backupSettings.lastSyncCounts}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={backupSettings.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-xs font-semibold hover:bg-[#F3F7F4]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Google Sheet
                </a>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    clearSyncFeedback();
                    setConfirmAction({ kind: 'sync_now' });
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#15966B] disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  {isBusy ? 'Syncing...' : 'Backup All Data Now'}
                </button>
                {canConfigure && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmAction({ kind: 'unlink' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>

            {canConfigure && (
              <div className="pt-2 border-t border-[#075B43]/10">
                <p className="text-xs font-semibold text-[#172D25]/75 mb-2">
                  Switch to a different Google Sheet (optional)
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="Paste another Google Sheet URL or Spreadsheet ID..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-[#075B43]/20 text-xs"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !sheetInput.trim()}
                    onClick={() => setConfirmAction({ kind: 'link_sheet', urlOrId: sheetInput })}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-[#075B43]/25 text-[#075B43] text-xs font-semibold hover:bg-[#F3F7F4] disabled:opacity-50"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link & Sync Sheet
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/15 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#075B43]">
                <Plus className="w-4 h-4" />
                <span>Option A: Create New Backup Sheet</span>
              </div>
              <p className="text-xs text-[#172D25]/75 leading-relaxed">
                Automatically creates a new spreadsheet in your Google Sheets with 5 formatted tabs (Summary, Deposits, Payment Requests, Expenses, Members) and turns Auto-Backup ON.
              </p>
              <button
                type="button"
                disabled={isBusy || !canConfigure}
                onClick={() => {
                  clearSyncFeedback();
                  setConfirmAction({ kind: 'create_sheet' });
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#15966B] disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {isBusy ? 'Creating & Backing Up...' : 'Create & Enable Auto-Backup'}
              </button>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#075B43]/15 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#172D25]">
                <Link2 className="w-4 h-4 text-[#075B43]" />
                <span>Option B: Link Existing Google Sheet</span>
              </div>
              <p className="text-xs text-[#172D25]/75 leading-relaxed">
                Already have a Google Sheet? Paste its full link or Spreadsheet ID below. Backup tabs will be created/updated inside it automatically.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  disabled={!canConfigure}
                  value={sheetInput}
                  onChange={(e) => setSheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#075B43]/20 text-xs"
                />
                <button
                  type="button"
                  disabled={isBusy || !canConfigure || !sheetInput.trim()}
                  onClick={() => {
                    clearSyncFeedback();
                    setConfirmAction({ kind: 'link_sheet', urlOrId: sheetInput });
                  }}
                  className="px-4 py-2 rounded-xl border border-[#075B43] text-[#075B43] text-xs font-semibold hover:bg-[#F3F7F4] disabled:opacity-50"
                >
                  Link & Sync
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 3: Live Data Included in Every Google Sheets Backup */}
      <div className="bg-white rounded-2xl border border-[#075B43]/15 p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#172D25]">
          Data Included in Google Sheets Backup (5 Dedicated Tabs)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
            <p className="text-xs font-bold text-[#075B43]">1. Summary</p>
            <p className="font-mono-num text-sm font-bold text-[#172D25] mt-1">
              {formatBDT(summary.availableBalance)}
            </p>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">Official live balance & totals</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
            <p className="text-xs font-bold text-[#075B43]">2. Deposits</p>
            <p className="font-mono-num text-sm font-bold text-[#172D25] mt-1">
              {deposits.length} records
            </p>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">All member deposits & TrxIDs</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
            <p className="text-xs font-bold text-[#075B43]">3. Payment Requests</p>
            <p className="font-mono-num text-sm font-bold text-[#172D25] mt-1">
              {paymentRequests.length} records
            </p>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">Pending, approved & rejected</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
            <p className="text-xs font-bold text-[#075B43]">4. Expenses</p>
            <p className="font-mono-num text-sm font-bold text-[#172D25] mt-1">
              {expenses.length} records
            </p>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">Category & activity expenses</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
            <p className="text-xs font-bold text-[#075B43]">5. Members</p>
            <p className="font-mono-num text-sm font-bold text-[#172D25] mt-1">
              {members.length} members
            </p>
            <p className="text-[11px] text-[#172D25]/65 mt-0.5">Directory + phone, email & address</p>
          </div>
        </div>
        <p className="text-[11px] text-[#172D25]/60">
          Note: Automatic real-time backup runs whenever an authorized staff member with Google Sheets connected approves, adds, edits, or deletes any payment, expense, or member record. If you reload the browser later, simply click &quot;Sign in with Google&quot; above once to resume automatic sync.
        </p>
      </div>

      {/* Explicit Confirmation Modal for Spreadsheet Writes/Updates */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#172D25]">
                {confirmAction.kind === 'unlink'
                  ? 'Disconnect Google Sheet Link?'
                  : confirmAction.kind === 'create_sheet'
                    ? 'Create New Google Sheets Backup?'
                    : confirmAction.kind === 'enable_auto'
                      ? 'Enable Automatic Google Sheets Backup?'
                      : 'Update & Sync Google Spreadsheet?'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-1 rounded-lg hover:bg-[#F3F7F4]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm text-[#172D25]/80 space-y-2 leading-relaxed">
              {confirmAction.kind === 'unlink' ? (
                <p>
                  This will stop automatic backup from FFA-17 to{' '}
                  <strong>{backupSettings.spreadsheetTitle || backupSettings.spreadsheetId}</strong>. Your existing spreadsheet file in Google Sheets will not be deleted.
                </p>
              ) : confirmAction.kind === 'create_sheet' ? (
                <p>
                  This will create a new Google Sheet in your account and write{' '}
                  <strong>{deposits.length} deposits</strong>,{' '}
                  <strong>{paymentRequests.length} payment requests</strong>,{' '}
                  <strong>{expenses.length} expenses</strong>, and{' '}
                  <strong>{members.length} members</strong>, with Automatic Backup turned ON.
                </p>
              ) : confirmAction.kind === 'enable_auto' ? (
                <p>
                  Enabling Automatic Backup will immediately sync and automatically overwrite the 5 backup tabs (<strong>Summary, Deposits, Payment Requests, Expenses, Members</strong>) in{' '}
                  <strong>{backupSettings.spreadsheetTitle || 'your linked Google Sheet'}</strong> whenever payment, expense, or member records change.
                </p>
              ) : (
                <p>
                  This will overwrite and refresh the 5 backup tabs (<strong>Summary, Deposits, Payment Requests, Expenses, Members</strong>) in{' '}
                  <strong>
                    {confirmAction.kind === 'link_sheet'
                      ? 'the selected Google Sheet'
                      : backupSettings.spreadsheetTitle || 'your linked Google Sheet'}
                  </strong>{' '}
                  with <strong>{deposits.length} deposits</strong>,{' '}
                  <strong>{paymentRequests.length} payment requests</strong>,{' '}
                  <strong>{expenses.length} expenses</strong>, and{' '}
                  <strong>{members.length} members</strong>.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-xs font-semibold text-[#172D25] hover:bg-[#F3F7F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white ${
                  confirmAction.kind === 'unlink'
                    ? 'bg-[#E63946] hover:bg-[#c82d39]'
                    : 'bg-[#075B43] hover:bg-[#15966B]'
                }`}
              >
                {confirmAction.kind === 'unlink' ? 'Confirm Disconnect' : 'Confirm & Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
