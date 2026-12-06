import {
  aggregateMonthlyFlows,
  calculateNets,
  calculateSavingsRates,
  fillMissingMonths,
  MonthlyFlows,
} from './utils';
import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';

const monthKey = (year: number, month: number) =>
  new Date(Date.UTC(year, month - 1, 1)).toISOString();

function makeTransaction(input: {
  month: string;
  amount: number;
  isOnBudgetTransfer?: boolean;
}): YNABTransaction {
  const startOfMonth = { toISOString: () => input.month };

  return {
    amount: input.amount,
    isOnBudgetTransfer: input.isOnBudgetTransfer ?? false,
    date: { clone: () => ({ startOfMonth: () => startOfMonth }) },
  } as unknown as YNABTransaction;
}

function makeFlows(entries: { month: string; inflows: number; outflows: number }[]): MonthlyFlows {
  return {
    monthKeys: entries.map(({ month }) => month),
    inflows: entries.map(({ inflows }) => inflows),
    outflows: entries.map(({ outflows }) => outflows),
  };
}

describe('aggregateMonthlyFlows', () => {
  it('returns empty series for no transactions', () => {
    expect(aggregateMonthlyFlows([])).toEqual({ monthKeys: [], inflows: [], outflows: [] });
  });

  it('splits a month by sign, keeping outflows negative', () => {
    const flows = aggregateMonthlyFlows([
      makeTransaction({ month: monthKey(2026, 1), amount: 1000 }),
      makeTransaction({ month: monthKey(2026, 1), amount: -250 }),
      makeTransaction({ month: monthKey(2026, 1), amount: -100 }),
    ]);

    expect(flows).toEqual({
      monthKeys: [monthKey(2026, 1)],
      inflows: [1000],
      outflows: [-350],
    });
  });

  it('keeps one bucket per month, in first-seen order', () => {
    const flows = aggregateMonthlyFlows([
      makeTransaction({ month: monthKey(2026, 1), amount: 100 }),
      makeTransaction({ month: monthKey(2026, 2), amount: 200 }),
      makeTransaction({ month: monthKey(2026, 1), amount: 50 }),
    ]);

    expect(flows).toEqual({
      monthKeys: [monthKey(2026, 1), monthKey(2026, 2)],
      inflows: [150, 200],
      outflows: [0, 0],
    });
  });

  it('ignores transfers between on-budget accounts', () => {
    const flows = aggregateMonthlyFlows([
      makeTransaction({ month: monthKey(2026, 1), amount: 500 }),
      makeTransaction({ month: monthKey(2026, 1), amount: -500, isOnBudgetTransfer: true }),
    ]);

    expect(flows.inflows).toEqual([500]);
    expect(flows.outflows).toEqual([0]);
  });

  it('opens a month that holds only an ignored transfer', () => {
    const flows = aggregateMonthlyFlows([
      makeTransaction({ month: monthKey(2026, 1), amount: -500, isOnBudgetTransfer: true }),
    ]);

    expect(flows).toEqual({ monthKeys: [], inflows: [], outflows: [] });
  });

  it('counts a zero amount as neither inflow nor outflow', () => {
    const flows = aggregateMonthlyFlows([makeTransaction({ month: monthKey(2026, 1), amount: 0 })]);

    expect(flows).toEqual({ monthKeys: [monthKey(2026, 1)], inflows: [0], outflows: [0] });
  });
});

describe('fillMissingMonths', () => {
  const flows = makeFlows([
    { month: monthKey(2026, 1), inflows: 100, outflows: -50 },
    { month: monthKey(2026, 3), inflows: 300, outflows: -150 },
  ]);

  it('reindexes onto the requested months', () => {
    const filled = fillMissingMonths(flows, [
      monthKey(2026, 1),
      monthKey(2026, 2),
      monthKey(2026, 3),
    ]);

    expect(filled.monthKeys).toEqual([monthKey(2026, 1), monthKey(2026, 2), monthKey(2026, 3)]);
  });

  it('carries the previous month into a month with no transactions', () => {
    const filled = fillMissingMonths(flows, [
      monthKey(2026, 1),
      monthKey(2026, 2),
      monthKey(2026, 3),
    ]);

    expect(filled.inflows).toEqual([100, 100, 300]);
    expect(filled.outflows).toEqual([-50, -50, -150]);
  });

  it('carries the last month forward across trailing gaps', () => {
    const filled = fillMissingMonths(flows, [
      monthKey(2026, 3),
      monthKey(2026, 4),
      monthKey(2026, 5),
    ]);

    expect(filled.inflows).toEqual([300, 300, 300]);
  });

  it('uses zero until the first month that has transactions', () => {
    const filled = fillMissingMonths(flows, [monthKey(2025, 12), monthKey(2026, 1)]);

    expect(filled.inflows).toEqual([0, 100]);
    expect(filled.outflows).toEqual([0, -50]);
  });

  it('returns an empty series when no months are requested', () => {
    expect(fillMissingMonths(flows, [])).toEqual({ monthKeys: [], inflows: [], outflows: [] });
  });

  it('drops months that fall outside the requested range', () => {
    const filled = fillMissingMonths(flows, [monthKey(2026, 1)]);

    expect(filled.monthKeys).toEqual([monthKey(2026, 1)]);
    expect(filled.inflows).toEqual([100]);
  });
});

describe('calculateNets', () => {
  it('adds the negative outflow to the inflow', () => {
    const nets = calculateNets(
      makeFlows([
        { month: monthKey(2026, 1), inflows: 1000, outflows: -400 },
        { month: monthKey(2026, 2), inflows: 500, outflows: -900 },
      ]),
    );

    expect(nets).toEqual([600, -400]);
  });

  it('returns nothing for an empty series', () => {
    expect(calculateNets(makeFlows([]))).toEqual([]);
  });
});

describe('calculateSavingsRates', () => {
  it('reports the share of inflow left unspent', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 1000, outflows: -250 }]),
    );

    expect(rates).toEqual([0.75]);
  });

  it('reports 0 when the month spent exactly its inflow', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 1000, outflows: -1000 }]),
    );

    expect(rates).toEqual([0]);
  });

  it('reports 0 for a month that overspent its inflow', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 1000, outflows: -1200 }]),
    );

    expect(rates).toEqual([0]);
  });

  it('reports 0 for a month with no activity at all', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 0, outflows: 0 }]),
    );

    expect(rates).toEqual([0]);
  });

  it('reports 0 rather than dividing by zero inflow', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 0, outflows: -100 }]),
    );

    expect(rates).toEqual([0]);
  });

  it('reports a full rate for a month that spent nothing', () => {
    const rates = calculateSavingsRates(
      makeFlows([{ month: monthKey(2026, 1), inflows: 1000, outflows: 0 }]),
    );

    expect(rates).toEqual([1]);
  });
});
