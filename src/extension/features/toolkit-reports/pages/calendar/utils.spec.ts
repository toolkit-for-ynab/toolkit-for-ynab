import moment from 'moment';
import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import {
  buildCalendarWeeks,
  getEndOfMonthBalance,
  getEntryLabel,
  getGridRange,
  groupEntriesByDay,
  parseMonth,
  summarizeMonth,
} from './utils';

const day = (iso: string) => moment.utc(iso).startOf('day');
const dayUTC = (iso: string) => day(iso).valueOf();

// Minimal transaction stub with only the fields the calendar utils read.
function makeTransaction(input: {
  accountId?: string;
  date: string;
  inflow?: number;
  outflow?: number;
  frequency?: string | null;
  isScheduledSubTransaction?: boolean;
  isSplit?: boolean;
  entityId?: string;
  parentEntityId?: string;
  subCategoryId?: string | null;
  payeeName?: string;
}): YNABTransaction {
  return {
    accountId: input.accountId ?? 'a',
    inflow: input.inflow ?? 0,
    outflow: input.outflow ?? 0,
    frequency: input.frequency ?? null,
    isScheduledSubTransaction: input.isScheduledSubTransaction ?? false,
    isSplit: input.isSplit ?? false,
    entityId: input.entityId ?? 'id',
    parentEntityId: input.parentEntityId,
    subCategoryId: input.subCategoryId ?? null,
    payeeName: input.payeeName ?? '',
    date: { getUTCTime: () => dayUTC(input.date) },
  } as unknown as YNABTransaction;
}

describe('calendar utils', () => {
  describe('getGridRange', () => {
    it('covers whole weeks starting on Monday', () => {
      // December 2026 starts on a Tuesday and ends on a Thursday.
      const { start, end } = getGridRange(parseMonth('2026-12'), 1);
      expect(start.format('YYYY-MM-DD')).toBe('2026-11-30');
      expect(end.format('YYYY-MM-DD')).toBe('2027-01-03');
    });

    it('covers whole weeks starting on Sunday', () => {
      const { start, end } = getGridRange(parseMonth('2026-12'), 0);
      expect(start.format('YYYY-MM-DD')).toBe('2026-11-29');
      expect(end.format('YYYY-MM-DD')).toBe('2027-01-02');
    });
  });

  describe('groupEntriesByDay', () => {
    const range = { start: day('2026-12-01'), end: day('2026-12-31') };

    it('places actual transactions on their day and skips excluded accounts and out-of-range days', () => {
      const result = groupEntriesByDay({
        actualTransactions: [
          makeTransaction({ date: '2026-12-05', outflow: 1000 }),
          makeTransaction({ date: '2026-12-05', accountId: 'hidden', outflow: 1000 }),
          makeTransaction({ date: '2026-11-30', outflow: 1000 }),
        ],
        scheduledTransactions: [],
        excludedAccountIds: new Set(['hidden']),
        ...range,
        includeScheduled: true,
      });
      expect([...result.keys()]).toEqual([dayUTC('2026-12-05')]);
      expect(result.get(dayUTC('2026-12-05'))).toHaveLength(1);
    });

    it('expands repeating scheduled transactions and ignores split children', () => {
      const result = groupEntriesByDay({
        actualTransactions: [],
        scheduledTransactions: [
          makeTransaction({ date: '2026-12-03', frequency: 'weekly', outflow: 500 }),
          makeTransaction({ date: '2026-12-03', isScheduledSubTransaction: true, outflow: 250 }),
        ],
        excludedAccountIds: new Set(),
        ...range,
        includeScheduled: true,
      });
      expect([...result.keys()]).toEqual(
        ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'].map(dayUTC),
      );
      expect(result.get(dayUTC('2026-12-03'))![0].isScheduled).toBe(true);
    });

    it('repeats schedules using YNAB\'s capitalised frequency ("Monthly")', () => {
      const result = groupEntriesByDay({
        actualTransactions: [],
        scheduledTransactions: [
          makeTransaction({ date: '2026-10-15', frequency: 'Monthly', outflow: 100 }),
        ],
        excludedAccountIds: new Set(),
        start: day('2026-10-01'),
        end: day('2027-01-31'),
        includeScheduled: true,
      });
      expect([...result.keys()]).toEqual(
        ['2026-10-15', '2026-11-15', '2026-12-15', '2027-01-15'].map(dayUTC),
      );
    });

    it('leaves out scheduled transactions when the option is off', () => {
      const result = groupEntriesByDay({
        actualTransactions: [],
        scheduledTransactions: [makeTransaction({ date: '2026-12-03', frequency: 'never' })],
        excludedAccountIds: new Set(),
        ...range,
        includeScheduled: false,
      });
      expect(result.size).toBe(0);
    });

    it('hides transactions in excluded categories but keeps uncategorised ones', () => {
      const result = groupEntriesByDay({
        actualTransactions: [
          makeTransaction({ date: '2026-12-03', subCategoryId: 'groceries', outflow: 1 }),
          makeTransaction({ date: '2026-12-03', subCategoryId: 'rent', outflow: 2 }),
          makeTransaction({ date: '2026-12-03', subCategoryId: null, outflow: 3 }), // transfer
        ],
        scheduledTransactions: [
          makeTransaction({ date: '2026-12-04', frequency: 'never', subCategoryId: 'groceries' }),
        ],
        excludedAccountIds: new Set(),
        excludedCategoryIds: new Set(['groceries']),
        ...range,
        includeScheduled: true,
      });
      expect(result.get(dayUTC('2026-12-03'))!.map((e) => e.transaction.outflow)).toEqual([3, 2]);
      expect(result.has(dayUTC('2026-12-04'))).toBe(false);
    });

    describe('scheduled splits', () => {
      const parent = makeTransaction({
        date: '2026-12-01',
        frequency: 'monthly',
        isSplit: true,
        entityId: 'p1',
        payeeName: 'Supermarket',
        outflow: 300,
      });
      const children = [
        makeTransaction({
          date: '2026-12-01',
          isScheduledSubTransaction: true,
          parentEntityId: 'p1',
          subCategoryId: 'groceries',
          outflow: 200,
        }),
        makeTransaction({
          date: '2026-12-01',
          isScheduledSubTransaction: true,
          parentEntityId: 'p1',
          subCategoryId: 'household',
          outflow: 100,
        }),
      ];
      const run = (excludedCategoryIds: Set<string>) =>
        groupEntriesByDay({
          actualTransactions: [],
          scheduledTransactions: [parent, ...children],
          excludedAccountIds: new Set(),
          excludedCategoryIds,
          ...range,
          includeScheduled: true,
        }).get(dayUTC('2026-12-01'));

      it('show as one line with the total when no category is filtered', () => {
        const entries = run(new Set())!;
        expect(entries).toHaveLength(1);
        expect(entries[0].transaction).toBe(parent);
      });

      it('show only the visible parts when a category is filtered', () => {
        const entries = run(new Set(['household']))!;
        expect(entries).toHaveLength(1);
        expect(entries[0].transaction.outflow).toBe(200);
        expect(getEntryLabel(entries[0])).toBe('Supermarket');
      });

      it('disappear when every part is filtered out', () => {
        expect(run(new Set(['groceries', 'household']))).toBeUndefined();
      });
    });

    it('lists actual transactions before scheduled ones', () => {
      const result = groupEntriesByDay({
        actualTransactions: [makeTransaction({ date: '2026-12-03', outflow: 1 })],
        scheduledTransactions: [
          makeTransaction({ date: '2026-12-03', frequency: 'never', outflow: 999 }),
        ],
        excludedAccountIds: new Set(),
        ...range,
        includeScheduled: true,
      });
      expect(result.get(dayUTC('2026-12-03'))!.map((e) => e.isScheduled)).toEqual([false, true]);
    });
  });

  describe('buildCalendarWeeks', () => {
    it('builds 7-day weeks with totals, today and outside-month flags', () => {
      const entriesByDay = groupEntriesByDay({
        actualTransactions: [
          makeTransaction({ date: '2026-12-12', inflow: 3000 }),
          makeTransaction({ date: '2026-12-12', outflow: 1000 }),
        ],
        scheduledTransactions: [],
        excludedAccountIds: new Set(),
        start: day('2026-11-30'),
        end: day('2027-01-03'),
        includeScheduled: false,
      });
      const weeks = buildCalendarWeeks({
        monthStart: parseMonth('2026-12'),
        today: day('2026-12-12'),
        firstDayOfWeek: 1,
        entriesByDay,
      });

      expect(weeks).toHaveLength(5);
      weeks.forEach((week) => expect(week).toHaveLength(7));

      const all = weeks.flat();
      expect(all[0].isCurrentMonth).toBe(false); // Nov 30
      expect(all[1].dayOfMonth).toBe(1);
      const twelfth = all.find((d) => d.dateUTC === dayUTC('2026-12-12'))!;
      expect(twelfth.isToday).toBe(true);
      expect(twelfth.total).toBe(2000);
      expect(all.filter((d) => d.isToday)).toHaveLength(1);
    });
  });

  describe('summarizeMonth', () => {
    it('totals income and expenses for days inside the month only', () => {
      const entriesByDay = groupEntriesByDay({
        actualTransactions: [
          makeTransaction({ date: '2026-12-01', inflow: 5000 }),
          makeTransaction({ date: '2026-12-10', outflow: 1200 }),
          makeTransaction({ date: '2026-11-30', outflow: 999 }), // faded day from November
        ],
        scheduledTransactions: [
          makeTransaction({ date: '2026-12-20', frequency: 'never', outflow: 300 }),
        ],
        excludedAccountIds: new Set(),
        start: day('2026-11-30'),
        end: day('2027-01-03'),
        includeScheduled: true,
      });
      expect(summarizeMonth(entriesByDay, parseMonth('2026-12'))).toEqual({
        income: 5000,
        expenses: 1500,
        net: 3500,
      });
    });
  });

  describe('getEndOfMonthBalance', () => {
    const actualTransactions = [
      makeTransaction({ date: '2026-01-15', inflow: 10000 }),
      makeTransaction({ date: '2026-12-05', outflow: 2000 }),
      makeTransaction({ date: '2026-12-05', accountId: 'hidden', inflow: 777 }),
    ];
    const scheduledTransactions = [
      makeTransaction({ date: '2026-12-15', frequency: 'weekly', outflow: 100 }), // 15, 22, 29
      makeTransaction({ date: '2027-01-02', frequency: 'never', outflow: 5000 }), // next month
    ];
    const base = {
      actualTransactions,
      scheduledTransactions,
      excludedAccountIds: new Set(['hidden']),
    };

    it('projects the current month with scheduled transactions due by month end', () => {
      expect(
        getEndOfMonthBalance({
          ...base,
          monthStart: parseMonth('2026-12'),
          today: day('2026-12-12'),
        }),
      ).toEqual({ balance: 10000 - 2000 - 300, isProjected: true });
    });

    it('uses only real transactions for months that have finished', () => {
      expect(
        getEndOfMonthBalance({
          ...base,
          monthStart: parseMonth('2026-11'),
          today: day('2026-12-12'),
        }),
      ).toEqual({ balance: 10000, isProjected: false });
    });

    it('counts every month of a capitalised "Monthly" schedule in the projection', () => {
      const { balance } = getEndOfMonthBalance({
        actualTransactions: [],
        scheduledTransactions: [
          makeTransaction({ date: '2026-12-20', frequency: 'Monthly', outflow: 100 }),
        ],
        excludedAccountIds: new Set(),
        monthStart: parseMonth('2027-02'),
        today: day('2026-12-12'),
      });
      expect(balance).toBe(-300); // Dec 20, Jan 20, Feb 20
    });

    it('carries the projection into future months', () => {
      const { balance } = getEndOfMonthBalance({
        ...base,
        monthStart: parseMonth('2027-01'),
        today: day('2026-12-12'),
      });
      // Weekly: Dec 15, 22, 29 + Jan 5, 12, 19, 26 = 7 x 100, plus the one-off 5000.
      expect(balance).toBe(10000 - 2000 - 700 - 5000);
    });
  });
});
