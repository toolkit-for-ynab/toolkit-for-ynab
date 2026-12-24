import * as React from 'react';
import Highcharts from 'highcharts';
import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { NetWorthComponent, NetWorthProps } from './component';

jest.mock('highcharts', () => ({ Chart: jest.fn() }));
jest.mock('toolkit/extension/features/toolkit-reports/common/components/currency', () => ({
  Currency: ({ value }: { value: number }) => <span className="currency">{value}</span>,
}));

type Transaction = { month: string; amount: number; accountId?: string };

// Only the parts of YNAB's DateWithoutTime that the report uses, for first-of-month dates.
class MonthDate {
  constructor(private year: number, private month: number) {}

  static from(yearAndMonth: string) {
    const [year, month] = yearAndMonth.split('-').map(Number);
    return new MonthDate(year, month - 1);
  }

  clone = () => new MonthDate(this.year, this.month);
  startOfMonth = () => this;
  getMonth = () => this.month;
  getYear = () => this.year;
  toISOString = () => new Date(Date.UTC(this.year, this.month, 1)).toISOString();
  isBefore = (other: MonthDate) => this.toISOString() < other.toISOString();
  isAfter = (other: MonthDate) => this.toISOString() > other.toISOString();
  addMonths(count: number) {
    const total = this.year * 12 + this.month + count;
    this.year = Math.floor(total / 12);
    this.month = total % 12;
    return this;
  }
}

// Net worth by month: 100,000 / 102,000 / 105,000 / 106,000 / 110,000
const JANUARY_TO_MAY: Transaction[] = [
  { month: '2026-01', amount: 100000 },
  { month: '2026-02', amount: 2000 },
  { month: '2026-03', amount: 3000 },
  { month: '2026-04', amount: 1000 },
  { month: '2026-05', amount: 4000 },
];

describe('NetWorthComponent', () => {
  let container: HTMLElement;
  let root: Root;

  const open = (transactions: Transaction[], fromMonth: string, toMonth: string) => {
    const props = {
      filters: {
        accountFilterIds: new Set(),
        dateFilter: { fromDate: MonthDate.from(fromMonth), toDate: MonthDate.from(toMonth) },
      },
      allReportableTransactions: transactions.map(({ month, amount, accountId = 'checking' }) => ({
        accountId,
        amount,
        date: MonthDate.from(month),
      })),
    } as unknown as NetWorthProps;

    act(() => root.render(<NetWorthComponent {...props} />));
  };

  const chartOptions = () => (Highcharts.Chart as unknown as jest.Mock).mock.lastCall[0];

  const hoverMonth = (index: number) =>
    act(() => chartOptions().series[0].point.events.mouseOver.call({ index }));

  const legend = () => {
    const values = [...container.querySelectorAll('.currency')].map((el) => Number(el.textContent));
    const [debts, assets, netWorth, change] = values;
    const month = container.querySelector('.tk-net-worth-legend__text-faded')?.textContent;
    return { month, debts, assets, netWorth, change };
  };

  beforeEach(() => {
    (global as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => act(() => root.unmount()));

  it('opens on the last month with its change from the month before', () => {
    open(JANUARY_TO_MAY, '2026-01', '2026-05');
    expect(legend()).toMatchObject({ month: 'May 2026', netWorth: 110000, change: 4000 });
  });

  it('opens on the last month of the selected range, not of the budget', () => {
    open(JANUARY_TO_MAY, '2026-02', '2026-03');
    expect(chartOptions().xAxis.categories).toEqual(['February 2026', 'March 2026']);
    expect(legend()).toEqual({
      month: 'March 2026',
      debts: 0,
      assets: 105000,
      netWorth: 105000,
      change: 3000,
    });
  });

  it('compares the first month of a range with the month before the range', () => {
    open(JANUARY_TO_MAY, '2026-02', '2026-03');
    hoverMonth(0);
    expect(legend()).toMatchObject({ month: 'February 2026', netWorth: 102000, change: 2000 });
    hoverMonth(1);
    expect(legend()).toMatchObject({ month: 'March 2026', netWorth: 105000, change: 3000 });
  });

  it('shows the change for a range of one month', () => {
    open(JANUARY_TO_MAY, '2026-04', '2026-04');
    expect(legend()).toMatchObject({ month: 'April 2026', netWorth: 106000, change: 1000 });
  });

  it('counts the first month of the budget as a change from nothing', () => {
    open(JANUARY_TO_MAY, '2025-11', '2026-02');
    hoverMonth(0);
    expect(legend()).toMatchObject({ month: 'January 2026', netWorth: 100000, change: 100000 });
  });

  it('shows no change in a month without transactions', () => {
    open(JANUARY_TO_MAY, '2026-05', '2026-07');
    expect(legend()).toMatchObject({ month: 'July 2026', netWorth: 110000, change: 0 });
  });

  it('handles a net worth that is negative and then exactly zero', () => {
    open(
      [
        { month: '2026-01', amount: -200 },
        { month: '2026-02', amount: 200 },
        { month: '2026-03', amount: 300 },
      ],
      '2026-02',
      '2026-03',
    );
    expect(legend()).toMatchObject({ month: 'March 2026', netWorth: 300, change: 300 });
    hoverMonth(0);
    expect(legend()).toMatchObject({ month: 'February 2026', netWorth: 0, change: 200 });
  });

  it('still opens on the last month shown when the range ends before the budget starts', () => {
    open(JANUARY_TO_MAY, '2025-10', '2025-11');
    expect(chartOptions().xAxis.categories).toHaveLength(5);
    expect(legend()).toMatchObject({ month: 'May 2026', netWorth: 110000, change: 4000 });
  });

  it('shows zeros for a budget without transactions', () => {
    open([], '2026-01', '2026-05');
    expect(legend()).toEqual({ month: '', debts: 0, assets: 0, netWorth: 0, change: 0 });
  });

  it('shows the same change with Flip Debt on and off', () => {
    // Paying 500 off the loan from checking and earning 700: net worth 7,000, then 7,700.
    open(
      [
        { month: '2026-01', amount: 10000 },
        { month: '2026-01', amount: -3000, accountId: 'loan' },
        { month: '2026-02', amount: 200 },
        { month: '2026-02', amount: 500, accountId: 'loan' },
        { month: '2026-03', amount: 50 },
      ],
      '2026-02',
      '2026-02',
    );
    const february = {
      month: 'February 2026',
      debts: 2500,
      assets: 10200,
      netWorth: 7700,
      change: 700,
    };
    expect(chartOptions().series[0].data).toEqual([2500]);
    expect(legend()).toEqual(february);
    // 2,500 / 10,200 = 24.5%; March would be 2,500 / 10,250 = 24.4%.
    expect(container.querySelector('.tk-debt-ratio')?.textContent).toContain('25%');

    act(() => container.querySelector('input')!.click());
    expect(chartOptions().series[0].data).toEqual([-2500]);
    expect(legend()).toEqual(february);
  });
});
