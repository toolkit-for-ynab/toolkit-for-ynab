export type AccountType = 'checking' | 'savings' | 'creditCard' | 'cash' | 'other';

export interface YnabAccount {
  id: string;
  name: string;
  type: AccountType;
  balance: number; // in dollars (e.g. 4500.50)
  cleared_balance?: number;
  uncleared_balance?: number;
  closed: boolean;
  on_budget: boolean;
  includedInProjection: boolean;
}

export type RecurrenceFrequency =
  | 'never'
  | 'daily'
  | 'weekly'
  | 'everyOtherWeek'
  | 'twiceAMonth'
  | 'every4Weeks'
  | 'monthly'
  | 'everyOtherMonth'
  | 'every3Months'
  | 'every4Months'
  | 'twiceAYear'
  | 'yearly'
  | 'everyOtherYear';

export interface YnabScheduledTransaction {
  id: string;
  date_first: string; // YYYY-MM-DD
  date_next: string; // YYYY-MM-DD
  frequency: RecurrenceFrequency;
  amount: number; // in dollars (positive = inflow, negative = outflow)
  memo?: string;
  payee_name: string;
  category_id?: string;
  category_name?: string;
  account_id: string;
  account_name: string;
  transfer_account_id?: string;
  transfer_account_name?: string;
  enabled: boolean;
  isWhatIf?: boolean;
  split_categories?: Array<{
    category_id?: string;
    category_name?: string;
    amount: number;
  }>;
}

export type GoalType = 'TB' | 'TBD' | 'MF' | 'NEED' | 'DEBT';

export type GoalDistribution =
  | 'ynab_cadence'
  | 'due_date'
  | 'end_of_month'
  | 'spread_weekly'
  | 'spread_daily';

export type YnabCadenceType =
  | 'weekly'
  | 'monthly_due_date'
  | 'monthly_end_of_month'
  | 'yearly'
  | 'by_date'
  | 'as_needed';

export interface YnabCategoryGoal {
  id: string;
  category_group_name: string;
  name: string;
  budgeted: number; // assigned this month in dollars
  activity: number; // spent this month in dollars
  balance: number; // available in dollars
  goal_type: GoalType | null;
  goal_target: number; // target amount in dollars
  goal_target_month?: string; // YYYY-MM-DD
  goal_day?: number; // e.g. 1st or 15th, or 0-6 for day of week in weekly goals
  goal_cadence?: number; // YNAB cadence: 1 = Monthly, 2 = Weekly, 13 = Yearly, 0 = By Date/None
  goal_cadence_frequency?: number; // multiplier: e.g. 1 = every week/month, 2 = every 2 weeks/months
  goal_creation_month?: string;
  goal_total_target?: number;
  goal_underfunded?: number;
  goal_to_go?: number;
  isApportioned?: boolean;
  isRepeatingCycle?: boolean;
  monthlyAllocated?: Record<string, number>;
  ynabCadenceLabel?: string; // Human-readable string from YNAB (e.g. "Weekly (Fridays)", "Monthly on 1st")
  ynabCadenceType?: YnabCadenceType;
  enabled: boolean;
  includeAsCashFlow: boolean;
  distributionMode: GoalDistribution;
}

export interface WhatIfTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // in dollars (positive = inflow, negative = outflow)
  payee_name: string;
  category_name?: string;
  account_id: string;
  transfer_account_id?: string;
  transfer_account_name?: string;
  memo?: string;
  enabled: boolean;
  frequency?: RecurrenceFrequency;
}

export interface ProjectedEvent {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'scheduled' | 'goal' | 'what_if';
  title: string;
  categoryName?: string;
  accountId?: string;
  accountName?: string;
  amount: number; // positive = inflow, negative = outflow, 0 for internal transfer or card accrual
  isDeductedBySchedule?: boolean;
  isInternalTransfer?: boolean;
  isCreditCardAccrual?: boolean; // Expense charged to credit card; no cash impact until payment day
  isCreditCardPayment?: boolean; // Cash outflow from Chequing paying credit card statement
  cardName?: string;
  transferDetails?: {
    sourceAccountId: string;
    sourceAccountName: string;
    targetAccountId: string;
    targetAccountName: string;
    isSourceIncluded: boolean;
    isTargetIncluded: boolean;
    transferAmount: number;
  };
}

export interface CreditCardCharge {
  id: string;
  date: string;
  payee: string;
  amount: number; // positive dollar representation of charge (e.g. 22.99)
  category?: string;
  frequency?: RecurrenceFrequency;
}

export interface ProjectedPaymentOccurrence {
  date: string;
  amount: number;
  sourceAccountId: string;
  sourceAccountName: string;
  cycleNumber: number;
  projectedBankBalanceOnDueDate?: number;
  isCovered: boolean;
}

export interface CreditCardObligation {
  cardAccount: YnabAccount;
  currentBalance: number; // positive amount owed (e.g. 680.40)
  scheduledPaymentTx?: YnabScheduledTransaction;
  sourceCheckingAccount?: YnabAccount;
  nextPaymentDate?: string; // YYYY-MM-DD
  scheduledPaymentAmount: number; // currently scheduled in Chequing
  accumulatedChargesBeforePayment: number; // charges on this card before payment date
  projectedStatementPayoff: number; // currentBalance + accumulatedChargesBeforePayment
  variance: number; // projectedStatementPayoff - scheduledPaymentAmount
  upcomingCardCharges: CreditCardCharge[];
  projectedCheckingBalanceOnDueDate?: number;
  isFullyCovered: boolean;
  upcomingPaymentOccurrences: ProjectedPaymentOccurrence[];
}

export interface DailyProjection {
  date: string; // YYYY-MM-DD
  displayDate: string; // e.g. "Oct 15"
  dayOfWeek: string; // e.g. "Wed"
  dayNumber: number;
  inflows: number;
  outflows: number;
  netChange: number;
  startingBalance: number;
  endingBalance: number;
  events: ProjectedEvent[];
  isBelowBuffer: boolean;
  isNegative: boolean;
  isLowestPoint?: boolean;
}

export interface ProjectionSettings {
  horizonDays: number; // e.g. 30, 60, 90, 180, 365
  startDate: string; // YYYY-MM-DD
  safetyBuffer: number; // e.g. 1000
  deductScheduledFromGoals: boolean; // if true, don't double count category target if scheduled tx exists
  includeGoalsInCashFlow: boolean;
  defaultGoalDistribution: GoalDistribution;
  primaryAccountOnly: boolean;
}

export interface ProjectionSummary {
  startingBalance: number;
  endingBalance: number;
  lowestBalance: number;
  lowestDate: string;
  highestBalance: number;
  highestDate: string;
  totalInflows: number;
  totalOutflows: number;
  netChange: number;
  daysBelowBuffer: number;
  daysNegative: number;
  burnRatePerDay: number;
  safeDaysRemaining: number | 'inf';
}
