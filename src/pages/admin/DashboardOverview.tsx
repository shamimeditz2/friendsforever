import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { formatBDT, formatDhakaDateTime, getDhakaNowParts, MONTHS_SHORT_EN } from '../../lib/formatters';
import { computeMonthlySeries } from '../../lib/financialService';

export type AdminTab =
  | 'dashboard'
  | 'members'
  | 'deposits'
  | 'expenses'
  | 'paymentRequests'
  | 'activities'
  | 'gallery'
  | 'events'
  | 'notices'
  | 'admins'
  | 'moderators'
  | 'reports'
  | 'googleSheets'
  | 'driveStorage'
  | 'auditLogs'
  | 'settings';

export const DashboardOverview: React.FC<{ onSelectTab: (t: AdminTab) => void }> = ({
  onSelectTab,
}) => {
  const { isAdmin, isModerator, user } = useAuth();
  const {
    members,
    deposits,
    expenses,
    paymentRequests,
    activities,
    auditLogs,
    summary,
    pendingPaymentCount,
  } = useData();

  const { year: curYear } = getDhakaNowParts();
  const monthlySeries = useMemo(
    () => computeMonthlySeries(deposits, expenses, curYear),
    [deposits, expenses, curYear]
  );

  const recentDeposits = useMemo(() => deposits.slice(0, 5), [deposits]);
  const recentExpenses = useMemo(() => expenses.slice(0, 5), [expenses]);
  const myRecentActions = useMemo(() => {
    if (!user?.uid) return [];
    return [
      ...deposits.filter((d) => d.createdBy === user.uid).map((d) => ({
        id: d.depositId,
        label: `Deposit ${d.memberName} (${formatBDT(d.amount)})`,
        time: formatDhakaDateTime(d.createdAt),
      })),
      ...expenses.filter((e) => e.createdBy === user.uid).map((e) => ({
        id: e.expenseId,
        label: `Expense ${e.title} (${formatBDT(e.amount)})`,
        time: formatDhakaDateTime(e.createdAt),
      })),
    ].slice(0, 6);
  }, [deposits, expenses, user?.uid]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172D25]">
          {isModerator ? 'Moderator Operations Dashboard' : 'Executive Financial & Welfare Dashboard'}
        </h1>
        <p className="text-xs text-[#172D25]/65 mt-0.5">
          Real-time reconciled data · Currency: BDT (৳) · Timezone: Asia/Dhaka
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#075B43] text-white rounded-2xl p-5">
          <p className="text-xs text-white/75">Total Available Balance</p>
          <p className="font-mono-num text-2xl font-bold text-[#D9B65B] mt-1 tabular-nums">
            {formatBDT(summary.availableBalance)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5">
          <p className="text-xs text-[#172D25]/60">Approved Deposits</p>
          <p className="font-mono-num text-2xl font-bold text-[#075B43] mt-1 tabular-nums">
            {formatBDT(summary.totalApprovedDeposits)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-5">
          <p className="text-xs text-[#172D25]/60">Approved Expenses</p>
          <p className="font-mono-num text-2xl font-bold text-[#172D25] mt-1 tabular-nums">
            {formatBDT(summary.totalApprovedExpenses)}
          </p>
        </div>
        <div
          onClick={() => onSelectTab('paymentRequests')}
          className="cursor-pointer bg-white rounded-2xl border border-[#075B43]/12 p-5 hover:border-[#075B43]/40 transition-colors"
        >
          <p className="text-xs text-[#172D25]/60">Pending Payments</p>
          <p className="font-mono-num text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {pendingPaymentCount}
          </p>
          <p className="text-[11px] text-[#075B43] mt-1">Review Queue →</p>
        </div>
        <div
          onClick={() => onSelectTab('members')}
          className="cursor-pointer bg-white rounded-2xl border border-[#075B43]/12 p-5 hover:border-[#075B43]/40 transition-colors"
        >
          <p className="text-xs text-[#172D25]/60">Total Members</p>
          <p className="font-mono-num text-2xl font-bold text-[#075B43] mt-1 tabular-nums">
            {members.length}
          </p>
          <p className="text-[11px] text-[#172D25]/55 mt-1">
            Activities: {activities.length}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#075B43]/12 p-6">
          <h2 className="font-display text-base font-bold text-[#172D25] mb-4">
            Monthly Collection & Expenditure ({curYear})
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(val: unknown) => formatBDT(Number(val) || 0)} />
                <Bar dataKey="income" name="Deposits" fill="#075B43" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expenses" fill="#D9B65B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Pending Requests Quick Queue */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#075B43]/12 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-[#172D25]">
                Pending Verification Queue
              </h2>
              <button
                onClick={() => onSelectTab('paymentRequests')}
                className="text-xs font-semibold text-[#075B43]"
              >
                View All →
              </button>
            </div>
            {pendingPaymentCount === 0 ? (
              <p className="text-sm text-[#172D25]/60 py-8 text-center">
                No pending payment requests right now.
              </p>
            ) : (
              <div className="space-y-3">
                {paymentRequests
                  .filter((r) => r.status === 'pending')
                  .slice(0, 4)
                  .map((r) => (
                    <div
                      key={r.requestId}
                      onClick={() => onSelectTab('paymentRequests')}
                      className="cursor-pointer p-3 rounded-xl bg-[#F3F7F4] hover:bg-[#e7f0ea] flex items-center justify-between"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#172D25]">{r.memberName}</p>
                        <p className="text-xs text-[#172D25]/65">
                          {r.paymentMethod} · TrxID: {r.transactionId}
                        </p>
                      </div>
                      <span className="font-mono-num text-sm font-bold text-[#075B43]">
                        {formatBDT(r.amount)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions & Audit / Moderator Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#172D25]">Recent Deposits</h2>
            <button onClick={() => onSelectTab('deposits')} className="text-xs font-semibold text-[#075B43]">
              Manage →
            </button>
          </div>
          {recentDeposits.length === 0 ? (
            <p className="text-sm text-[#172D25]/60">No approved deposits recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#075B43]/10">
              {recentDeposits.map((d) => (
                <div key={d.depositId} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#172D25]">
                      {d.memberName} · {MONTHS_SHORT_EN[d.month - 1]} {d.year}
                    </p>
                    <p className="text-[11px] text-[#172D25]/60">
                      Added by: {d.createdByName} · {d.paymentMethod}
                    </p>
                  </div>
                  <span className="font-mono-num font-bold text-[#075B43]">{formatBDT(d.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#075B43]/12 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#172D25]">
              {isAdmin ? 'Recent Audit Activities' : 'Your Recent Contributions & Expenses'}
            </h2>
            {isAdmin && (
              <button onClick={() => onSelectTab('auditLogs')} className="text-xs font-semibold text-[#075B43]">
                Full Audit Log →
              </button>
            )}
          </div>
          {isAdmin ? (
            auditLogs.length === 0 ? (
              <p className="text-sm text-[#172D25]/60">No audit entries yet.</p>
            ) : (
              <div className="divide-y divide-[#075B43]/10">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.logId} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#075B43]">{log.action}</span>
                      <span className="text-[#172D25]/55">{formatDhakaDateTime(log.timestamp)}</span>
                    </div>
                    <p className="text-[#172D25]/75 mt-0.5">
                      {log.userName} ({log.role}) · {log.module}/{log.recordId}
                    </p>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {myRecentActions.length === 0 ? (
                <p className="text-sm text-[#172D25]/60">
                  Your personal submitted deposits and expenses will appear here.
                </p>
              ) : (
                myRecentActions.map((a) => (
                  <div key={a.id} className="flex justify-between text-xs py-2 border-b border-[#075B43]/10">
                    <span className="font-medium text-[#172D25]">{a.label}</span>
                    <span className="text-[#172D25]/60">{a.time}</span>
                  </div>
                ))
              )}
              <div className="pt-2">
                <p className="text-xs font-semibold text-[#172D25]">Recent Approved Expenses</p>
                {recentExpenses.slice(0, 3).map((e) => (
                  <div key={e.expenseId} className="flex justify-between text-xs mt-1.5 text-[#172D25]/75">
                    <span>{e.title}</span>
                    <span className="font-mono-num font-semibold">{formatBDT(e.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
