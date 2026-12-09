import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import random from './random';
import moment, { Moment } from 'moment';
import { toUTCMoment } from 'toolkit/extension/utils/ynab';
import { ReportContextType } from '../../common/components/report-context';

function getWeekNumber(date: Moment) {
  return date.diff(moment([1970, 0, 1]).utc(), 'week');
}

/** Empty rather than throwing: `Array(n)` rejects a negative, fractional or NaN length. */
function range(start: number, end: number) {
  const length = end - start + 1;
  if (!Number.isInteger(length) || length <= 0) {
    return [];
  }

  return Array.from({ length }, (_unused, offset) => offset + start);
}

function makeWeeks(transactions: YNABTransaction[]): Record<number, number> {
  const totalsByWeek = new Map<number, number>();
  let firstWeek = Infinity;
  let lastWeek = -Infinity;

  for (const transaction of transactions) {
    const week = getWeekNumber(toUTCMoment(transaction.date));
    // An undated or malformed transaction yields NaN, which would poison the week range.
    if (!Number.isFinite(week)) {
      continue;
    }

    firstWeek = Math.min(firstWeek, week);
    lastWeek = Math.max(lastWeek, week);

    if (transaction.payeeName === 'Starting Balance') {
      continue;
    }

    const net = transaction.inflow - transaction.outflow;
    totalsByWeek.set(week, (totalsByWeek.get(week) ?? 0) + net);
  }

  // Weeks with no activity stay in the series as zeroes: the forecast samples them too.
  return Object.fromEntries(
    range(firstWeek, lastWeek).map((week) => [week, totalsByWeek.get(week) ?? 0]),
  );
}

function calculateNetWorth(transactions: YNABTransaction[]) {
  return transactions?.reduce((acc, t) => acc + t.inflow - t.outflow, 0) || 0;
}

function generateForecast(weeks: Record<number | string, number>, netWorth: number) {
  const weekKeys = Object.keys(weeks);
  const tenYears = Array.from({ length: 10 * 52 }, () => null);

  return tenYears.reduce((accumulator, _, i) => {
    if (!weekKeys.length) return [...accumulator, 0];
    const prev = i > 0 ? accumulator[i - 1] : netWorth;
    if (Number.isNaN(prev)) {
      throw new Error('Not a number');
    }
    const randKey = random(weekKeys);
    return [...accumulator, prev + weeks[randKey]];
  }, [] as number[]);
}

export function generateForecasts(
  transactions: YNABTransaction[],
  allReportableTransactions: YNABTransaction[],
  filters: ReportContextType['filters'],
) {
  const weeks = makeWeeks(transactions);
  const netWorth = calculateNetWorth(
    allReportableTransactions.filter((t) => !filters?.accountFilterIds.has(t.accountId)),
  );

  return range(0, 99)
    .map(() => generateForecast(weeks, netWorth))
    .sort((a, b) => b[b.length - 1] - a[a.length - 1]);
}
