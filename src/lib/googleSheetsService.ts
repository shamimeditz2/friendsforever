import {
  Deposit,
  Expense,
  MemberPrivateContact,
  MemberPublic,
  PaymentRequest,
} from '../types/ffa';
import { FinancialSummary } from './financialService';
import { formatDhakaDateTime, MONTHS_SHORT_EN } from './formatters';

export const BACKUP_SHEET_TABS = [
  'Summary',
  'Deposits',
  'Payment Requests',
  'Expenses',
  'Members',
] as const;

export interface BackupSyncPayload {
  associationName: string;
  actorName: string;
  summary: FinancialSummary;
  deposits: Deposit[];
  paymentRequests: PaymentRequest[];
  expenses: Expense[];
  members: MemberPublic[];
  privateContacts: Record<string, MemberPrivateContact>;
}

export interface BackupSyncResult {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  syncedAtIso: string;
  countsSummary: string;
}

export class SheetsAuthExpiredError extends Error {
  constructor(message = 'Google Sheets session expired. Please reconnect with Google.') {
    super(message);
    this.name = 'SheetsAuthExpiredError';
  }
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1].slice(0, 150);
  }
  const cleanId = trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleanId.length >= 15 ? cleanId.slice(0, 150) : '';
}

async function sheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new SheetsAuthExpiredError();
  }

  if (!res.ok) {
    let errText = `Google Sheets request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error?.message) {
        errText = body.error.message;
      }
    } catch {
      // Ignore parse error
    }
    throw new Error(errText);
  }

  return (await res.json()) as T;
}

export async function createBackupSpreadsheet(
  accessToken: string,
  associationName: string
): Promise<{ spreadsheetId: string; spreadsheetTitle: string; spreadsheetUrl: string }> {
  const nowStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const title = `${associationName || 'FFA-17'} - Complete Backup (${nowStr})`.slice(0, 140);

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
        locale: 'en_US',
        timeZone: 'Asia/Dhaka',
      },
      sheets: BACKUP_SHEET_TABS.map((tabName) => ({
        properties: {
          title: tabName,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
  };
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: {
    properties?: {
      sheetId?: number;
      title?: string;
    };
  }[];
}

export async function syncBackupToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  payload: BackupSyncPayload
): Promise<BackupSyncResult> {
  const cleanId = extractSpreadsheetId(spreadsheetId) || spreadsheetId.trim();
  if (!cleanId) {
    throw new Error('Valid Google Spreadsheet ID is required.');
  }

  // 1. Inspect existing tabs dynamically (never assume default tab names)
  const meta = await sheetsFetch<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  const existingSheets = meta.sheets || [];
  const existingMap = new Map<string, number>();
  existingSheets.forEach((s) => {
    if (s.properties?.title && typeof s.properties.sheetId === 'number') {
      existingMap.set(s.properties.title, s.properties.sheetId);
    }
  });

  const missingTabs = BACKUP_SHEET_TABS.filter((tab) => !existingMap.has(tab));
  if (missingTabs.length > 0) {
    const addedResp = await sheetsFetch<{
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((tab) => ({
            addSheet: {
              properties: {
                title: tab,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );

    addedResp.replies?.forEach((r) => {
      const p = r.addSheet?.properties;
      if (p?.title && typeof p.sheetId === 'number') {
        existingMap.set(p.title, p.sheetId);
      }
    });
  }

  // 2. Clear backup tab ranges so deleted/reversed records don't leave stale rows
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: BACKUP_SHEET_TABS.map((t) => `'${t}'!A:Z`),
      }),
    }
  );

  // 3. Build tabular rows for all 5 tabs
  const syncedAtIso = new Date().toISOString();
  const syncedAtDhaka = formatDhakaDateTime(syncedAtIso);

  const memberTotals = new Map<string, number>();
  payload.deposits.forEach((d) => {
    if (d.status === 'approved' && !d.isReversal) {
      memberTotals.set(d.memberId, (memberTotals.get(d.memberId) || 0) + d.amount);
    }
  });

  const summaryRows: (string | number)[][] = [
    ['Metric', 'Value', 'Notes'],
    ['Association Name', payload.associationName || 'Friends Forever Association (FFA-17)', 'SSC Batch 2017'],
    ['Total Approved Deposits (BDT)', payload.summary.totalApprovedDeposits, `${payload.summary.approvedDepositsCount} approved entries`],
    ['Total Approved Expenses (BDT)', payload.summary.totalApprovedExpenses, `${payload.summary.approvedExpensesCount} approved expenses`],
    ['Official Available Balance (BDT)', payload.summary.availableBalance, 'Approved Deposits - Approved Expenses'],
    ['Total Members', payload.members.length, `${payload.members.filter((m) => m.status === 'active').length} active`],
    ['Total Deposits Rows', payload.deposits.length, 'Includes approved & reversed records'],
    ['Total Payment Requests', payload.paymentRequests.length, `${payload.paymentRequests.filter((p) => p.status === 'pending').length} pending`],
    ['Total Expense Rows', payload.expenses.length, 'All recorded expenses'],
    ['Last Backup (Asia/Dhaka)', syncedAtDhaka, `Synced by ${payload.actorName}`],
  ];

  const depositRows: (string | number)[][] = [
    [
      'Deposit ID',
      'Member ID',
      'Member Name',
      'Amount (BDT)',
      'Month',
      'Year',
      'Type',
      'Method',
      'Transaction ID',
      'Status',
      'Payment Request ID',
      'Remarks',
      'Created By',
      'Approved By',
      'Approved At (Dhaka)',
    ],
    ...payload.deposits.map((d) => [
      d.depositId,
      d.memberId,
      d.memberName,
      d.amount,
      MONTHS_SHORT_EN[(d.month || 1) - 1] || String(d.month),
      d.year,
      d.type,
      d.paymentMethod,
      d.transactionId,
      d.status.toUpperCase(),
      d.paymentRequestId || '',
      d.remarks || '',
      d.createdByName || '',
      d.approvedByName || '',
      formatDhakaDateTime(d.approvedAt || d.createdAt),
    ]),
  ];

  const paymentRequestRows: (string | number)[][] = [
    [
      'Request ID',
      'Reference Code',
      'Member ID',
      'Member Name',
      'Amount (BDT)',
      'Month',
      'Year',
      'Contribution Type',
      'Method',
      'Transaction ID',
      'Payment Date',
      'Status',
      'Remarks',
      'Reviewed By',
      'Rejection Reason',
      'Submitted At (Dhaka)',
    ],
    ...payload.paymentRequests.map((r) => [
      r.requestId,
      r.referenceCode,
      r.memberId,
      r.memberName,
      r.amount,
      MONTHS_SHORT_EN[(r.month || 1) - 1] || String(r.month),
      r.year,
      r.contributionType,
      r.paymentMethod,
      r.transactionId,
      r.paymentDate,
      r.status.toUpperCase(),
      r.remarks || '',
      r.reviewedByName || '',
      r.rejectionReason || '',
      formatDhakaDateTime(r.submittedAt),
    ]),
  ];

  const expenseRows: (string | number)[][] = [
    [
      'Expense ID',
      'Date',
      'Title',
      'Category',
      'Amount (BDT)',
      'Status',
      'Linked Activity',
      'Location',
      'Beneficiary Details',
      'Description',
      'Created By',
      'Approved By',
      'Updated At (Dhaka)',
    ],
    ...payload.expenses.map((e) => [
      e.expenseId,
      e.date,
      e.title,
      e.category,
      e.amount,
      e.status.toUpperCase(),
      e.activityTitle || '',
      e.location || '',
      e.beneficiaryDetails || '',
      e.description || '',
      e.createdByName || '',
      e.approvedByName || '',
      formatDhakaDateTime(e.updatedAt || e.createdAt),
    ]),
  ];

  const memberRows: (string | number)[][] = [
    [
      'Member ID',
      'Name',
      'Father Name',
      'Batch',
      'School / College',
      'Profession',
      'Blood Group',
      'Phone',
      'Email',
      'Address',
      'Public Directory',
      'Contact Public',
      'Status',
      'Joined Date',
      'Total Approved Contribution (BDT)',
    ],
    ...payload.members.map((m) => {
      const priv = payload.privateContacts[m.memberId];
      return [
        m.memberId,
        m.name,
        m.fatherName || '',
        m.batch,
        m.schoolName,
        m.profession,
        m.bloodGroup || '',
        priv?.phone || m.publicPhone || '',
        priv?.email || m.publicEmail || '',
        priv?.address || '',
        m.publicVisibility ? 'Yes' : 'No',
        m.contactPublic ? 'Yes' : 'No',
        m.status.toUpperCase(),
        m.joinedAt,
        memberTotals.get(m.memberId) || 0,
      ];
    }),
  ];

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Summary'!A1", values: summaryRows },
          { range: "'Deposits'!A1", values: depositRows },
          { range: "'Payment Requests'!A1", values: paymentRequestRows },
          { range: "'Expenses'!A1", values: expenseRows },
          { range: "'Members'!A1", values: memberRows },
        ],
      }),
    }
  );

  // 4. Apply clean emerald header styling to row 1 of all 5 backup tabs
  const formatRequests = BACKUP_SHEET_TABS.map((tab) => existingMap.get(tab))
    .filter((id): id is number => typeof id === 'number')
    .map((sheetId) => ({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.027, green: 0.357, blue: 0.263 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
            },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    }));

  if (formatRequests.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
      }
    ).catch(() => {
      // Styling is non-critical if spreadsheet values already succeeded
    });
  }

  const countsSummary = `Deposits: ${payload.deposits.length}, Requests: ${payload.paymentRequests.length}, Expenses: ${payload.expenses.length}, Members: ${payload.members.length}`;

  return {
    spreadsheetId: cleanId,
    spreadsheetTitle: meta.properties?.title || 'FFA-17 Google Sheet Backup',
    spreadsheetUrl:
      meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${cleanId}/edit`,
    syncedAtIso,
    countsSummary,
  };
}
