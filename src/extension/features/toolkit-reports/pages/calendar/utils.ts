import moment, { Moment } from 'moment';
import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import { expandScheduledTransactionDates } from '../balance-over-time/utils';

// A single line shown inside a calendar day: either a real (past/entered) transaction or one
// occurrence of a scheduled transaction.
export type CalendarEntry = {
  transaction: YNABTransaction;
  isScheduled: boolean;
  // For one part of a scheduled split: the split's parent row (it has the payee and schedule).
  parent?: YNABTransaction;
};

export type CalendarDay = {
  dateUTC: number;
  dayOfMonth: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  entries: CalendarEntry[];
  total: number;
};

/** Midnight UTC of the day a YNAB date falls on, used as the key for every day in the grid. */
export const toDayKey = (date: Moment) => date.clone().utc().startOf('day').valueOf();

/** Parse a `YYYY-MM` string into the first day of that month (midnight UTC). */
export const parseMonth = (month: string) => moment.utc(`${month}-01`, 'YYYY-MM-DD');

export const formatMonth = (date: Moment) => date.format('YYYY-MM');

/** Today's calendar date (in the user's local time zone) as a midnight-UTC moment. */
export const getTodayUTC = () => moment.utc(moment().format('YYYY-MM-DD'));

/**
 * The first and last day shown in the grid for a month. The grid always covers whole weeks, so it
 * starts on `firstDayOfWeek` on/before the 1st and ends on the day before `firstDayOfWeek` on/after
 * the month's last day (0 = Sunday, 1 = Monday, ...).
 */
export const getGridRange = (monthStart: Moment, firstDayOfWeek: number) => {
  const start = monthStart.clone().startOf('month');
  start.subtract((start.day() - firstDayOfWeek + 7) % 7, 'days');

  const end = monthStart.clone().endOf('month').startOf('day');
  const lastDayOfWeek = (firstDayOfWeek + 6) % 7;
  end.add((lastDayOfWeek - end.day() + 7) % 7, 'days');

  return { start, end };
};

const netAmount = (transaction: YNABTransaction) =>
  (transaction.inflow || 0) - (transaction.outflow || 0);

/**
 * Every date (midnight UTC) a scheduled transaction falls on within `(afterDateUTC, endDate]`.
 *
 * YNAB sends frequencies capitalised (`"Monthly"`, checked against the live app), but the shared
 * `expandScheduledTransactionDates` looks them up with lowercase keys (`monthly`). Without this
 * conversion every repeating schedule would be treated as a one-off.
 */
export const getScheduledOccurrences = (
  transaction: YNABTransaction,
  afterDateUTC: number,
  endDate: Moment,
) => {
  const { frequency } = transaction;
  const normalizedFrequency = frequency
    ? frequency.charAt(0).toLowerCase() + frequency.slice(1)
    : frequency;
  // Pass only the two fields the helper reads, rather than copying YNAB's live object.
  const schedule = { date: transaction.date, frequency: normalizedFrequency } as YNABTransaction;
  return expandScheduledTransactionDates(schedule, afterDateUTC, endDate);
};

const addEntry = (map: Map<number, CalendarEntry[]>, dateUTC: number, entry: CalendarEntry) => {
  if (!map.has(dateUTC)) {
    map.set(dateUTC, []);
  }
  map.get(dateUTC)!.push(entry);
};

/**
 * Same rule the report provider uses for `filteredTransactions`: a transaction is hidden when its
 * category is filtered out. Transactions without a category (transfers, split parents) always show.
 */
const isCategoryExcluded = (transaction: YNABTransaction, excludedCategoryIds: Set<string>) =>
  !!transaction.subCategoryId && excludedCategoryIds.has(transaction.subCategoryId);

/**
 * Group transactions into the days between `start` and `end` (inclusive).
 *
 * @param actualTransactions Real transactions (no split parents, see `allReportableTransactions`)
 * @param scheduledTransactions All scheduled rows (`allScheduledTransactions`), split parents and
 *   their children. Parents carry the recurrence frequency, so dates always come from them.
 * @param excludedAccountIds Account ids the user has filtered OUT in the account filter
 * @param excludedCategoryIds Category ids the user has filtered OUT in the category filter
 * @param includeScheduled Whether to add scheduled occurrences at all
 */
export const groupEntriesByDay = ({
  actualTransactions,
  scheduledTransactions,
  excludedAccountIds,
  excludedCategoryIds = new Set(),
  start,
  end,
  includeScheduled,
}: {
  actualTransactions: YNABTransaction[];
  scheduledTransactions: YNABTransaction[];
  excludedAccountIds: Set<string>;
  excludedCategoryIds?: Set<string>;
  start: Moment;
  end: Moment;
  includeScheduled: boolean;
}) => {
  const startUTC = start.valueOf();
  const endUTC = end.valueOf();
  const entriesByDay = new Map<number, CalendarEntry[]>();

  actualTransactions.forEach((transaction) => {
    if (!transaction.date || excludedAccountIds.has(transaction.accountId)) return;
    if (isCategoryExcluded(transaction, excludedCategoryIds)) return;
    const dateUTC = toDayKey(moment.utc(transaction.date.getUTCTime()));
    if (dateUTC < startUTC || dateUTC > endUTC) return;
    addEntry(entriesByDay, dateUTC, { transaction, isScheduled: false });
  });

  if (includeScheduled) {
    // Look up each scheduled split's parts (children) by their parent's id.
    const childrenByParentId = new Map<string, YNABTransaction[]>();
    scheduledTransactions
      .filter((transaction) => transaction.isScheduledSubTransaction)
      .forEach((child) => {
        const parentId = child.parentEntityId ?? child.parentTransaction?.entityId;
        if (!parentId) return;
        if (!childrenByParentId.has(parentId)) childrenByParentId.set(parentId, []);
        childrenByParentId.get(parentId)!.push(child);
      });

    const isFilteringCategories = excludedCategoryIds.size > 0;

    scheduledTransactions
      .filter((transaction) => !transaction.isScheduledSubTransaction)
      .filter((transaction) => !excludedAccountIds.has(transaction.accountId))
      .forEach((transaction) => {
        // With no category filter, a split shows as one line with its total. With a filter, show
        // only the split's parts in visible categories, so the amounts match what's filtered.
        const children = childrenByParentId.get(transaction.entityId);
        let newEntries: CalendarEntry[];
        if (isFilteringCategories && transaction.isSplit && children?.length) {
          newEntries = children
            .filter((child) => !isCategoryExcluded(child, excludedCategoryIds))
            .map((child) => ({ transaction: child, isScheduled: true, parent: transaction }));
        } else if (isCategoryExcluded(transaction, excludedCategoryIds)) {
          newEntries = [];
        } else {
          newEntries = [{ transaction, isScheduled: true }];
        }
        if (newEntries.length === 0) return;

        // `afterDateUTC` is exclusive, so subtract 1ms to include occurrences on the first day.
        getScheduledOccurrences(transaction, startUTC - 1, end).forEach((dateUTC) => {
          newEntries.forEach((entry) => addEntry(entriesByDay, dateUTC, entry));
        });
      });
  }

  // Within a day, show real transactions before scheduled ones, then biggest amounts first.
  entriesByDay.forEach((entries) => {
    entries.sort((a, b) => {
      if (a.isScheduled !== b.isScheduled) return a.isScheduled ? 1 : -1;
      return Math.abs(netAmount(b.transaction)) - Math.abs(netAmount(a.transaction));
    });
  });

  return entriesByDay;
};

/** Build the calendar grid as an array of weeks, each an array of 7 days. */
export const buildCalendarWeeks = ({
  monthStart,
  today,
  firstDayOfWeek,
  entriesByDay,
}: {
  monthStart: Moment;
  today: Moment;
  firstDayOfWeek: number;
  entriesByDay: Map<number, CalendarEntry[]>;
}): CalendarDay[][] => {
  const { start, end } = getGridRange(monthStart, firstDayOfWeek);
  const todayUTC = toDayKey(today);
  const weeks: CalendarDay[][] = [];

  const current = start.clone();
  while (current.isSameOrBefore(end)) {
    if (weeks.length === 0 || weeks[weeks.length - 1].length === 7) {
      weeks.push([]);
    }
    const dateUTC = current.valueOf();
    const entries = entriesByDay.get(dateUTC) || [];
    weeks[weeks.length - 1].push({
      dateUTC,
      dayOfMonth: current.date(),
      isCurrentMonth: current.month() === monthStart.month(),
      isToday: dateUTC === todayUTC,
      entries,
      total: entries.reduce((sum, entry) => sum + netAmount(entry.transaction), 0),
    });
    current.add(1, 'days');
  }

  return weeks;
};

/** Best label for a row: payee, falling back to the split parent's payee. */
export const getEntryLabel = ({ transaction, parent }: CalendarEntry) =>
  transaction.payeeName ||
  parent?.payeeName ||
  transaction.parentTransaction?.payeeName ||
  '(no payee)';

export const getEntryAmount = netAmount;

export type MonthSummary = {
  income: number; // total money in (positive number)
  expenses: number; // total money out (positive number)
  net: number; // income - expenses
};

/**
 * Add up everything the calendar shows for the days inside the month (not the faded days from
 * the neighbouring months). Uses the already filtered `entriesByDay`, so it follows the account,
 * category and scheduled-transaction settings automatically.
 */
export const summarizeMonth = (
  entriesByDay: Map<number, CalendarEntry[]>,
  monthStart: Moment,
): MonthSummary => {
  const fromUTC = monthStart.clone().startOf('month').valueOf();
  const toUTC = monthStart.clone().endOf('month').startOf('day').valueOf();
  let income = 0;
  let expenses = 0;

  entriesByDay.forEach((entries, dateUTC) => {
    if (dateUTC < fromUTC || dateUTC > toUTC) return;
    entries.forEach(({ transaction }) => {
      const amount = netAmount(transaction);
      if (amount > 0) income += amount;
      else expenses -= amount;
    });
  });

  return { income, expenses, net: income - expenses };
};

/**
 * The combined balance of the selected accounts at the end of the month.
 *
 * - Real transactions: everything dated on or before the month's last day.
 * - Scheduled transactions (only when the month hasn't finished yet): every occurrence due on or
 *   before the month's last day, including overdue ones that haven't been entered yet.
 *
 * Only the account filter applies: an account balance doesn't depend on categories.
 */
export const getEndOfMonthBalance = ({
  actualTransactions,
  scheduledTransactions,
  excludedAccountIds,
  monthStart,
  today,
}: {
  actualTransactions: YNABTransaction[];
  scheduledTransactions: YNABTransaction[];
  excludedAccountIds: Set<string>;
  monthStart: Moment;
  today: Moment;
}) => {
  const monthEnd = monthStart.clone().endOf('month').startOf('day');
  const monthEndUTC = monthEnd.valueOf();
  const isProjected = monthEndUTC >= toDayKey(today);

  let balance = 0;
  actualTransactions.forEach((transaction) => {
    if (!transaction.date || excludedAccountIds.has(transaction.accountId)) return;
    if (toDayKey(moment.utc(transaction.date.getUTCTime())) <= monthEndUTC) {
      balance += netAmount(transaction);
    }
  });

  if (isProjected) {
    scheduledTransactions
      // Parent rows carry the full amount and the repeat schedule; children would double count.
      .filter((transaction) => !transaction.isScheduledSubTransaction)
      .filter((transaction) => !excludedAccountIds.has(transaction.accountId))
      .forEach((transaction) => {
        const occurrences = getScheduledOccurrences(
          transaction,
          Number.NEGATIVE_INFINITY,
          monthEnd,
        );
        balance += occurrences.length * netAmount(transaction);
      });
  }

  return { balance, isProjected };
};
