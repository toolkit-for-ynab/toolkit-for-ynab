import { runCashFlowProjection, interpretYnabGoalCadence } from './projectionEngine';
import type {
  ProjectionSettings,
  YnabAccount,
  YnabCategoryGoal,
  YnabScheduledTransaction,
} from './types';

const baseAccounts: YnabAccount[] = [
  {
    id: 'acc-chk',
    name: 'Checking',
    type: 'checking',
    balance: 50000,
    closed: false,
    on_budget: true,
    includedInProjection: true,
  },
  {
    id: 'acc-sav',
    name: 'Savings',
    type: 'savings',
    balance: 10000,
    closed: false,
    on_budget: true,
    includedInProjection: true,
  },
  {
    id: 'acc-cc',
    name: 'Visa Card',
    type: 'creditCard',
    balance: -500,
    closed: false,
    on_budget: true,
    includedInProjection: false,
  },
];

const baseSettings: ProjectionSettings = {
  horizonDays: 365,
  startDate: '2026-12-07',
  safetyBuffer: 1000,
  deductScheduledFromGoals: true,
  includeGoalsInCashFlow: true,
  defaultGoalDistribution: 'ynab_cadence',
  primaryAccountOnly: false,
};

describe('Cash Flow Projection Engine', () => {
  it('apportions To-Go balance across remaining unallocated months and stops at target date', () => {
    const cadence = interpretYnabGoalCadence({
      name: 'Education',
      goal_type: 'TBD',
      goal_target_month: '2027-08-01',
      isApportioned: true,
    });

    const educationGoal: YnabCategoryGoal = {
      id: 'goal-edu',
      category_group_name: 'Savings',
      name: 'Education',
      budgeted: 1459,
      activity: 0,
      balance: 1459,
      goal_type: 'TBD',
      goal_target: 3648.71,
      goal_total_target: 30000,
      goal_to_go: 25541,
      isApportioned: true,
      monthlyAllocated: {
        '2026-12': 1459,
        '2027-01': 3000,
      },
      goal_target_month: '2027-08-01',
      ynabCadenceLabel: cadence.label,
      ynabCadenceType: cadence.type,
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const { daily } = runCashFlowProjection(baseAccounts, [], [educationGoal], [], baseSettings);
    const goalEvents = daily.flatMap((d) => d.events.filter((e) => e.type === 'goal'));

    expect(goalEvents).toHaveLength(9);
    expect(Math.abs(goalEvents[0].amount)).toBe(1459);
    expect(Math.abs(goalEvents[1].amount)).toBe(3000);
    goalEvents.slice(2).forEach((ev) => {
      expect(Math.abs(ev.amount)).toBeCloseTo(3648.71, 2);
    });
    expect(goalEvents.some((ev) => ev.date > '2027-08-31')).toBe(false);
  });

  it('stops non-repeating NEED goals on their exact target day and keeps repeating goals active', () => {
    const giftsGoal: YnabCategoryGoal = {
      id: 'goal-gifts',
      category_group_name: 'Gifts',
      name: 'Gifts',
      budgeted: 0,
      activity: 0,
      balance: 0,
      goal_type: 'NEED',
      goal_target: 1250,
      goal_total_target: 2500,
      isApportioned: true,
      goal_target_month: '2027-01-08',
      goal_day: 8,
      goal_cadence: 0,
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const repeatingAnnualGoal: YnabCategoryGoal = {
      id: 'goal-ins',
      category_group_name: 'Bills',
      name: 'RP Insurance',
      budgeted: 0,
      activity: 0,
      balance: 0,
      goal_type: 'NEED',
      goal_target: 270.83,
      goal_total_target: 3250,
      isApportioned: true,
      isRepeatingCycle: true,
      goal_cadence: 13,
      goal_cadence_frequency: 1,
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const { daily } = runCashFlowProjection(
      baseAccounts,
      [],
      [giftsGoal, repeatingAnnualGoal],
      [],
      baseSettings,
    );

    const giftEvents = daily.flatMap((d) =>
      d.events.filter((e) => e.type === 'goal' && e.categoryName === 'Gifts'),
    );
    const insEvents = daily.flatMap((d) =>
      d.events.filter((e) => e.type === 'goal' && e.categoryName === 'RP Insurance'),
    );

    expect(giftEvents.map((e) => e.date)).toEqual(['2026-12-08', '2027-01-08']);
    expect(insEvents).toHaveLength(12);
  });

  it('deducts matching scheduled transactions (including credit card charges) without double counting', () => {
    const internetGoal: YnabCategoryGoal = {
      id: 'goal-net',
      category_group_name: 'Bills',
      name: 'Internet',
      budgeted: 100,
      activity: 0,
      balance: 100,
      goal_type: 'NEED',
      goal_target: 100,
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const scheduledCcTx: YnabScheduledTransaction = {
      id: 'tx-net',
      date_first: '2026-12-15',
      date_next: '2026-12-15',
      frequency: 'monthly',
      amount: -100,
      payee_name: 'ISP',
      category_id: 'goal-net',
      category_name: 'Internet',
      account_id: 'acc-cc',
      account_name: 'Visa Card',
      enabled: true,
    };

    const { daily } = runCashFlowProjection(baseAccounts, [scheduledCcTx], [internetGoal], [], {
      ...baseSettings,
      horizonDays: 30,
    });

    const goalEvents = daily.flatMap((d) => d.events.filter((e) => e.type === 'goal'));
    expect(goalEvents).toHaveLength(0);
  });

  it('treats transfers between included liquid accounts as net $0.00', () => {
    const transferTx: YnabScheduledTransaction = {
      id: 'tx-xfer',
      date_first: '2026-12-20',
      date_next: '2026-12-20',
      frequency: 'never',
      amount: -500,
      payee_name: 'Transfer : Savings',
      account_id: 'acc-chk',
      account_name: 'Checking',
      transfer_account_id: 'acc-sav',
      transfer_account_name: 'Savings',
      enabled: true,
    };

    const { daily, summary } = runCashFlowProjection(baseAccounts, [transferTx], [], [], {
      ...baseSettings,
      horizonDays: 30,
      includeGoalsInCashFlow: false,
    });

    const xferEvent = daily.flatMap((d) => d.events).find((e) => e.isInternalTransfer);
    expect(xferEvent).toBeDefined();
    expect(xferEvent?.amount).toBe(0);
    expect(summary.endingBalance).toBe(summary.startingBalance);
  });

  it('projects targetless Assigned categories using remaining unspent balance without leaking into unallocated months', () => {
    const clothingCategory: YnabCategoryGoal = {
      id: 'cat-clothing',
      category_group_name: 'Personal',
      name: 'Clothing',
      budgeted: 250,
      activity: -100,
      balance: 150,
      goal_type: null,
      goal_target: 0,
      monthlyAllocated: {
        '2026-12': 250,
        '2027-01': 200,
      },
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const { daily } = runCashFlowProjection(baseAccounts, [], [clothingCategory], [], {
      ...baseSettings,
      horizonDays: 90,
    });

    const clothingEvents = daily.flatMap((d) =>
      d.events.filter((e) => e.type === 'goal' && e.categoryName === 'Clothing'),
    );

    expect(clothingEvents).toHaveLength(2);
    expect(clothingEvents[0].date.slice(0, 7)).toBe('2026-12');
    expect(Math.abs(clothingEvents[0].amount)).toBe(150);
    expect(clothingEvents[1].date.slice(0, 7)).toBe('2027-01');
    expect(Math.abs(clothingEvents[1].amount)).toBe(200);
  });

  it('deducts current-month recorded activity and scheduled outflows from monthly targets', () => {
    const groceriesGoal: YnabCategoryGoal = {
      id: 'goal-groceries',
      category_group_name: 'Everyday',
      name: 'Groceries',
      budgeted: 800,
      activity: -350,
      balance: 450,
      goal_type: 'NEED',
      goal_target: 800,
      monthlyAllocated: {
        '2026-12': 800,
      },
      enabled: true,
      includeAsCashFlow: true,
      distributionMode: 'ynab_cadence',
    };

    const scheduledGroceryOrder: YnabScheduledTransaction = {
      id: 'tx-grocery',
      date_first: '2026-12-20',
      date_next: '2026-12-20',
      frequency: 'never',
      amount: -100,
      payee_name: 'Grocery Delivery',
      category_id: 'goal-groceries',
      category_name: 'Groceries',
      account_id: 'acc-chk',
      account_name: 'Checking',
      enabled: true,
    };

    const { daily } = runCashFlowProjection(
      baseAccounts,
      [scheduledGroceryOrder],
      [groceriesGoal],
      [],
      { ...baseSettings, horizonDays: 60 },
    );

    const goalEvents = daily.flatMap((d) =>
      d.events.filter((e) => e.type === 'goal' && e.categoryName === 'Groceries'),
    );

    expect(goalEvents).toHaveLength(2);
    expect(goalEvents[0].date.slice(0, 7)).toBe('2026-12');
    expect(Math.abs(goalEvents[0].amount)).toBe(350);
    expect(goalEvents[1].date.slice(0, 7)).toBe('2027-01');
    expect(Math.abs(goalEvents[1].amount)).toBe(800);
  });
});
