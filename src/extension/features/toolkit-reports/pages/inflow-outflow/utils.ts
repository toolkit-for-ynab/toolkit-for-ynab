import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';

/** Parallel arrays, one entry per month, indexed alongside `monthKeys` (ISO first-of-month). */
export type MonthlyFlows = {
  monthKeys: string[];
  inflows: number[];
  outflows: number[];
};

type MonthTotals = { inflows: number; outflows: number };

const NO_FLOW: MonthTotals = { inflows: 0, outflows: 0 };

function toMonthlyFlows(totalsByMonth: Map<string, MonthTotals>): MonthlyFlows {
  const monthKeys = [...totalsByMonth.keys()];

  return {
    monthKeys,
    inflows: monthKeys.map((monthKey) => totalsByMonth.get(monthKey)!.inflows),
    outflows: monthKeys.map((monthKey) => totalsByMonth.get(monthKey)!.outflows),
  };
}

/** Transfers between two on-budget accounts move money within the budget, not in or out of it. */
function isBudgetInternal(transaction: YNABTransaction) {
  return transaction.isOnBudgetTransfer;
}

/** Buckets transactions by month, splitting each month by sign; outflows stay negative. */
export function aggregateMonthlyFlows(transactions: YNABTransaction[]): MonthlyFlows {
  const totalsByMonth = new Map<string, MonthTotals>();

  for (const transaction of transactions) {
    if (isBudgetInternal(transaction)) {
      continue;
    }

    const monthKey = transaction.date.clone().startOfMonth().toISOString();
    const totals = totalsByMonth.get(monthKey) ?? { ...NO_FLOW };

    if (transaction.amount > 0) {
      totals.inflows += transaction.amount;
    } else {
      totals.outflows += transaction.amount;
    }

    totalsByMonth.set(monthKey, totals);
  }

  return toMonthlyFlows(totalsByMonth);
}

/** Reindexes onto `allMonthKeys`, carrying the previous month into months with no transactions. */
export function fillMissingMonths(flows: MonthlyFlows, allMonthKeys: string[]): MonthlyFlows {
  const totalsByMonth = new Map<string, MonthTotals>();
  let carried: MonthTotals = NO_FLOW;

  for (const monthKey of allMonthKeys) {
    const index = flows.monthKeys.indexOf(monthKey);
    carried =
      index === -1 ? carried : { inflows: flows.inflows[index], outflows: flows.outflows[index] };
    totalsByMonth.set(monthKey, carried);
  }

  return toMonthlyFlows(totalsByMonth);
}

/** Outflows are negative, so the month's net is a sum rather than a subtraction. */
export function calculateNets(flows: MonthlyFlows): number[] {
  return flows.inflows.map((inflow, index) => inflow + flows.outflows[index]);
}

/** Share of inflow left unspent, 0–1; a month that overspent reports 0 to stay on the axis. */
export function calculateSavingsRates(flows: MonthlyFlows): number[] {
  return flows.inflows.map((inflow, index) => {
    const outflow = Math.abs(flows.outflows[index]);
    if (inflow <= 0 || outflow > inflow) {
      return 0;
    }

    return 1 - outflow / inflow;
  });
}
