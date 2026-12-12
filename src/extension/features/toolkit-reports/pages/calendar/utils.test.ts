import moment from 'moment';
import {
  aggregateDailyTotals,
  buildCalendarWeeks,
  clampYearMonth,
  initialViewedMonth,
  shiftYearMonth,
  sumMonthTotals,
  CalendarTransaction,
} from './utils';

const utcTime = (isoDate: string) => moment.utc(isoDate).valueOf();

function makeTransaction(input: {
  date: string;
  amount: number;
  isOnBudgetTransfer?: boolean;
}): CalendarTransaction {
  return {
    amount: input.amount,
    isOnBudgetTransfer: input.isOnBudgetTransfer ?? false,
    date: { getUTCTime: () => utcTime(input.date) },
  } as unknown as CalendarTransaction;
}

describe('aggregateDailyTotals', () => {
  it('returns an empty map for no transactions', () => {
    expect(aggregateDailyTotals([]).size).toBe(0);
  });

  it('splits a day into inflow, outflow (negative) and net', () => {
    const totals = aggregateDailyTotals([
      makeTransaction({ date: '2026-01-05', amount: 100000 }),
      makeTransaction({ date: '2026-01-05', amount: -25000 }),
      makeTransaction({ date: '2026-01-05', amount: -5000 }),
    ]);

    expect(totals.get('2026-01-05')).toMatchObject({
      dateKey: '2026-01-05',
      inflow: 100000,
      outflow: -30000,
      net: 70000,
    });
    expect(totals.get('2026-01-05')!.transactions).toHaveLength(3);
  });

  it('keeps separate buckets per day and sorts transactions within a day by time', () => {
    const later = makeTransaction({ date: '2026-01-05T12:00:00Z', amount: -100 });
    const earlier = makeTransaction({ date: '2026-01-05T08:00:00Z', amount: -200 });
    const nextDay = makeTransaction({ date: '2026-01-06', amount: 300 });

    const totals = aggregateDailyTotals([later, nextDay, earlier]);

    expect([...totals.keys()]).toEqual(['2026-01-05', '2026-01-06']);
    expect(totals.get('2026-01-05')!.transactions).toEqual([earlier, later]);
    expect(totals.get('2026-01-06')).toMatchObject({ inflow: 300, outflow: 0, net: 300 });
  });

  it('ignores transfers between on-budget accounts', () => {
    const totals = aggregateDailyTotals([
      makeTransaction({ date: '2026-01-05', amount: 50000 }),
      makeTransaction({ date: '2026-01-05', amount: -50000, isOnBudgetTransfer: true }),
    ]);

    expect(totals.get('2026-01-05')).toMatchObject({ inflow: 50000, outflow: 0, net: 50000 });
    expect(totals.get('2026-01-05')!.transactions).toHaveLength(1);
  });

  it('still lists a zero-amount transaction on the day without affecting totals', () => {
    const totals = aggregateDailyTotals([makeTransaction({ date: '2026-01-05', amount: 0 })]);

    expect(totals.get('2026-01-05')).toMatchObject({ inflow: 0, outflow: 0, net: 0 });
    expect(totals.get('2026-01-05')!.transactions).toHaveLength(1);
  });

  it('skips transactions with an invalid date', () => {
    const invalid = {
      amount: 1000,
      date: { getUTCTime: () => NaN },
    } as unknown as CalendarTransaction;

    expect(aggregateDailyTotals([invalid]).size).toBe(0);
  });
});

describe('buildCalendarWeeks', () => {
  it('lays out a February that starts on Sunday as exactly four in-month weeks', () => {
    // 2026-02-01 is a Sunday and February 2026 has 28 days.
    const weeks = buildCalendarWeeks(2026, 2, { todayKey: '2026-02-10' });

    expect(weeks).toHaveLength(4);
    weeks.forEach((week) => expect(week).toHaveLength(7));
    expect(weeks[0][0]).toMatchObject({
      dateKey: '2026-02-01',
      dayOfMonth: 1,
      weekday: 0,
      inMonth: true,
    });
    expect(weeks[3][6]).toMatchObject({ dateKey: '2026-02-28', dayOfMonth: 28, inMonth: true });
    expect(weeks.flat().find((day) => day.isToday)?.dateKey).toBe('2026-02-10');
  });

  it('pads the first week with days from the previous month', () => {
    // 2026-01-01 is a Thursday, so a Sunday-start grid begins on 2025-12-28.
    const weeks = buildCalendarWeeks(2026, 1, { todayKey: null });

    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toMatchObject({ dateKey: '2025-12-28', inMonth: false, weekday: 0 });
    expect(weeks[0][4]).toMatchObject({ dateKey: '2026-01-01', inMonth: true, weekday: 4 });
    expect(weeks[4][6]).toMatchObject({ dateKey: '2026-01-31', inMonth: true, weekday: 6 });
  });

  it('honours a Monday week start', () => {
    const weeks = buildCalendarWeeks(2026, 2, { weekStartsOn: 1, todayKey: null });

    expect(weeks[0][0]).toMatchObject({ dateKey: '2026-01-26', weekday: 1, inMonth: false });
    expect(weeks[0][6]).toMatchObject({ dateKey: '2026-02-01', weekday: 0, inMonth: true });
  });

  it('attaches daily totals and leaves transaction-free days at zero', () => {
    const dailyTotals = aggregateDailyTotals([
      makeTransaction({ date: '2026-02-03', amount: 20000 }),
      makeTransaction({ date: '2026-02-03', amount: -5000 }),
    ]);

    const weeks = buildCalendarWeeks(2026, 2, { todayKey: null, dailyTotals });
    const day = weeks.flat().find(({ dateKey }) => dateKey === '2026-02-03');
    const emptyDay = weeks.flat().find(({ dateKey }) => dateKey === '2026-02-04');

    expect(day).toMatchObject({ inflow: 20000, outflow: -5000, net: 15000 });
    expect(day!.transactions).toHaveLength(2);
    expect(emptyDay).toMatchObject({ inflow: 0, outflow: 0, net: 0, transactions: [] });
  });
});

describe('sumMonthTotals', () => {
  it('sums only days inside the viewed month, not padding days', () => {
    // May 2026 starts on a Friday and has 31 days, so the grid pads both ends.
    const dailyTotals = aggregateDailyTotals([
      makeTransaction({ date: '2026-04-30', amount: 111000 }),
      makeTransaction({ date: '2026-05-10', amount: 100000 }),
      makeTransaction({ date: '2026-05-10', amount: -40000 }),
      makeTransaction({ date: '2026-06-01', amount: 222000 }),
    ]);

    const weeks = buildCalendarWeeks(2026, 5, { todayKey: null, dailyTotals });
    expect(sumMonthTotals(weeks)).toEqual({
      inflow: 100000,
      outflow: -40000,
      net: 60000,
      transactionCount: 2,
    });
  });

  it('reports zeroes for a month with no transactions', () => {
    const weeks = buildCalendarWeeks(2026, 2, { todayKey: null });

    expect(sumMonthTotals(weeks)).toEqual({
      inflow: 0,
      outflow: 0,
      net: 0,
      transactionCount: 0,
    });
  });
});

describe('shiftYearMonth', () => {
  it('rolls December into January of the next year', () => {
    expect(shiftYearMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('rolls January back into December of the previous year', () => {
    expect(shiftYearMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });

  it('shifts by more than one month at a time', () => {
    expect(shiftYearMonth({ year: 2026, month: 6 }, 13)).toEqual({ year: 2027, month: 7 });
    expect(shiftYearMonth({ year: 2026, month: 6 }, 0)).toEqual({ year: 2026, month: 6 });
  });
});

describe('clampYearMonth', () => {
  const min = { year: 2026, month: 3 };
  const max = { year: 2026, month: 9 };

  it('clamps below-range and above-range months to the bounds', () => {
    expect(clampYearMonth({ year: 2026, month: 1 }, min, max)).toEqual(min);
    expect(clampYearMonth({ year: 2027, month: 1 }, min, max)).toEqual(max);
  });

  it('leaves in-range months unchanged', () => {
    expect(clampYearMonth({ year: 2026, month: 6 }, min, max)).toEqual({ year: 2026, month: 6 });
  });

  it('leaves the month unchanged when the bounds are inverted', () => {
    expect(clampYearMonth({ year: 2026, month: 6 }, max, min)).toEqual({ year: 2026, month: 6 });
  });
});

describe('initialViewedMonth', () => {
  const from = utcTime('2026-03-01');
  const to = utcTime('2026-09-30');

  it('uses the current month when it falls inside the filter range', () => {
    expect(initialViewedMonth(from, to, utcTime('2026-06-15'))).toEqual({
      year: 2026,
      month: 6,
    });
  });

  it('clamps to the first month when today is before the range', () => {
    expect(initialViewedMonth(from, to, utcTime('2026-01-15'))).toEqual({
      year: 2026,
      month: 3,
    });
  });

  it('clamps to the last month when today is after the range', () => {
    expect(initialViewedMonth(from, to, utcTime('2027-01-15'))).toEqual({
      year: 2026,
      month: 9,
    });
  });

  it('falls back to the end of the range when today is invalid', () => {
    expect(initialViewedMonth(from, to, NaN)).toEqual({ year: 2026, month: 9 });
  });

  it('falls back to today when both range bounds are invalid', () => {
    expect(initialViewedMonth(NaN, NaN, utcTime('2026-06-15'))).toEqual({
      year: 2026,
      month: 6,
    });
  });
});
