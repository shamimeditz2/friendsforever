import { Deposit, Expense, MemberPublic } from '../types/ffa';
import { fromPoisha, getDhakaNowParts, MONTHS_SHORT_EN, toPoisha } from './formatters';

export interface FinancialSummary {
  totalApprovedDepositsPoisha: number;
  totalApprovedExpensesPoisha: number;
  availableBalancePoisha: number;
  totalApprovedDeposits: number;
  totalApprovedExpenses: number;
  availableBalance: number;
  currentMonthDeposits: number;
  currentMonthExpenses: number;
  approvedDepositsCount: number;
  approvedExpensesCount: number;
  contributedMembersCount: number;
}

export function computeFinancialSummary(deposits: Deposit[], expenses: Expense[]): FinancialSummary {
  const { year: curYear, month: curMonth } = getDhakaNowParts();

  let depositsPoisha = 0;
  let monthDepositsPoisha = 0;
  let approvedDepositsCount = 0;
  const contributedMemberIds = new Set<string>();

  for (const d of deposits) {
    if (d.status !== 'approved' || d.isReversal) continue;
    const p = Number.isInteger(d.amountPoisha) ? d.amountPoisha : toPoisha(d.amount);
    depositsPoisha += p;
    approvedDepositsCount++;
    contributedMemberIds.add(d.memberId);
    if (d.year === curYear && d.month === curMonth) {
      monthDepositsPoisha += p;
    }
  }

  let expensesPoisha = 0;
  let monthExpensesPoisha = 0;
  let approvedExpensesCount = 0;

  for (const e of expenses) {
    if (e.status !== 'approved' || e.isReversal) continue;
    const p = Number.isInteger(e.amountPoisha) ? e.amountPoisha : toPoisha(e.amount);
    expensesPoisha += p;
    approvedExpensesCount++;
    if (e.date) {
      const [ey, em] = e.date.split('-').map(Number);
      if (ey === curYear && em === curMonth) {
        monthExpensesPoisha += p;
      }
    }
  }

  const balancePoisha = depositsPoisha - expensesPoisha;

  return {
    totalApprovedDepositsPoisha: depositsPoisha,
    totalApprovedExpensesPoisha: expensesPoisha,
    availableBalancePoisha: balancePoisha,
    totalApprovedDeposits: fromPoisha(depositsPoisha),
    totalApprovedExpenses: fromPoisha(expensesPoisha),
    availableBalance: fromPoisha(balancePoisha),
    currentMonthDeposits: fromPoisha(monthDepositsPoisha),
    currentMonthExpenses: fromPoisha(monthExpensesPoisha),
    approvedDepositsCount,
    approvedExpensesCount,
    contributedMembersCount: contributedMemberIds.size,
  };
}

export interface MonthlyChartDatum {
  monthIndex: number;
  month: string;
  income: number;
  expense: number;
  net: number;
}

export function computeMonthlySeries(
  deposits: Deposit[],
  expenses: Expense[],
  year: number
): MonthlyChartDatum[] {
  const incomePoisha = new Array(12).fill(0);
  const expensePoisha = new Array(12).fill(0);

  for (const d of deposits) {
    if (d.status !== 'approved' || d.isReversal) continue;
    if (d.year === year && d.month >= 1 && d.month <= 12) {
      incomePoisha[d.month - 1] += Number.isInteger(d.amountPoisha) ? d.amountPoisha : toPoisha(d.amount);
    }
  }

  for (const e of expenses) {
    if (e.status !== 'approved' || e.isReversal || !e.date) continue;
    const [ey, em] = e.date.split('-').map(Number);
    if (ey === year && em >= 1 && em <= 12) {
      expensePoisha[em - 1] += Number.isInteger(e.amountPoisha) ? e.amountPoisha : toPoisha(e.amount);
    }
  }

  return MONTHS_SHORT_EN.map((label, idx) => {
    const inc = fromPoisha(incomePoisha[idx]);
    const exp = fromPoisha(expensePoisha[idx]);
    return {
      monthIndex: idx + 1,
      month: label,
      income: inc,
      expense: exp,
      net: fromPoisha(incomePoisha[idx] - expensePoisha[idx]),
    };
  });
}

export interface YearlyTrendDatum {
  year: string;
  income: number;
  expense: number;
}

export function computeYearlyTrends(deposits: Deposit[], expenses: Expense[]): YearlyTrendDatum[] {
  const yearsMap = new Map<number, { inc: number; exp: number }>();

  for (const d of deposits) {
    if (d.status !== 'approved' || d.isReversal) continue;
    const cur = yearsMap.get(d.year) || { inc: 0, exp: 0 };
    cur.inc += Number.isInteger(d.amountPoisha) ? d.amountPoisha : toPoisha(d.amount);
    yearsMap.set(d.year, cur);
  }

  for (const e of expenses) {
    if (e.status !== 'approved' || e.isReversal || !e.date) continue;
    const ey = Number(e.date.split('-')[0]);
    if (!Number.isFinite(ey)) continue;
    const cur = yearsMap.get(ey) || { inc: 0, exp: 0 };
    cur.exp += Number.isInteger(e.amountPoisha) ? e.amountPoisha : toPoisha(e.amount);
    yearsMap.set(ey, cur);
  }

  return Array.from(yearsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([yr, v]) => ({
      year: String(yr),
      income: fromPoisha(v.inc),
      expense: fromPoisha(v.exp),
    }));
}

export interface CategoryExpenseDatum {
  category: string;
  amount: number;
  count: number;
}

export function computeExpenseByCategory(expenses: Expense[]): CategoryExpenseDatum[] {
  const map = new Map<string, { poisha: number; count: number }>();
  for (const e of expenses) {
    if (e.status !== 'approved' || e.isReversal) continue;
    const cur = map.get(e.category) || { poisha: 0, count: 0 };
    cur.poisha += Number.isInteger(e.amountPoisha) ? e.amountPoisha : toPoisha(e.amount);
    cur.count += 1;
    map.set(e.category, cur);
  }
  return Array.from(map.entries())
    .map(([category, v]) => ({
      category,
      amount: fromPoisha(v.poisha),
      count: v.count,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface ContributionMatrixRow {
  memberId: string;
  memberName: string;
  profession: string;
  months: number[];
  totalYear: number;
  totalAllTime: number;
}

export function computeContributionMatrix(
  members: MemberPublic[],
  deposits: Deposit[],
  year: number
): ContributionMatrixRow[] {
  const activeMembers = members.filter((m) => m.status === 'active');
  const memberIds = new Set(activeMembers.map((m) => m.memberId));

  const matrixMap = new Map<
    string,
    { memberId: string; memberName: string; profession: string; monthsPoisha: number[]; totalAllTimePoisha: number }
  >();

  for (const m of activeMembers) {
    matrixMap.set(m.memberId, {
      memberId: m.memberId,
      memberName: m.name,
      profession: m.profession,
      monthsPoisha: new Array(12).fill(0),
      totalAllTimePoisha: 0,
    });
  }

  for (const d of deposits) {
    if (d.status !== 'approved' || d.isReversal) continue;
    if (!memberIds.has(d.memberId)) {
      if (!matrixMap.has(d.memberId)) {
        matrixMap.set(d.memberId, {
          memberId: d.memberId,
          memberName: d.memberName,
          profession: 'Member',
          monthsPoisha: new Array(12).fill(0),
          totalAllTimePoisha: 0,
        });
      }
    }
    const row = matrixMap.get(d.memberId)!;
    const p = Number.isInteger(d.amountPoisha) ? d.amountPoisha : toPoisha(d.amount);
    row.totalAllTimePoisha += p;
    if (d.year === year && d.month >= 1 && d.month <= 12) {
      row.monthsPoisha[d.month - 1] += p;
    }
  }

  return Array.from(matrixMap.values())
    .map((r) => {
      const yearSumPoisha = r.monthsPoisha.reduce((acc, v) => acc + v, 0);
      return {
        memberId: r.memberId,
        memberName: r.memberName,
        profession: r.profession,
        months: r.monthsPoisha.map(fromPoisha),
        totalYear: fromPoisha(yearSumPoisha),
        totalAllTime: fromPoisha(r.totalAllTimePoisha),
      };
    })
    .sort((a, b) => a.memberId.localeCompare(b.memberId));
}
