import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import type { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';

/** Splits carry their date on the parent in some YNAB collections. */
type DatedSpend = Pick<YNABTransaction, 'amount' | 'isTombstone'> & {
  date?: DateWithoutTime;
  transaction?: { date?: DateWithoutTime };
};

export type PacingStatus = 'under' | 'near' | 'over';

/** Everything the badge renders for one category group, in milliunits. */
export type GroupPacing = {
  spent: number;
  cap: number;
  remaining: number;
  capUsedRatio: number;
  monthElapsedRatio: number;
  dailySafeToSpend: number;
  status: PacingStatus;
};

/** Over pace by more than this reads as red rather than amber. */
const OVER_PACE_TOLERANCE = 0.1;

/** Activity is negative for spending, so a group's spend is the magnitude of its outflow. */
export function spentFromActivity(activities: number[]): number {
  const net = activities.reduce((total, activity) => total + activity, 0);
  return net < 0 ? -net : 0;
}

/** Share of the month gone, counting today as elapsed so day 1 is not treated as zero. */
export function monthElapsedRatio(dayOfMonth: number, daysInMonth: number): number {
  if (daysInMonth <= 0) {
    return 1;
  }

  return Math.min(1, Math.max(0, dayOfMonth / daysInMonth));
}

/** What is left to spend, spread over the days still to come including today. */
export function dailySafeToSpend(cap: number, spent: number, remainingDays: number): number {
  if (remainingDays <= 0) {
    return 0;
  }

  return Math.max(0, (cap - spent) / remainingDays);
}

export function pacingStatus(capUsedRatio: number, elapsedRatio: number): PacingStatus {
  // Exactly at the cap counts as over: nothing is left, whatever the calendar says.
  if (capUsedRatio >= 1 || capUsedRatio > elapsedRatio + OVER_PACE_TOLERANCE) {
    return 'over';
  }

  return capUsedRatio > elapsedRatio ? 'near' : 'under';
}

/** Cap derived from the targets already set on the group's categories. */
export function capFromTargets(targets: number[]): number {
  return targets.reduce((total, target) => total + Math.max(0, target), 0);
}

/**
 * Cap derived from recent actual spend, cut by `reduction` (0–1).
 * @param monthlySpends positive spend magnitudes
 */
export function capFromTrailingAverage(monthlySpends: number[], reduction: number): number {
  if (!monthlySpends.length) {
    return 0;
  }

  const total = monthlySpends.reduce((sum, spend) => sum + spend, 0);
  const average = total / monthlySpends.length;
  return Math.max(0, average * (1 - Math.min(1, Math.max(0, reduction))));
}

export function buildGroupPacing({
  spent,
  cap,
  dayOfMonth,
  daysInMonth,
}: {
  spent: number;
  cap: number;
  dayOfMonth: number;
  daysInMonth: number;
}): GroupPacing {
  const elapsedRatio = monthElapsedRatio(dayOfMonth, daysInMonth);
  const capUsedRatio = cap > 0 ? spent / cap : 0;
  const remainingDays = Math.max(0, daysInMonth - dayOfMonth + 1);

  return {
    spent,
    cap,
    remaining: cap - spent,
    capUsedRatio,
    monthElapsedRatio: elapsedRatio,
    dailySafeToSpend: dailySafeToSpend(cap, spent, remainingDays),
    status: pacingStatus(capUsedRatio, elapsedRatio),
  };
}

/** Net spend for each `YYYY-MM` key, as positive magnitudes in the order given. */
export function spendByMonth(transactions: DatedSpend[], monthKeys: string[]): number[] {
  const totals = new Map(monthKeys.map((key) => [key, 0]));
  transactions.forEach(({ amount, date, isTombstone, transaction }) => {
    const key = (date ?? transaction?.date)?.format('YYYY-MM');
    const total = key === undefined ? undefined : totals.get(key);
    if (key !== undefined && total !== undefined && !isTombstone) {
      totals.set(key, total + (amount ?? 0));
    }
  });

  return monthKeys.map((key) => Math.max(0, -(totals.get(key) ?? 0)));
}

export function hasHistoryBefore(
  transactions: Pick<YNABTransaction, 'date' | 'isTombstone'>[],
  month: DateWithoutTime,
): boolean {
  return transactions.some(({ date, isTombstone }) => !isTombstone && date?.isBefore(month));
}
