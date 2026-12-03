import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { Download, FileSpreadsheet, ShieldCheck, Lock } from 'lucide-react';
import { useData } from '../../context/DataContext';
import {
  computeContributionMatrix,
  computeExpenseByCategory,
  computeMonthlySeries,
  computeYearlyTrends,
} from '../../lib/financialService';
import { formatBDT, formatDhakaDate, getDhakaNowParts, MONTHS_SHORT_EN } from '../../lib/formatters';
import { exportToExcel, exportToPDF } from '../../lib/exportService';

const CHART_COLORS = ['#075B43', '#15966B', '#D9B65B', '#2F7D63', '#84A98C', '#4A7C59', '#B08968'];

export const FinancialReportsPage: React.FC = () => {
  const { members, deposits, expenses, summary, associationSettings } = useData();
  const { year: currentYear } = getDhakaNowParts();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [activeTab, setActiveTab] = useState<'overview' | 'matrix' | 'ledger'>('overview');

  const yearsAvailable = useMemo(() => {
    const set = new Set<number>([currentYear, 2025, 2026]);
    deposits.forEach((d) => set.add(d.year));
    expenses.forEach((e) => {
      if (e.date) {
        const y = Number(e.date.split('-')[0]);
        if (Number.isFinite(y)) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [deposits, expenses, currentYear]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(deposits, expenses, selectedYear),
    [deposits, expenses, selectedYear]
  );

  const yearlyTrends = useMemo(() => computeYearlyTrends(deposits, expenses), [deposits, expenses]);

  const expenseCategories = useMemo(() => computeExpenseByCategory(expenses), [expenses]);

  const matrixRows = useMemo(
    () => computeContributionMatrix(members, deposits, selectedYear),
    [members, deposits, selectedYear]
  );

  const ledgerEntries = useMemo(() => {
    const depRows = deposits
      .filter((d) => d.status === 'approved' || d.status === 'reversed')
      .map((d) => ({
        id: d.depositId,
        kind: 'Deposit' as const,
        title: `${d.memberName} (${d.memberId}) — ${d.type}`,
        sub: `${MONTHS_SHORT_EN[d.month - 1]} ${d.year} · ${d.paymentMethod} · TrxID: ${d.transactionId}`,
        amount: d.amount,
        status: d.status,
        dateStr: formatDhakaDate(d.approvedAt || d.createdAt),
        attribution: `Added by: ${d.createdByName || 'Staff'} · Approved by: ${d.approvedByName || 'Admin'}`,
      }));

    const expRows = expenses
      .filter((e) => e.status === 'approved' || e.status === 'reversed')
      .map((e) => ({
        id: e.expenseId,
        kind: 'Expense' as const,
        title: e.title,
        sub: `${e.category}${e.location ? ` · ${e.location}` : ''}`,
        amount: e.amount,
        status: e.status,
        dateStr: e.date || formatDhakaDate(e.createdAt),
        attribution: `Added by: ${e.createdByName || 'Staff'} · Last modified by: ${e.updatedByName || 'Admin'}`,
      }));

    return [...depRows, ...expRows];
  }, [deposits, expenses]);

  const handleExportMatrixExcel = () => {
    exportToExcel({
      title: `Monthly Contribution Matrix (${selectedYear})`,
      fileName: `FFA17_Contribution_Matrix_${selectedYear}`,
      dateRange: `Year ${selectedYear}`,
      columns: ['Member ID', 'Member Name', ...MONTHS_SHORT_EN, `Total ${selectedYear} (BDT)`],
      rows: matrixRows.map((r) => [r.memberId, r.memberName, ...r.months, r.totalYear]),
      totalsRow: [
        'TOTAL',
        `${matrixRows.length} Members`,
        ...MONTHS_SHORT_EN.map((_, idx) =>
          matrixRows.reduce((acc, r) => acc + r.months[idx], 0)
        ),
        matrixRows.reduce((acc, r) => acc + r.totalYear, 0),
      ],
    });
  };

  const handleExportStatementPDF = () => {
    exportToPDF({
      title: `Financial Transparency Statement (${selectedYear})`,
      fileName: `FFA17_Financial_Statement_${selectedYear}`,
      dateRange: `Year ${selectedYear}`,
      columns: ['Month', 'Approved Deposits (BDT)', 'Approved Expenses (BDT)', 'Net (BDT)'],
      rows: monthlySeries.map((m) => [m.month, m.income, m.expense, m.net]),
      totalsRow: [
        'TOTAL',
        monthlySeries.reduce((a, b) => a + b.income, 0),
        monthlySeries.reduce((a, b) => a + b.expense, 0),
        monthlySeries.reduce((a, b) => a + b.net, 0),
      ],
    });
  };

  if (!associationSettings.showFinancialReportsPublic) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center bg-white rounded-2xl border border-[#075B43]/15 mt-8">
        <Lock className="w-10 h-10 text-[#075B43]/40 mx-auto mb-3" />
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          আর্থিক রিপোর্ট সাময়িকভাবে সংরক্ষিত
        </h1>
        <p className="text-sm text-[#172D25]/70 mt-2">
          অ্যাডমিন সেটিংস থেকে পাবলিক আর্থিক প্রতিবেদন পুনরায় চালু করা হলে এখানে দেখা যাবে।
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#15966B]">
            Verified Ledger · Asia/Dhaka · BDT (৳)
          </p>
          <h1 className="font-display text-3xl font-bold text-[#172D25] mt-1">
            আর্থিক স্বচ্ছতা ড্যাশবোর্ড · Financial Transparency
          </h1>
          <p className="text-sm text-[#172D25]/70 mt-1">
            Available Balance = Sum of Approved Deposits - Sum of Approved Expenses (Pending requests excluded)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3.5 py-2 rounded-xl border border-[#075B43]/20 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#075B43]"
          >
            {yearsAvailable.map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </select>
          <button
            onClick={handleExportStatementPDF}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#075B43] text-white text-sm font-medium hover:bg-[#15966B] transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
          <button
            onClick={handleExportMatrixExcel}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#075B43]/25 bg-white text-[#075B43] text-sm font-medium hover:bg-[#F3F7F4] transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Matrix (Excel)
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5">
          <p className="text-xs text-[#172D25]/60">Total Approved Deposits</p>
          <p className="font-mono-num text-2xl font-bold text-[#075B43] mt-1 tabular-nums">
            {formatBDT(summary.totalApprovedDeposits)}
          </p>
          <p className="text-xs text-[#172D25]/55 mt-2">
            This Month: {formatBDT(summary.currentMonthDeposits)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5">
          <p className="text-xs text-[#172D25]/60">Total Approved Expenses</p>
          <p className="font-mono-num text-2xl font-bold text-[#172D25] mt-1 tabular-nums">
            {formatBDT(summary.totalApprovedExpenses)}
          </p>
          <p className="text-xs text-[#172D25]/55 mt-2">
            This Month: {formatBDT(summary.currentMonthExpenses)}
          </p>
        </div>

        <div className="bg-[#075B43] rounded-2xl p-5 text-white">
          <p className="text-xs text-white/75">Current Available Balance</p>
          <p className="font-mono-num text-2xl font-bold text-[#D9B65B] mt-1 tabular-nums">
            {formatBDT(summary.availableBalance)}
          </p>
          <p className="text-xs text-white/75 mt-2 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Official Reconciled Fund
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5">
          <p className="text-xs text-[#172D25]/60">Contributing Members</p>
          <p className="font-mono-num text-2xl font-bold text-[#075B43] mt-1 tabular-nums">
            {summary.contributedMembersCount}
          </p>
          <p className="text-xs text-[#172D25]/55 mt-2">
            Verified Deposits: {summary.approvedDepositsCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#075B43]/15 rounded-xl">
        {[
          { id: 'overview', label: 'Charts & Analytics' },
          { id: 'matrix', label: 'Monthly Contribution Matrix' },
          { id: 'ledger', label: 'Transaction Ledger' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as 'overview' | 'matrix' | 'ledger')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#075B43] text-white'
                : 'text-[#172D25]/75 hover:text-[#075B43]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#075B43]/12 p-6">
            <h2 className="font-display text-lg font-bold text-[#172D25] mb-4">
              Income vs Expenditure ({selectedYear})
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val: unknown) => formatBDT(Number(val) || 0)} />
                  <Bar dataKey="income" name="Deposits" fill="#075B43" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="expense" name="Expenses" fill="#D9B65B" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#075B43]/12 p-6">
            <h2 className="font-display text-lg font-bold text-[#172D25] mb-4">
              Category-wise Expenditure
            </h2>
            {expenseCategories.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-sm text-[#172D25]/55">
                এখনো কোনো অনুমোদিত ব্যয় নেই।
              </div>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseCategories}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      label={(entry) => String(entry.name || '')}
                    >
                      {expenseCategories.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: unknown) => formatBDT(Number(val) || 0)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-12 bg-white rounded-2xl border border-[#075B43]/12 p-6">
            <h2 className="font-display text-lg font-bold text-[#172D25] mb-4">
              Yearly Financial Trends
            </h2>
            {yearlyTrends.length === 0 ? (
              <p className="text-sm text-[#172D25]/60 py-8 text-center">
                আর্থিক লেনদেন অনুমোদিত হলে বার্ষিক ট্রেন্ড চার্ট এখানে প্রদর্শিত হবে।
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={yearlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" vertical={false} />
                    <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val: unknown) => formatBDT(Number(val) || 0)} />
                    <Line type="monotone" dataKey="income" name="Deposits" stroke="#075B43" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="expense" name="Expenses" stroke="#D9B65B" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'matrix' && (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
          <div className="p-6 border-b border-[#075B43]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#172D25]">
                Monthly Contribution Matrix ({selectedYear})
              </h2>
              <p className="text-xs text-[#172D25]/65 mt-0.5">
                সদস্যদের স্বেচ্ছামূলক মাসিক অনুদান (০ বা ফাঁকা ঘর কখনোই খেলাপি নির্দেশ করে না)
              </p>
            </div>
            <button
              onClick={handleExportMatrixExcel}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F3F7F4] text-[#075B43] text-xs font-semibold hover:bg-[#e4efe8]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Download Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F3F7F4] text-[#172D25]/75">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold sticky left-0 bg-[#F3F7F4]">Member</th>
                  {MONTHS_SHORT_EN.map((m) => (
                    <th key={m} className="text-right px-3 py-3 font-semibold">
                      {m}
                    </th>
                  ))}
                  <th className="text-right px-4 py-3 font-semibold text-[#075B43]">Year Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B43]/10">
                {matrixRows.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-8 text-center text-[#172D25]/60">
                      এখনো কোনো সদস্য বা অনুমোদিত অনুদান পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  matrixRows.map((row) => (
                    <tr key={row.memberId} className="hover:bg-[#F3F7F4]/60">
                      <td className="px-4 py-3 sticky left-0 bg-white font-medium text-[#172D25] whitespace-nowrap">
                        <span className="font-mono-num text-[#075B43] mr-1.5">{row.memberId}</span>
                        {row.memberName}
                      </td>
                      {row.months.map((amt, i) => (
                        <td
                          key={i}
                          className={`px-3 py-3 text-right font-mono-num tabular-nums ${
                            amt > 0 ? 'text-[#075B43] font-semibold' : 'text-[#172D25]/35'
                          }`}
                        >
                          {amt > 0 ? amt.toLocaleString() : '—'}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-[#075B43] tabular-nums">
                        {formatBDT(row.totalYear)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
          <div className="p-6 border-b border-[#075B43]/10">
            <h2 className="font-display text-lg font-bold text-[#172D25]">
              Traceable Official Transaction Ledger
            </h2>
            <p className="text-xs text-[#172D25]/65 mt-0.5">
              প্রতিটি লেনদেনের স্বতন্ত্র আইডি এবং অডিট attribution সংরক্ষিত রয়েছে।
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
                <tr>
                  <th className="text-left px-5 py-3">Transaction ID & Details</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-5 py-3">Amount (BDT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#075B43]/10">
                {ledgerEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#172D25]/60">
                      কোনো অনুমোদিত আর্থিক লেনদেন পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  ledgerEntries.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F3F7F4]/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#172D25]">{item.title}</p>
                        <p className="text-xs text-[#172D25]/65">{item.sub}</p>
                        <p className="text-[11px] text-[#075B43]/80 mt-0.5">{item.attribution}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium">{item.kind}</td>
                      <td className="px-4 py-3.5 text-xs text-[#172D25]/70">{item.dateStr}</td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            item.status === 'reversed' ? 'text-amber-700' : 'text-[#075B43]'
                          }
                        >
                          {item.status.toUpperCase()}
                        </span>
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-mono-num font-bold tabular-nums ${
                          item.status === 'reversed'
                            ? 'line-through text-[#172D25]/40'
                            : item.kind === 'Deposit'
                              ? 'text-[#075B43]'
                              : 'text-[#172D25]'
                        }`}
                      >
                        {item.kind === 'Deposit' ? '+' : '-'} {formatBDT(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
