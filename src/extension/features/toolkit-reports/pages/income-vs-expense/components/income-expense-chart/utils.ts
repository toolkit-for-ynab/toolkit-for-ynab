import type { NormalizedExpenses, NormalizedIncomes } from '../../types';

/** Expenses are signed, so net is a plain sum. A month with no matching expenses counts as zero. */
export function buildChartData(
  incomes: Pick<NormalizedIncomes, 'monthlyTotals'>,
  expenses: Pick<NormalizedExpenses, 'monthlyTotals'>,
) {
  const expenseTotalsByMonth = new Map(
    expenses.monthlyTotals.map(({ date, total }) => [date.toISOString(), total]),
  );
  const incomeData = incomes.monthlyTotals.map(({ total }) => total);
  const expenseData = incomes.monthlyTotals.map(
    ({ date }) => expenseTotalsByMonth.get(date.toISOString()) ?? 0,
  );
  const netData = incomeData.map((income, index) => income + expenseData[index]);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const totalNet = sum(netData);

  return {
    incomeData,
    expenseData,
    netData,
    totalIncome: sum(incomeData),
    totalExpense: sum(expenseData),
    totalNet,
    averageNet: netData.length ? totalNet / netData.length : 0,
  };
}
