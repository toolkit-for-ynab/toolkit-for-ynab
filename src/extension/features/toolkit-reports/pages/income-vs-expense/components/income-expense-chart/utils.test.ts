import { buildChartData } from './utils';

const month = (iso: string, total: number) =>
  ({ date: { toISOString: () => iso }, total, transactions: [] } as any);

describe('buildChartData', () => {
  it('nets signed expenses against income for each month', () => {
    const data = buildChartData(
      { monthlyTotals: [month('2026-01', 5000), month('2026-02', 1000)] },
      { monthlyTotals: [month('2026-01', -2000), month('2026-02', -4000)] },
    );
    expect(data.netData).toEqual([3000, -3000]);
    expect(data.totalIncome).toEqual(6000);
    expect(data.totalExpense).toEqual(-6000);
    expect(data.totalNet).toEqual(0);
  });

  it('matches expenses to income by month rather than by position', () => {
    const data = buildChartData(
      { monthlyTotals: [month('2026-01', 5000), month('2026-02', 1000)] },
      { monthlyTotals: [month('2026-02', -400)] },
    );
    expect(data.expenseData).toEqual([0, -400]);
  });

  it('averages net over every month shown', () => {
    const data = buildChartData(
      { monthlyTotals: [month('2026-01', 900), month('2026-02', 0), month('2026-03', 0)] },
      { monthlyTotals: [] },
    );
    expect(data.averageNet).toEqual(300);
  });

  it('reports a zero average with no months rather than dividing by zero', () => {
    expect(buildChartData({ monthlyTotals: [] }, { monthlyTotals: [] }).averageNet).toEqual(0);
  });
});
