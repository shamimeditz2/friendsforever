import React, { useEffect, useMemo, useState } from 'react';
import { CloudUpload, Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { MemberPrivateContact } from '../../types/ffa';
import { fetchMembersPrivateContactsMap } from '../../lib/dbService';
import {
  computeContributionMatrix,
  computeExpenseByCategory,
  computeMonthlySeries,
} from '../../lib/financialService';
import { exportToCSV, exportToExcel, exportToPDF, ReportExportOptions } from '../../lib/exportService';
import { formatBDT, formatDhakaDateTime, getDhakaNowParts, MONTHS_SHORT_EN } from '../../lib/formatters';

type ReportKind =
  | 'all_members'
  | 'monthly_contributions'
  | 'member_contributions'
  | 'expense_reports'
  | 'category_expenses'
  | 'annual_statement'
  | 'current_balance'
  | 'pending_payments'
  | 'activity_expenses'
  | 'audit_history';

const REPORT_LIST: { id: ReportKind; label: string }[] = [
  { id: 'all_members', label: '1. All Members' },
  { id: 'monthly_contributions', label: '2. Monthly Contributions' },
  { id: 'member_contributions', label: '3. Member-wise Contributions' },
  { id: 'expense_reports', label: '4. Expense Reports' },
  { id: 'category_expenses', label: '5. Category-wise Expenses' },
  { id: 'annual_statement', label: '6. Annual Financial Statements' },
  { id: 'current_balance', label: '7. Current Balance' },
  { id: 'pending_payments', label: '8. Pending Payments' },
  { id: 'activity_expenses', label: '9. Activity Expenses' },
  { id: 'audit_history', label: '10. Audit History' },
];

export const ReportsCenter: React.FC<{ onOpenGoogleSheets?: () => void }> = ({
  onOpenGoogleSheets,
}) => {
  const { members, deposits, expenses, paymentRequests, activities, auditLogs, summary, backupSettings } =
    useData();
  const { year: curYear } = getDhakaNowParts();

  const [reportKind, setReportKind] = useState<ReportKind>('annual_statement');
  const [selectedYear, setSelectedYear] = useState(curYear);
  const [privateContacts, setPrivateContacts] = useState<Record<string, MemberPrivateContact>>({});

  const memberIdsKey = useMemo(() => members.map((m) => m.memberId).join(','), [members]);

  useEffect(() => {
    if (reportKind !== 'all_members' || members.length === 0) return;
    let cancelled = false;
    fetchMembersPrivateContactsMap(members.map((m) => m.memberId))
      .then((map) => {
        if (!cancelled) setPrivateContacts(map);
      })
      .catch(() => {
        // Fallback silently to publicPhone / phoneHint
      });
    return () => {
      cancelled = true;
    };
  }, [reportKind, memberIdsKey, members]);

  const reportData: ReportExportOptions = useMemo(() => {
    switch (reportKind) {
      case 'all_members':
        return {
          title: 'All Members Directory Report',
          fileName: `FFA17_Members_${selectedYear}`,
          dateRange: 'Current Registry',
          columns: ['Member ID', 'Name', 'Father Name', 'Batch', 'Mobile Number', 'Profession', 'Blood Group', 'Joined', 'Status'],
          rows: members.map((m) => [
            m.memberId,
            m.name,
            m.fatherName || '—',
            m.batch,
            privateContacts[m.memberId]?.phone || m.publicPhone || m.phoneHint || '—',
            m.profession,
            m.bloodGroup || '—',
            m.joinedAt,
            m.status.toUpperCase(),
          ]),
          totalsRow: ['TOTAL', `${members.length} Members`, '', '', '', '', '', '', ''],
        };

      case 'monthly_contributions': {
        const series = computeMonthlySeries(deposits, expenses, selectedYear);
        return {
          title: `Monthly Contributions Summary (${selectedYear})`,
          fileName: `FFA17_Monthly_Contributions_${selectedYear}`,
          dateRange: `Jan - Dec ${selectedYear}`,
          columns: ['Month', 'Approved Deposits (BDT)'],
          rows: series.map((s) => [s.month, s.income]),
          totalsRow: ['TOTAL', series.reduce((a, b) => a + b.income, 0)],
        };
      }

      case 'member_contributions': {
        const matrix = computeContributionMatrix(members, deposits, selectedYear);
        return {
          title: `Member-wise Contributions (${selectedYear})`,
          fileName: `FFA17_Member_Contributions_${selectedYear}`,
          dateRange: `Year ${selectedYear}`,
          columns: ['Member ID', 'Member Name', ...MONTHS_SHORT_EN, `Year Total (${selectedYear})`, 'All Time (BDT)'],
          rows: matrix.map((r) => [r.memberId, r.memberName, ...r.months, r.totalYear, r.totalAllTime]),
          totalsRow: [
            'TOTAL',
            `${matrix.length} Members`,
            ...MONTHS_SHORT_EN.map((_, i) => matrix.reduce((a, r) => a + r.months[i], 0)),
            matrix.reduce((a, r) => a + r.totalYear, 0),
            matrix.reduce((a, r) => a + r.totalAllTime, 0),
          ],
        };
      }

      case 'expense_reports': {
        const approved = expenses.filter((e) => e.status === 'approved' && !e.isReversal);
        return {
          title: 'Approved Expense Report',
          fileName: `FFA17_Expenses_${selectedYear}`,
          dateRange: 'All Approved Expenses',
          columns: ['Expense ID', 'Date', 'Title', 'Category', 'Activity', 'Added By', 'Amount (BDT)'],
          rows: approved.map((e) => [
            e.expenseId,
            e.date,
            e.title,
            e.category,
            e.activityTitle || '—',
            e.createdByName,
            e.amount,
          ]),
          totalsRow: ['TOTAL', '', `${approved.length} Expenses`, '', '', '', summary.totalApprovedExpenses],
        };
      }

      case 'category_expenses': {
        const cats = computeExpenseByCategory(expenses);
        return {
          title: 'Category-wise Expenditure Report',
          fileName: `FFA17_Category_Expenses_${selectedYear}`,
          dateRange: 'All Approved Expenses',
          columns: ['Category', 'Transaction Count', 'Total Amount (BDT)'],
          rows: cats.map((c) => [c.category, c.count, c.amount]),
          totalsRow: ['TOTAL', cats.reduce((a, c) => a + c.count, 0), summary.totalApprovedExpenses],
        };
      }

      case 'annual_statement': {
        const series = computeMonthlySeries(deposits, expenses, selectedYear);
        return {
          title: `Annual Financial Statement (${selectedYear})`,
          fileName: `FFA17_Annual_Statement_${selectedYear}`,
          dateRange: `Jan - Dec ${selectedYear}`,
          columns: ['Month', 'Approved Deposits (BDT)', 'Approved Expenses (BDT)', 'Net Surplus (BDT)'],
          rows: series.map((s) => [s.month, s.income, s.expense, s.net]),
          totalsRow: [
            'TOTAL',
            series.reduce((a, b) => a + b.income, 0),
            series.reduce((a, b) => a + b.expense, 0),
            series.reduce((a, b) => a + b.net, 0),
          ],
        };
      }

      case 'current_balance':
        return {
          title: 'Official Current Balance Reconciliation',
          fileName: 'FFA17_Current_Balance',
          dateRange: 'As of Today (Asia/Dhaka)',
          columns: ['Account Metric', 'Count', 'Amount (BDT)'],
          rows: [
            ['Sum of Approved Deposits', summary.approvedDepositsCount, summary.totalApprovedDeposits],
            ['Sum of Approved Expenses', summary.approvedExpensesCount, summary.totalApprovedExpenses],
            ['Official Available Balance', '-', summary.availableBalance],
          ],
        };

      case 'pending_payments': {
        const pending = paymentRequests.filter((r) => r.status === 'pending');
        return {
          title: 'Pending Payment Requests Report',
          fileName: 'FFA17_Pending_Payments',
          dateRange: 'Awaiting Verification',
          columns: ['Ref Code', 'Member', 'Method', 'TrxID', 'Period', 'Amount (BDT)'],
          rows: pending.map((r) => [
            r.referenceCode,
            `${r.memberName} (${r.memberId})`,
            r.paymentMethod,
            r.transactionId,
            `${MONTHS_SHORT_EN[r.month - 1]} ${r.year}`,
            r.amount,
          ]),
          totalsRow: [
            'TOTAL PENDING',
            `${pending.length} Requests`,
            '',
            '',
            '',
            pending.reduce((a, r) => a + r.amount, 0),
          ],
        };
      }

      case 'activity_expenses':
        return {
          title: 'Social Activity Expenditure Report',
          fileName: 'FFA17_Activity_Expenses',
          dateRange: 'All Activities',
          columns: ['Activity ID', 'Title', 'Category', 'Date', 'Location', 'Beneficiaries', 'Expenditure (BDT)'],
          rows: activities.map((a) => [
            a.activityId,
            a.title,
            a.category,
            a.date,
            a.location,
            a.beneficiaries,
            a.totalExpenditure,
          ]),
          totalsRow: [
            'TOTAL',
            `${activities.length} Activities`,
            '',
            '',
            '',
            activities.reduce((a, b) => a + b.beneficiaries, 0),
            activities.reduce((a, b) => a + b.totalExpenditure, 0),
          ],
        };

      case 'audit_history':
        return {
          title: 'System Audit History Report',
          fileName: 'FFA17_Audit_History',
          dateRange: 'Append-Only Log',
          columns: ['Timestamp (Dhaka)', 'User', 'Role', 'Action', 'Module', 'Record ID'],
          rows: auditLogs.map((l) => [
            formatDhakaDateTime(l.timestamp),
            l.userName,
            l.role,
            l.action,
            l.module,
            l.recordId,
          ]),
        };
    }
  }, [reportKind, selectedYear, members, privateContacts, deposits, expenses, paymentRequests, activities, auditLogs, summary]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Reporting & Export Center · রিপোর্ট সেন্টার
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Every report reconciles directly with the verified Firestore ledger (BDT · Asia/Dhaka).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-[#075B43]/20 bg-white text-xs font-semibold"
          >
            {[curYear + 1, curYear, curYear - 1, curYear - 2].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </select>
          <button
            onClick={() => exportToExcel(reportData)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#075B43] text-white text-xs font-semibold hover:bg-[#15966B]"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={() => exportToCSV(reportData)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            CSV
          </button>
          <button
            onClick={() => exportToPDF(reportData)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-xs font-semibold"
          >
            <FileText className="w-4 h-4" />
            PDF
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#075B43]/25 bg-white text-[#172D25] text-xs font-semibold"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          {onOpenGoogleSheets && (
            <button
              onClick={onOpenGoogleSheets}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D9B65B] text-[#172D25] text-xs font-bold hover:bg-[#c9a54a]"
            >
              <CloudUpload className="w-4 h-4" />
              {backupSettings.autoSyncEnabled ? 'Google Sheets Auto-Backup (ON)' : 'Google Sheets Backup'}
            </button>
          )}
        </div>
      </div>

      {/* Report Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 no-print">
        {REPORT_LIST.map((r) => (
          <button
            key={r.id}
            onClick={() => setReportKind(r.id)}
            className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold transition-colors ${
              reportKind === r.id
                ? 'bg-[#075B43] text-white'
                : 'bg-white border border-[#075B43]/15 text-[#172D25]/80 hover:border-[#075B43]'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Printable Report Preview */}
      <div className="bg-white rounded-2xl border border-[#075B43]/15 overflow-hidden">
        <div className="p-6 border-b border-[#075B43]/10 bg-[#F3F7F4]">
          <p className="text-xs font-bold text-[#075B43]">
            Friends Forever Association (FFA-17) · SSC Batch 2017
          </p>
          <h2 className="font-display text-xl font-bold text-[#172D25] mt-0.5">
            {reportData.title}
          </h2>
          <p className="text-xs text-[#172D25]/65 mt-1">
            Date Range: {reportData.dateRange} · Generated: {formatDhakaDateTime(new Date())} (Asia/Dhaka) · Official Balance: {formatBDT(summary.availableBalance)}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#075B43] text-white">
              <tr>
                {reportData.columns.map((col) => (
                  <th key={col} className="text-left px-4 py-3 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.columns.length} className="px-4 py-8 text-center text-[#172D25]/60">
                    No records available for this report.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#F3F7F4]/50">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2.5 font-mono-num tabular-nums">
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
              {reportData.totalsRow && (
                <tr className="bg-[#F3F7F4] font-bold text-[#075B43]">
                  {reportData.totalsRow.map((cell, ci) => (
                    <td key={ci} className="px-4 py-3 font-mono-num tabular-nums">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
