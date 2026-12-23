import {
  buildGroupPacing,
  capFromTargets,
  capFromTrailingAverage,
  dailySafeToSpend,
  hasHistoryBefore,
  monthElapsedRatio,
  pacingStatus,
  spendByMonth,
  spentFromActivity,
} from './utils';

describe('spentFromActivity', () => {
  it('reports the magnitude of a group that only spent', () => {
    expect(spentFromActivity([-1000, -2500])).toEqual(3500);
  });

  it('nets a refund against the spending', () => {
    expect(spentFromActivity([-1000, 250])).toEqual(750);
  });

  it('reports no spend when refunds exceed outflow', () => {
    expect(spentFromActivity([-1000, 1500])).toEqual(0);
  });

  it('reports no spend for a group with no activity', () => {
    expect(spentFromActivity([])).toEqual(0);
  });
});

describe('monthElapsedRatio', () => {
  it('counts today as elapsed so day one is not zero', () => {
    expect(monthElapsedRatio(1, 31)).toBeCloseTo(1 / 31);
  });

  it('is fully elapsed on the last day', () => {
    expect(monthElapsedRatio(31, 31)).toEqual(1);
  });

  it('is half elapsed mid-month', () => {
    expect(monthElapsedRatio(15, 30)).toEqual(0.5);
  });

  it('never exceeds one', () => {
    expect(monthElapsedRatio(40, 31)).toEqual(1);
  });

  it('treats a zero-length month as fully elapsed rather than dividing by zero', () => {
    expect(monthElapsedRatio(1, 0)).toEqual(1);
  });
});

describe('dailySafeToSpend', () => {
  it('spreads what is left over the days still to come', () => {
    expect(dailySafeToSpend(1000, 400, 6)).toEqual(100);
  });

  it('reports zero once the cap is spent', () => {
    expect(dailySafeToSpend(1000, 1000, 6)).toEqual(0);
  });

  it('reports zero rather than a negative allowance when over the cap', () => {
    expect(dailySafeToSpend(1000, 1500, 6)).toEqual(0);
  });

  it('reports zero rather than dividing by zero on the last day', () => {
    expect(dailySafeToSpend(1000, 400, 0)).toEqual(0);
  });
});

describe('pacingStatus', () => {
  it('is under when spending trails the month', () => {
    expect(pacingStatus(0.3, 0.5)).toEqual('under');
  });

  it('is under when spending exactly matches the month', () => {
    expect(pacingStatus(0.5, 0.5)).toEqual('under');
  });

  it('is near when slightly ahead of the month', () => {
    expect(pacingStatus(0.55, 0.5)).toEqual('near');
  });

  it('is still near at exactly ten points ahead of the month', () => {
    expect(pacingStatus(0.6, 0.5)).toEqual('near');
  });

  it('is over when more than ten points ahead of the month', () => {
    expect(pacingStatus(0.75, 0.5)).toEqual('over');
  });

  it('is over once the cap is exceeded, however late in the month', () => {
    expect(pacingStatus(1.2, 1)).toEqual('over');
  });

  it('is over at exactly the cap, because nothing is left to spend', () => {
    expect(pacingStatus(1, 1)).toEqual('over');
  });
});

describe('capFromTargets', () => {
  it('sums the targets of the group', () => {
    expect(capFromTargets([70000, 40000, 15000])).toEqual(125000);
  });

  it('ignores categories with no target', () => {
    expect(capFromTargets([70000, 0])).toEqual(70000);
  });

  it('ignores a negative target rather than subtracting it', () => {
    expect(capFromTargets([70000, -5000])).toEqual(70000);
  });

  it('is zero for a group with no categories', () => {
    expect(capFromTargets([])).toEqual(0);
  });
});

describe('capFromTrailingAverage', () => {
  it('averages recent spend and applies the reduction', () => {
    expect(capFromTrailingAverage([100000, 200000, 300000], 0.15)).toEqual(170000);
  });

  it('is the plain average with no reduction', () => {
    expect(capFromTrailingAverage([100000, 200000], 0)).toEqual(150000);
  });

  it('is zero with no history to average', () => {
    expect(capFromTrailingAverage([], 0.15)).toEqual(0);
  });

  it('clamps a reduction above one to zero rather than going negative', () => {
    expect(capFromTrailingAverage([100000], 1.5)).toEqual(0);
  });
});

describe('buildGroupPacing', () => {
  it('describes a group comfortably under pace', () => {
    expect(
      buildGroupPacing({ spent: 30000, cap: 160000, dayOfMonth: 15, daysInMonth: 30 }),
    ).toEqual({
      spent: 30000,
      cap: 160000,
      remaining: 130000,
      capUsedRatio: 0.1875,
      monthElapsedRatio: 0.5,
      dailySafeToSpend: 8125,
      status: 'under',
    });
  });

  it('describes a group that has blown its cap', () => {
    const pacing = buildGroupPacing({
      spent: 200000,
      cap: 160000,
      dayOfMonth: 20,
      daysInMonth: 31,
    });

    expect(pacing.status).toEqual('over');
    expect(pacing.remaining).toEqual(-40000);
    expect(pacing.dailySafeToSpend).toEqual(0);
  });

  it('reports no cap usage for a group with no cap, rather than dividing by zero', () => {
    const pacing = buildGroupPacing({ spent: 5000, cap: 0, dayOfMonth: 10, daysInMonth: 30 });

    expect(pacing.capUsedRatio).toEqual(0);
    expect(pacing.status).toEqual('under');
    expect(pacing.dailySafeToSpend).toEqual(0);
  });
});

const makeDate = (value: string) =>
  ({
    format: () => value.slice(0, 7),
    isBefore: (other: { iso: string }) => value < other.iso,
    iso: value,
  } as any);

describe('spendByMonth', () => {
  const months = ['2026-11', '2026-10'];

  it('keeps each month separate and in the order asked for', () => {
    const transactions = [
      { amount: -1000, date: makeDate('2026-10-31') },
      { amount: -2000, date: makeDate('2026-11-01') },
      { amount: -500, date: makeDate('2026-11-30') },
    ];
    expect(spendByMonth(transactions, months)).toEqual([2500, 1000]);
  });

  it('ignores months outside the window', () => {
    const transactions = [
      { amount: -1000, date: makeDate('2026-12-01') },
      { amount: -1000, date: makeDate('2026-09-30') },
    ];
    expect(spendByMonth(transactions, months)).toEqual([0, 0]);
  });

  it('dates a split by its parent when it has no date of its own', () => {
    const transactions = [{ amount: -700, transaction: { date: makeDate('2026-11-15') } }];
    expect(spendByMonth(transactions, months)).toEqual([700, 0]);
  });

  it('skips deleted transactions', () => {
    const transactions = [{ amount: -700, date: makeDate('2026-11-15'), isTombstone: true }];
    expect(spendByMonth(transactions, months)).toEqual([0, 0]);
  });

  it('nets refunds within a month and never goes below zero', () => {
    const transactions = [
      { amount: -700, date: makeDate('2026-11-15') },
      { amount: 200, date: makeDate('2026-11-16') },
      { amount: 900, date: makeDate('2026-10-16') },
    ];
    expect(spendByMonth(transactions, months)).toEqual([500, 0]);
  });

  it('skips a transaction with no date at all', () => {
    expect(spendByMonth([{ amount: -700 }], months)).toEqual([0, 0]);
  });
});

describe('hasHistoryBefore', () => {
  const month = makeDate('2026-09-01');

  it('is true once anything older than the window has loaded', () => {
    const transactions = [{ date: makeDate('2026-11-01') }, { date: makeDate('2026-08-31') }];
    expect(hasHistoryBefore(transactions, month)).toEqual(true);
  });

  it('is false while only the window itself has loaded', () => {
    expect(hasHistoryBefore([{ date: makeDate('2026-09-01') }], month)).toEqual(false);
  });

  it('does not count a deleted transaction', () => {
    const transactions = [{ date: makeDate('2026-08-31'), isTombstone: true }];
    expect(hasHistoryBefore(transactions, month)).toEqual(false);
  });
});
