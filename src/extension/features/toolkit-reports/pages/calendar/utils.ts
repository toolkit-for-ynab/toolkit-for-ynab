import moment from 'moment';
import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';

/**
 * Minimal transaction shape the calendar needs. `YNABTransaction` satisfies it,
 * and tests can build plain objects with a stubbed `date.getUTCTime()`.
 * Amounts are YNAB milli-dollars, so positive amounts are inflows and
 * negative amounts are outflows (matching `inflow-outflow/utils.ts`).
 */
export type CalendarTransaction = Pick<YNABTransaction, 'amount' | 'date'> &
  Partial<Pick<YNABTransaction, 'isOnBudgetTransfer'>>;

export type DailyTotals<T extends CalendarTransaction = YNABTransaction> = {
  /** UTC day key, `YYYY-MM-DD`. */
  dateKey: string;
  /** Sum of positive amounts for the day (>= 0). */
  inflow: number;
  /** Sum of negative amounts for the day (<= 0). */
  outflow: number;
  net: number;
  transactions: T[];
};

export type YearMonth = {
  year: number;
  /** 1-12 */
  month: number;
};

export type CalendarDay<T extends CalendarTransaction = YNABTransaction> = DailyTotals<T> & {
  dayOfMonth: number;
  /** 0 = Sunday, 6 = Saturday. */
  weekday: number;
  inMonth: boolean;
  isToday: boolean;
};

export type MonthTotals = {
  inflow: number;
  outflow: number;
  net: number;
  transactionCount: number;
};

export function dateKeyFromUTCTime(utcTime: number): string | null {
  if (!Number.isFinite(utcTime)) {
    return null;
  }

  const date = moment.utc(utcTime);
  return date.isValid() ? date.format('YYYY-MM-DD') : null;
}

/**
 * Buckets transactions by UTC day, splitting each day by sign.
 * Transfers between on-budget accounts are excluded, as in the other
 * reports, because they move money within the budget rather than in or out.
 */
export function aggregateDailyTotals<T extends CalendarTransaction>(
  transactions: readonly T[],
): Map<string, DailyTotals<T>> {
  const totalsByDay = new Map<string, DailyTotals<T>>();

  for (const transaction of transactions) {
    if (transaction.isOnBudgetTransfer) {
      continue;
    }

    const dateKey = dateKeyFromUTCTime(transaction.date.getUTCTime());
    if (!dateKey) {
      continue;
    }

    const totals = totalsByDay.get(dateKey) ?? {
      dateKey,
      inflow: 0,
      outflow: 0,
      net: 0,
      transactions: [],
    };

    if (transaction.amount > 0) {
      totals.inflow += transaction.amount;
    } else if (transaction.amount < 0) {
      totals.outflow += transaction.amount;
    }
    totals.net = totals.inflow + totals.outflow;
    totals.transactions.push(transaction);
    totalsByDay.set(dateKey, totals);
  }

  for (const totals of totalsByDay.values()) {
    totals.transactions.sort((a, b) => a.date.getUTCTime() - b.date.getUTCTime());
  }

  return totalsByDay;
}

export function shiftYearMonth(yearMonth: YearMonth, deltaMonths: number): YearMonth {
  const shifted = moment.utc([yearMonth.year, yearMonth.month - 1, 1]).add(deltaMonths, 'months');

  return { year: shifted.year(), month: shifted.month() + 1 };
}

export function compareYearMonths(a: YearMonth, b: YearMonth): number {
  return (a.year - b.year) * 12 + (a.month - b.month);
}

export function clampYearMonth(yearMonth: YearMonth, min: YearMonth, max: YearMonth): YearMonth {
  if (compareYearMonths(min, max) > 0) {
    return yearMonth;
  }

  if (compareYearMonths(yearMonth, min) < 0) {
    return { ...min };
  }

  if (compareYearMonths(yearMonth, max) > 0) {
    return { ...max };
  }

  return { ...yearMonth };
}

export function yearMonthFromUTCTime(utcTime: number): YearMonth | null {
  if (!Number.isFinite(utcTime)) {
    return null;
  }

  const date = moment.utc(utcTime);
  if (!date.isValid()) {
    return null;
  }

  return { year: date.year(), month: date.month() + 1 };
}

/**
 * Month to show when the report first opens: the current month clamped into
 * the active date-filter range, so the calendar never opens on an empty
 * month outside the range the user asked for.
 */
export function initialViewedMonth(
  fromUTCTime: number,
  toUTCTime: number,
  todayUTCTime: number,
): YearMonth | null {
  const today = yearMonthFromUTCTime(todayUTCTime);
  const from = yearMonthFromUTCTime(fromUTCTime);
  const to = yearMonthFromUTCTime(toUTCTime);

  if (!today) {
    return to ?? from;
  }

  if (from && to) {
    return clampYearMonth(today, from, to);
  }

  return today;
}

export type BuildCalendarWeeksOptions<T extends CalendarTransaction> = {
  /** 0 = Sunday (default), 6 = Saturday. */
  weekStartsOn?: number;
  todayKey?: string | null;
  dailyTotals?: Map<string, DailyTotals<T>>;
};

/**
 * Weeks covering the given month. Leading/trailing cells from neighbouring
 * months are included and marked `inMonth: false` so the grid stays rectangular;
 * they still carry any totals for those days.
 */
export function buildCalendarWeeks<T extends CalendarTransaction = YNABTransaction>(
  year: number,
  month: number,
  options: BuildCalendarWeeksOptions<T> = {},
): CalendarDay<T>[][] {
  const { weekStartsOn = 0, todayKey = dateKeyFromUTCTime(Date.now()), dailyTotals } = options;
  const firstOfMonth = moment.utc([year, month - 1, 1]);
  const leadingPadding = (firstOfMonth.day() - weekStartsOn + 7) % 7;
  const weekCount = Math.ceil((leadingPadding + firstOfMonth.daysInMonth()) / 7);
  const cursor = firstOfMonth.clone().subtract(leadingPadding, 'days');

  const weeks: CalendarDay<T>[][] = [];
  for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
    const week: CalendarDay<T>[] = [];
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const dateKey = cursor.format('YYYY-MM-DD');
      const totals = dailyTotals?.get(dateKey);

      week.push({
        dateKey,
        dayOfMonth: cursor.date(),
        weekday: cursor.day(),
        inMonth: cursor.month() === month - 1 && cursor.year() === year,
        isToday: dateKey === todayKey,
        inflow: totals?.inflow ?? 0,
        outflow: totals?.outflow ?? 0,
        net: totals?.net ?? 0,
        transactions: totals?.transactions ?? [],
      });

      cursor.add(1, 'days');
    }
    weeks.push(week);
  }

  return weeks;
}

/** Totals for the viewed month only; neighbouring-month padding cells are excluded. */
export function sumMonthTotals<T extends CalendarTransaction>(
  weeks: readonly (readonly CalendarDay<T>[])[],
): MonthTotals {
  const totals: MonthTotals = { inflow: 0, outflow: 0, net: 0, transactionCount: 0 };

  for (const week of weeks) {
    for (const day of week) {
      if (!day.inMonth) {
        continue;
      }
      totals.inflow += day.inflow;
      totals.outflow += day.outflow;
      totals.transactionCount += day.transactions.length;
    }
  }

  totals.net = totals.inflow + totals.outflow;
  return totals;
}
