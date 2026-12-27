import Highcharts from 'highcharts';
import { IncomeBreakdownComponent } from './component';

jest.mock('toolkit/extension/utils/collections', () => ({ Collections: {} }));
jest.mock('toolkit/extension/utils/currency', () => ({ formatCurrency: String }));

// Returns the tooltip of every line in the chart, for 1500 spent on rent and 500 on groceries.
function getTooltips(income: number): string[] {
  const chart = jest.spyOn(Highcharts, 'chart').mockReturnValue({} as Highcharts.Chart);
  const report = new IncomeBreakdownComponent({ filteredTransactions: [] } as any);
  report.state = {
    ...report.state,
    incomes: new Map([[{ entityId: 'Job' }, income]]),
    expenses: new Map([
      [{ entityId: 'Home' }, new Map([[{ entityId: 'Rent' }, -1500]])],
      [{ entityId: 'Food' }, new Map([[{ entityId: 'Groceries' }, -500]])],
    ]),
  } as any;
  report._renderReport();

  const { plotOptions, series } = chart.mock.calls[0][0] as any;
  return series[0].data.map(({ from, to, weight }: any) =>
    plotOptions.sankey.tooltip.pointFormatter.call({
      fromNode: { name: from },
      toNode: { name: to },
      weight,
    }),
  );
}

describe('IncomeBreakdownComponent', () => {
  it('shows percentages of the income when there is a net gain', () => {
    expect(getTooltips(2500)).toEqual([
      'Job → Budget: <b>2500 (100.00%)</b>',
      'Budget → Home: <b>1500 (60.00%)</b>',
      'Home → Rent: <b>1500 (60.00%)</b>',
      'Budget → Food: <b>500 (20.00%)</b>',
      'Food → Groceries: <b>500 (20.00%)</b>',
      'Budget → NET GAIN: <b>500 (20.00%)</b>',
    ]);
  });

  it('shows percentages of the expenses when there is a net loss', () => {
    expect(getTooltips(500)).toEqual([
      'Job → Budget: <b>500 (25.00%)</b>',
      'Budget → Home: <b>1500 (75.00%)</b>',
      'Home → Rent: <b>1500 (75.00%)</b>',
      'Budget → Food: <b>500 (25.00%)</b>',
      'Food → Groceries: <b>500 (25.00%)</b>',
      'NET LOSS → Budget: <b>1500 (75.00%)</b>',
    ]);
  });

  it('shows percentages of the expenses when there is no income', () => {
    expect(getTooltips(0)).toEqual([
      'NET LOSS → Budget: <b>2000 (100.00%)</b>',
      'Budget → Home: <b>1500 (75.00%)</b>',
      'Home → Rent: <b>1500 (75.00%)</b>',
      'Budget → Food: <b>500 (25.00%)</b>',
      'Food → Groceries: <b>500 (25.00%)</b>',
    ]);
  });
});
