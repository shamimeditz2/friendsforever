import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useData } from './DataContext';
import {
  fetchMembersPrivateContactsMap,
  recordBackupSyncStatus,
  saveBackupSettings,
} from '../lib/dbService';
import {
  createBackupSpreadsheet,
  extractSpreadsheetId,
  SheetsAuthExpiredError,
  syncBackupToGoogleSheet,
} from '../lib/googleSheetsService';

export type AutoSyncState = 'idle' | 'syncing' | 'synced' | 'needs_reconnect' | 'error';

interface GoogleSheetsContextValue {
  syncState: AutoSyncState;
  syncError: string | null;
  lastRunMessage: string | null;
  clearSyncFeedback: () => void;
  createAndLinkSheet: () => Promise<void>;
  linkExistingSheet: (urlOrId: string, autoEnable?: boolean) => Promise<void>;
  unlinkSheet: () => Promise<void>;
  toggleAutoSync: (enabled: boolean) => Promise<void>;
  runBackupNow: () => Promise<void>;
}

const GoogleSheetsContext = createContext<GoogleSheetsContextValue | null>(null);

export const GoogleSheetsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    userProfile,
    role,
    isStaff,
    sheetsTokenReady,
    getSheetsAccessToken,
    connectGoogleSheets,
    clearSheetsAccessToken,
  } = useAuth();
  const {
    loading,
    members,
    deposits,
    expenses,
    paymentRequests,
    associationSettings,
    backupSettings,
    summary,
  } = useData();

  const [syncState, setSyncState] = useState<AutoSyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastRunMessage, setLastRunMessage] = useState<string | null>(null);

  const actor = useMemo(
    () => ({
      uid: user?.uid || '',
      name: userProfile?.name || user?.displayName || 'Staff',
      email: user?.email || '',
      role: (role === 'super_admin' || role === 'admin' ? role : 'moderator') as
        | 'super_admin'
        | 'admin'
        | 'moderator',
    }),
    [user?.uid, user?.displayName, user?.email, userProfile?.name, role]
  );

  // Deterministic fingerprint of financial & member ledger state
  const dataFingerprint = useMemo(() => {
    const depSig = deposits
      .map((d) => `${d.depositId}:${d.status}:${d.amountPoisha}:${d.remarks || ''}`)
      .sort()
      .join('|');
    const reqSig = paymentRequests
      .map((r) => `${r.requestId}:${r.status}:${r.amountPoisha}:${r.rejectionReason || ''}`)
      .sort()
      .join('|');
    const expSig = expenses
      .map((e) => `${e.expenseId}:${e.status}:${e.amountPoisha}:${e.title}`)
      .sort()
      .join('|');
    const memSig = members
      .map(
        (m) =>
          `${m.memberId}:${m.name}:${m.fatherName || ''}:${m.status}:${m.profession}:${m.bloodGroup || ''}:${m.schoolName}`
      )
      .sort()
      .join('|');
    return `${summary.totalApprovedDepositsPoisha}_${summary.totalApprovedExpensesPoisha}::${depSig}::${reqSig}::${expSig}::${memSig}`;
  }, [deposits, paymentRequests, expenses, members, summary]);

  const syncedFingerprintRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  const executeSync = useCallback(
    async (targetSpreadsheetId: string, tokenOverride?: string | null) => {
      if (inFlightRef.current) return;
      const token = tokenOverride || getSheetsAccessToken();
      if (!token) {
        setSyncState('needs_reconnect');
        setSyncError('Please connect your Google account to sync with Google Sheets.');
        return;
      }

      inFlightRef.current = true;
      setSyncState('syncing');
      setSyncError(null);

      try {
        const memberIds = members.map((m) => m.memberId);
        const privateContacts = await fetchMembersPrivateContactsMap(memberIds);

        const result = await syncBackupToGoogleSheet(token, targetSpreadsheetId, {
          associationName: associationSettings.name,
          actorName: actor.name,
          summary,
          deposits,
          paymentRequests,
          expenses,
          members,
          privateContacts,
        });

        await recordBackupSyncStatus(actor.uid, actor.name, result.syncedAtIso, result.countsSummary);
        syncedFingerprintRef.current = dataFingerprint;
        setSyncState('synced');
        setLastRunMessage(`Backed up cleanly (${result.countsSummary})`);
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          clearSheetsAccessToken();
          setSyncState('needs_reconnect');
          setSyncError(err.message);
        } else {
          setSyncState('error');
          setSyncError(err instanceof Error ? err.message : 'Google Sheets backup failed.');
        }
        throw err;
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      actor.name,
      actor.uid,
      associationSettings.name,
      clearSheetsAccessToken,
      dataFingerprint,
      deposits,
      expenses,
      getSheetsAccessToken,
      members,
      paymentRequests,
      summary,
    ]
  );

  // Automatic background sync whenever financial or member records change while Auto-Sync is enabled
  useEffect(() => {
    if (!isStaff || loading) return;
    if (!backupSettings.autoSyncEnabled || !backupSettings.spreadsheetId) return;

    if (syncedFingerprintRef.current === null) {
      // Establish baseline on first hydration so opening the dashboard never overwrites silently
      syncedFingerprintRef.current = dataFingerprint;
      return;
    }

    if (syncedFingerprintRef.current === dataFingerprint) return;

    const token = getSheetsAccessToken();
    if (!token || !sheetsTokenReady) {
      setSyncState('needs_reconnect');
      return;
    }

    const timer = window.setTimeout(() => {
      executeSync(backupSettings.spreadsheetId, token).catch(() => {
        // Error state already captured in executeSync
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    backupSettings.autoSyncEnabled,
    backupSettings.spreadsheetId,
    dataFingerprint,
    executeSync,
    getSheetsAccessToken,
    isStaff,
    loading,
    sheetsTokenReady,
  ]);

  const ensureToken = useCallback(async (): Promise<string> => {
    const existing = getSheetsAccessToken();
    if (existing) return existing;
    const fresh = await connectGoogleSheets();
    if (!fresh) {
      throw new Error('Google Sheets connection cancelled.');
    }
    return fresh;
  }, [connectGoogleSheets, getSheetsAccessToken]);

  const createAndLinkSheet = useCallback(async () => {
    setSyncError(null);
    setLastRunMessage(null);
    const token = await ensureToken();
    setSyncState('syncing');

    try {
      const created = await createBackupSpreadsheet(token, associationSettings.name);
      await saveBackupSettings(actor, backupSettings, {
        spreadsheetId: created.spreadsheetId,
        spreadsheetUrl: created.spreadsheetUrl,
        spreadsheetTitle: created.spreadsheetTitle,
        autoSyncEnabled: true,
      });
      await executeSync(created.spreadsheetId, token);
      setLastRunMessage(`Created "${created.spreadsheetTitle}" and completed initial backup.`);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        clearSheetsAccessToken();
        setSyncState('needs_reconnect');
      } else {
        setSyncState('error');
      }
      const msg = err instanceof Error ? err.message : 'Failed to create Google Sheet.';
      setSyncError(msg);
      throw err;
    }
  }, [actor, associationSettings.name, backupSettings, clearSheetsAccessToken, ensureToken, executeSync]);

  const linkExistingSheet = useCallback(
    async (urlOrId: string, autoEnable = true) => {
      const extracted = extractSpreadsheetId(urlOrId);
      if (!extracted) {
        const msg = 'Please enter a valid Google Sheet link or Spreadsheet ID.';
        setSyncError(msg);
        throw new Error(msg);
      }

      setSyncError(null);
      setLastRunMessage(null);
      const token = await ensureToken();
      setSyncState('syncing');

      try {
        const memberIds = members.map((m) => m.memberId);
        const privateContacts = await fetchMembersPrivateContactsMap(memberIds);
        const result = await syncBackupToGoogleSheet(token, extracted, {
          associationName: associationSettings.name,
          actorName: actor.name,
          summary,
          deposits,
          paymentRequests,
          expenses,
          members,
          privateContacts,
        });

        await saveBackupSettings(actor, backupSettings, {
          spreadsheetId: result.spreadsheetId,
          spreadsheetUrl: result.spreadsheetUrl,
          spreadsheetTitle: result.spreadsheetTitle,
          autoSyncEnabled: autoEnable,
          lastSyncedAtIso: result.syncedAtIso,
          lastSyncedBy: actor.name,
          lastSyncCounts: result.countsSummary,
        });

        syncedFingerprintRef.current = dataFingerprint;
        setSyncState('synced');
        setLastRunMessage(`Linked & synced "${result.spreadsheetTitle}" (${result.countsSummary}).`);
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          clearSheetsAccessToken();
          setSyncState('needs_reconnect');
        } else {
          setSyncState('error');
        }
        const msg = err instanceof Error ? err.message : 'Failed to sync with the specified Google Sheet.';
        setSyncError(msg);
        throw err;
      }
    },
    [
      actor,
      associationSettings.name,
      backupSettings,
      clearSheetsAccessToken,
      dataFingerprint,
      deposits,
      ensureToken,
      expenses,
      members,
      paymentRequests,
      summary,
    ]
  );

  const unlinkSheet = useCallback(async () => {
    setSyncError(null);
    await saveBackupSettings(actor, backupSettings, {
      spreadsheetId: '',
      spreadsheetUrl: '',
      spreadsheetTitle: '',
      autoSyncEnabled: false,
    });
    syncedFingerprintRef.current = null;
    setSyncState('idle');
    setLastRunMessage('Google Sheet link disconnected from FFA-17.');
  }, [actor, backupSettings]);

  const toggleAutoSync = useCallback(
    async (enabled: boolean) => {
      setSyncError(null);
      await saveBackupSettings(actor, backupSettings, {
        spreadsheetId: backupSettings.spreadsheetId,
        spreadsheetUrl: backupSettings.spreadsheetUrl,
        spreadsheetTitle: backupSettings.spreadsheetTitle,
        autoSyncEnabled: enabled,
      });
      if (enabled && backupSettings.spreadsheetId) {
        const token = await ensureToken();
        await executeSync(backupSettings.spreadsheetId, token);
      } else {
        setLastRunMessage(enabled ? 'Automatic backup enabled.' : 'Automatic backup paused.');
      }
    },
    [actor, backupSettings, ensureToken, executeSync]
  );

  const runBackupNow = useCallback(async () => {
    if (!backupSettings.spreadsheetId) {
      throw new Error('No Google Sheet linked yet.');
    }
    setSyncError(null);
    const token = await ensureToken();
    await executeSync(backupSettings.spreadsheetId, token);
  }, [backupSettings.spreadsheetId, ensureToken, executeSync]);

  return (
    <GoogleSheetsContext.Provider
      value={{
        syncState,
        syncError,
        lastRunMessage,
        clearSyncFeedback: () => {
          setSyncError(null);
          setLastRunMessage(null);
        },
        createAndLinkSheet,
        linkExistingSheet,
        unlinkSheet,
        toggleAutoSync,
        runBackupNow,
      }}
    >
      {children}
    </GoogleSheetsContext.Provider>
  );
};

export function useGoogleSheets(): GoogleSheetsContextValue {
  const ctx = useContext(GoogleSheetsContext);
  if (!ctx) throw new Error('useGoogleSheets must be used within GoogleSheetsProvider');
  return ctx;
}
