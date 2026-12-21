import {
  YnabAccount,
  YnabScheduledTransaction,
  YnabCategoryGoal,
  WhatIfTransaction,
  ProjectionSettings,
  DailyProjection,
  ProjectedEvent,
  ProjectionSummary,
  RecurrenceFrequency,
  YnabCadenceType,
  GoalDistribution,
  CreditCardObligation,
  CreditCardCharge,
  ProjectedPaymentOccurrence,
} from './types';

// Format helper
export function formatDateISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateISO(str: string): Date {
  if (!str) return new Date();
  const clean = str.split('T')[0];
  const parts = clean.split('-').map(Number);
  const y = parts[0] || new Date().getFullYear();
  const m = (parts[1] || 1) - 1;
  const d = parts[2] || 1;
  return new Date(y, m, d);
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function addMonthsSafe(baseDate: Date, months: number, preferredDay?: number): Date {
  const year = baseDate.getFullYear();
  const month = baseDate.getMonth() + months;
  const targetYear = Math.floor(month / 12) + year;
  const targetMonth = ((month % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const day = Math.min(preferredDay ?? baseDate.getDate(), daysInTargetMonth);
  return new Date(targetYear, targetMonth, day);
}

export function addMonths(date: Date, months: number): Date {
  return addMonthsSafe(date, months);
}

export function normalizeFrequency(freq: string | undefined): RecurrenceFrequency {
  if (!freq) return 'monthly';
  const clean = String(freq)
    .toLowerCase()
    .replace(/[\s_\-]+/g, '');
  if (clean === 'never' || clean === 'oneoff' || clean === 'none') return 'never';
  if (clean === 'daily' || clean === 'day' || clean === 'everyday') return 'daily';
  if (clean === 'weekly' || clean === 'week' || clean === 'everyweek') return 'weekly';
  if (
    clean === 'everyotherweek' ||
    clean === 'every2weeks' ||
    clean === 'biweekly' ||
    clean === 'fortnightly'
  )
    return 'everyOtherWeek';
  if (clean === 'twiceamonth' || clean === 'semimonthly' || clean === 'bimonthly2')
    return 'twiceAMonth';
  if (clean === 'every4weeks' || clean === 'everyfourweeks') return 'every4Weeks';
  if (clean === 'monthly' || clean === 'month' || clean === 'everymonth') return 'monthly';
  if (clean === 'everyothermonth' || clean === 'every2months' || clean === 'bimonthly')
    return 'everyOtherMonth';
  if (clean === 'every3months' || clean === 'quarterly' || clean === 'everyquarter')
    return 'every3Months';
  if (clean === 'every4months') return 'every4Months';
  if (
    clean === 'twiceayear' ||
    clean === 'every6months' ||
    clean === 'semiannual' ||
    clean === 'semiannually'
  )
    return 'twiceAYear';
  if (clean === 'yearly' || clean === 'annual' || clean === 'annually' || clean === 'everyyear')
    return 'yearly';
  if (clean === 'everyotheryear' || clean === 'every2years') return 'everyOtherYear';
  return 'monthly';
}

export function formatDisplayDate(dateStr: string): string {
  const d = parseDateISO(dateStr);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDayOfWeek(dateStr: string): string {
  const d = parseDateISO(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const WEEKDAY_PLURALS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
];

export function getWeekdayName(dayIndex: number): string {
  return WEEKDAY_NAMES[dayIndex] || 'Friday';
}

export function interpretYnabGoalCadence(goal: Partial<YnabCategoryGoal>): {
  type: YnabCadenceType;
  label: string;
  shortLabel: string;
  cadenceDescription: string;
} {
  // If already explicitly provided on goal
  if (goal.ynabCadenceType && goal.ynabCadenceLabel) {
    return {
      type: goal.ynabCadenceType,
      label: goal.ynabCadenceLabel,
      shortLabel: goal.ynabCadenceLabel,
      cadenceDescription: goal.ynabCadenceLabel,
    };
  }

  const { goal_type, goal_cadence, goal_cadence_frequency, goal_day, goal_target_month } = goal;

  // 0. Targetless category included via Plan Assigned (budgeted) amounts
  if (!goal_type) {
    return {
      type: 'monthly_end_of_month',
      label: 'Assigned Budget',
      shortLabel: 'Assigned',
      cadenceDescription: 'Plan Assigned budget (adjusted for current-month activity)',
    };
  }

  // 1. Weekly target (goal_cadence === 2 or weekly NEED)
  if (goal_cadence === 2) {
    const dow = typeof goal_day === 'number' && goal_day >= 0 && goal_day <= 6 ? goal_day : 5; // default Friday
    const dayName = WEEKDAY_PLURALS[dow];
    const isBiweekly = goal_cadence_frequency === 2;
    const label = isBiweekly ? `Every 2 Weeks (${dayName})` : `Weekly on ${dayName}`;
    const shortLabel = isBiweekly
      ? `Bi-weekly (${WEEKDAY_NAMES[dow].slice(0, 3)})`
      : `Weekly (${WEEKDAY_NAMES[dow].slice(0, 3)})`;
    return {
      type: 'weekly',
      label,
      shortLabel,
      cadenceDescription: `Repeats ${isBiweekly ? 'every other week' : 'every week'} on ${dayName}`,
    };
  }

  // 2. Target by Date / Yearly / Multi-month apportioned goals
  if (
    goal.isApportioned ||
    goal_cadence === 13 ||
    goal_type === 'TBD' ||
    (goal_cadence === 1 &&
      typeof goal_cadence_frequency === 'number' &&
      goal_cadence_frequency > 1) ||
    (Boolean(goal_target_month && goal_target_month.length > 0) && goal_cadence !== 2)
  ) {
    const monthPart = goal_target_month ? goal_target_month.slice(0, 7) : undefined;
    const dayPart =
      goal_day && goal_day > 0 && goal_day <= 31 ? ` on the ${getOrdinal(goal_day)}` : '';
    const hasSpecificDay = typeof goal_day === 'number' && goal_day > 0 && goal_day <= 31;
    const label = monthPart
      ? `Apportioned (Target ${monthPart}${dayPart})`
      : goal_cadence === 1 && goal_cadence_frequency && goal_cadence_frequency > 1
      ? `Apportioned (Every ${goal_cadence_frequency} Mos)`
      : 'Apportioned Monthly';
    return {
      type: hasSpecificDay ? 'monthly_due_date' : 'monthly_end_of_month',
      label,
      shortLabel: monthPart ? `By ${monthPart}` : 'Apportioned',
      cadenceDescription: monthPart
        ? `Apportioned monthly until target date ${monthPart}${dayPart}`
        : 'Apportioned monthly toward YNAB goal',
    };
  }

  // 3. Monthly on specific Due Date (goal_cadence === 1 or NEED or DEBT with day 1..31)
  if (
    (goal_cadence === 1 || goal_type === 'NEED' || goal_type === 'DEBT') &&
    typeof goal_day === 'number' &&
    goal_day > 0 &&
    goal_day <= 31
  ) {
    const ord = getOrdinal(goal_day);
    return {
      type: 'monthly_due_date',
      label: `Monthly on the ${ord}`,
      shortLabel: `Monthly (Day ${goal_day})`,
      cadenceDescription: `Flows on the ${ord} of each month`,
    };
  }

  // 5. Monthly Savings Builder / Funding (MF) or Monthly without specific day
  if (goal_type === 'MF' || goal_cadence === 1 || goal_type === 'NEED') {
    return {
      type: 'monthly_end_of_month',
      label: 'Monthly (End of Month)',
      shortLabel: 'End of Month',
      cadenceDescription: 'Flows on the final day of each month',
    };
  }

  // 6. Target Balance (TB)
  if (goal_type === 'TB') {
    return {
      type: 'as_needed',
      label: 'Target Balance (As Needed)',
      shortLabel: 'As Needed',
      cadenceDescription: 'Spending buffer maintained in account',
    };
  }

  // Fallback
  return {
    type: 'monthly_end_of_month',
    label: 'Monthly (End of Month)',
    shortLabel: 'Monthly',
    cadenceDescription: 'Monthly YNAB target allocation',
  };
}

// Generate all occurrence dates for a scheduled transaction within [startDate, endDate]
export function generateOccurrencesForScheduledTx(
  tx: YnabScheduledTransaction,
  startDateStr: string,
  endDateStr: string,
): string[] {
  if (!tx.enabled) return [];
  const start = parseDateISO(startDateStr);
  const end = parseDateISO(endDateStr);

  const rawDate = tx.date_next || tx.date_first;
  if (!rawDate) return [];

  const initialNext = parseDateISO(rawDate);
  const targetDay = initialNext.getDate();
  const freq = normalizeFrequency(tx.frequency);

  if (freq === 'never') {
    if (initialNext >= start && initialNext <= end) {
      return [formatDateISO(initialNext)];
    }
    return [];
  }

  const advance = (d: Date): Date => {
    switch (freq) {
      case 'daily':
        return addDays(d, 1);
      case 'weekly':
        return addDays(d, 7);
      case 'everyOtherWeek':
        return addDays(d, 14);
      case 'every4Weeks':
        return addDays(d, 28);
      case 'twiceAMonth': {
        const day = d.getDate();
        if (day <= 14) {
          return new Date(d.getFullYear(), d.getMonth(), 15);
        } else {
          return new Date(d.getFullYear(), d.getMonth() + 1, 1);
        }
      }
      case 'monthly':
        return addMonthsSafe(d, 1, targetDay);
      case 'everyOtherMonth':
        return addMonthsSafe(d, 2, targetDay);
      case 'every3Months':
        return addMonthsSafe(d, 3, targetDay);
      case 'every4Months':
        return addMonthsSafe(d, 4, targetDay);
      case 'twiceAYear':
        return addMonthsSafe(d, 6, targetDay);
      case 'yearly': {
        const nextYear = d.getFullYear() + 1;
        const daysInMonth = new Date(nextYear, d.getMonth() + 1, 0).getDate();
        return new Date(nextYear, d.getMonth(), Math.min(targetDay, daysInMonth));
      }
      case 'everyOtherYear': {
        const nextYear = d.getFullYear() + 2;
        const daysInMonth = new Date(nextYear, d.getMonth() + 1, 0).getDate();
        return new Date(nextYear, d.getMonth(), Math.min(targetDay, daysInMonth));
      }
      default:
        return addMonthsSafe(d, 1, targetDay);
    }
  };

  const occurrences: string[] = [];
  let current = new Date(initialNext);

  // Fast forward if initialNext is well before start date
  let catchUpLoop = 0;
  while (current < start && catchUpLoop < 1200) {
    const next = advance(current);
    if (next.getTime() <= current.getTime()) break;
    if (next < start) {
      current = next;
    } else {
      current = next;
      break;
    }
    catchUpLoop++;
  }

  // Collect all occurrences within [start, end]
  let safetyLoop = 0;
  while (current <= end && safetyLoop < 1500) {
    if (current >= start) {
      const dateStr = formatDateISO(current);
      if (!occurrences.includes(dateStr)) {
        occurrences.push(dateStr);
      }
    }
    const next = advance(current);
    if (next.getTime() <= current.getTime()) {
      break;
    }
    current = next;
    safetyLoop++;
  }

  return occurrences;
}

/**
 * Checks if a string or account name suggests a credit card
 */
export function isCreditCardName(name?: string | null): boolean {
  if (!name) return false;
  const n = name.toLowerCase();
  return (
    n.includes('credit') ||
    n.includes('card') ||
    n.includes('visa') ||
    n.includes('mastercard') ||
    n.includes('master card') ||
    n.includes('amex') ||
    n.includes('american express') ||
    n.includes('discover')
  );
}

/**
 * Checks if an account is a credit card or line of credit
 */
export function isCreditCardAccount(acc?: Partial<YnabAccount> | null): boolean {
  if (!acc) return false;
  if (acc.type === 'creditCard') return true;
  return isCreditCardName(acc.name);
}

/**
 * Checks if payee, memo, or category text explicitly describes a credit card payment or settlement
 */
export function isCreditCardPaymentPayee(
  payee?: string | null,
  memo?: string | null,
  category?: string | null,
): boolean {
  const text = `${payee || ''} ${memo || ''} ${category || ''}`.toLowerCase();
  return (
    text.includes('credit card payment') ||
    text.includes('card payment') ||
    text.includes('payment to credit card') ||
    text.includes('payment for credit card') ||
    text.includes('cc payment') ||
    text.includes('statement balance') ||
    text.includes('statement payment') ||
    text.includes('statement payoff') ||
    text.includes('card auto-pay') ||
    text.includes('card autopay') ||
    text.includes('settlement') ||
    text.includes('settle') ||
    text.includes('payoff') ||
    text.includes('card payoff') ||
    text.includes('card bill') ||
    text.includes('credit card bill') ||
    text.includes('auto-pay') ||
    text.includes('autopay') ||
    (text.includes('payment') &&
      (text.includes('card') ||
        text.includes('visa') ||
        text.includes('mastercard') ||
        text.includes('amex') ||
        text.includes('credit'))) ||
    (text.includes('transfer') &&
      (text.includes('card') ||
        text.includes('visa') ||
        text.includes('mastercard') ||
        text.includes('amex')))
  );
}

/**
 * Checks if text in payee, memo, or category suggests a payment/settlement event
 */
export function isPaymentOrSettlementText(
  payee?: string | null,
  memo?: string | null,
  category?: string | null,
): boolean {
  const text = `${payee || ''} ${memo || ''} ${category || ''}`.toLowerCase();
  return (
    text.includes('credit card payment') ||
    text.includes('card payment') ||
    text.includes('card auto-pay') ||
    text.includes('card autopay') ||
    text.includes('statement balance') ||
    text.includes('statement payment') ||
    text.includes('statement payoff') ||
    text.includes('card payoff') ||
    text.includes('credit card bill') ||
    text.includes('card settlement') ||
    ((text.includes('payment') || text.includes('payoff') || text.includes('settle')) &&
      (text.includes('card') ||
        text.includes('visa') ||
        text.includes('mastercard') ||
        text.includes('amex')))
  );
}

export interface CreditCardPaymentInfo {
  isCreditCardPayment: boolean;
  bankAccountId?: string;
  bankAccountName?: string;
  cardAccountId?: string;
  cardAccountName?: string;
  paymentAmount: number;
}

/**
 * Universal detector for Credit Card Payment transactions regardless of whether
 * YNAB recorded it from the Credit Card register or the Chequing/Bank register.
 */
export function detectCreditCardPayment(
  tx: YnabScheduledTransaction,
  accounts: YnabAccount[],
): CreditCardPaymentInfo {
  const sourceAccount = accounts.find((a) => a.id === tx.account_id);
  const transferInfo = resolveTransferInfo(tx, accounts);
  const targetAccount =
    transferInfo.targetAccount || accounts.find((a) => a.id === transferInfo.transferAccountId);

  // If this transaction is an explicit transfer between accounts, and the target is NOT a credit card,
  // then this is a regular bank/savings transfer, NEVER a credit card payment!
  if (transferInfo.isTransfer && targetAccount && !isCreditCardAccount(targetAccount)) {
    return {
      isCreditCardPayment: false,
      paymentAmount: Math.abs(tx.amount),
    };
  }

  // If targetName is explicitly not a credit card (e.g. "Savings", "Chequing", "Investment")
  if (
    transferInfo.isTransfer &&
    transferInfo.targetName &&
    !isCreditCardName(transferInfo.targetName) &&
    !targetAccount
  ) {
    return {
      isCreditCardPayment: false,
      paymentAmount: Math.abs(tx.amount),
    };
  }

  const cardAccounts = accounts.filter((a) => isCreditCardAccount(a));
  const isSourceCard = isCreditCardAccount(sourceAccount);

  const defaultBank =
    accounts.find((a) => a.includedInProjection && !isCreditCardAccount(a)) ||
    accounts.find((a) => a.type === 'checking') ||
    accounts.find((a) => !isCreditCardAccount(a)) ||
    accounts[0];

  // Case A: Source is Credit Card and Target is Bank/Liquid account
  // (In YNAB, scheduled payments created on the credit card register have account_id = Card and transfer_account_id = Chequing, with amount > 0)
  if (isSourceCard && targetAccount && !isCreditCardAccount(targetAccount) && tx.amount >= 0) {
    return {
      isCreditCardPayment: true,
      bankAccountId: targetAccount.id,
      bankAccountName: targetAccount.name,
      cardAccountId: sourceAccount?.id || tx.account_id,
      cardAccountName: tx.account_name || sourceAccount?.name || 'Credit Card',
      paymentAmount: Math.abs(tx.amount),
    };
  }

  // Case B: Target is explicitly a Credit Card
  if (targetAccount && isCreditCardAccount(targetAccount) && tx.amount <= 0) {
    return {
      isCreditCardPayment: true,
      bankAccountId: sourceAccount?.id || tx.account_id,
      bankAccountName:
        tx.account_name || sourceAccount?.name || defaultBank?.name || 'Primary Checking',
      cardAccountId: targetAccount.id,
      cardAccountName: targetAccount.name,
      paymentAmount: Math.abs(tx.amount),
    };
  }

  // Case C: Target matches a credit card via specific matcher
  const matchedCard = cardAccounts.find((c) => matchScheduledPaymentToCard(tx, c, accounts));
  if (matchedCard && (sourceAccount?.id === matchedCard.id ? tx.amount >= 0 : tx.amount <= 0)) {
    if (sourceAccount?.id === matchedCard.id) {
      return {
        isCreditCardPayment: true,
        bankAccountId: targetAccount?.id || defaultBank?.id,
        bankAccountName: targetAccount?.name || defaultBank?.name || 'Primary Checking',
        cardAccountId: matchedCard.id,
        cardAccountName: matchedCard.name,
        paymentAmount: Math.abs(tx.amount),
      };
    } else {
      return {
        isCreditCardPayment: true,
        bankAccountId: sourceAccount?.id || tx.account_id,
        bankAccountName:
          tx.account_name || sourceAccount?.name || defaultBank?.name || 'Primary Checking',
        cardAccountId: matchedCard.id,
        cardAccountName: matchedCard.name,
        paymentAmount: Math.abs(tx.amount),
      };
    }
  }

  // Case D: Transaction is recorded directly on a Credit Card account
  if (isSourceCard) {
    if (
      tx.amount > 0 &&
      (isCreditCardPaymentPayee(tx.payee_name, tx.memo, tx.category_name) ||
        isPaymentOrSettlementText(tx.payee_name, tx.memo, tx.category_name) ||
        tx.transfer_account_id ||
        transferInfo.isTransfer)
    ) {
      return {
        isCreditCardPayment: true,
        bankAccountId: targetAccount?.id || defaultBank?.id,
        bankAccountName: targetAccount?.name || defaultBank?.name || 'Primary Checking',
        cardAccountId: sourceAccount?.id || tx.account_id,
        cardAccountName: tx.account_name || sourceAccount?.name || 'Credit Card',
        paymentAmount: Math.abs(tx.amount),
      };
    }
  }

  return {
    isCreditCardPayment: false,
    paymentAmount: Math.abs(tx.amount),
  };
}

/**
 * Helper to resolve transfer target account and details from a scheduled transaction
 */
export function resolveTransferInfo(
  tx: YnabScheduledTransaction,
  accounts: YnabAccount[],
): {
  transferAccountId?: string;
  targetAccount?: YnabAccount;
  isTransfer: boolean;
  targetName: string;
} {
  // 1. Direct transfer_account_id
  let transferAccountId: string | undefined = tx.transfer_account_id || undefined;
  if (transferAccountId) {
    const acc = accounts.find((a) => a.id === transferAccountId);
    if (acc) {
      return {
        transferAccountId,
        targetAccount: acc,
        isTransfer: true,
        targetName: tx.transfer_account_name || acc.name,
      };
    }
    // Target account was specified by ID but not found in active accounts (e.g. excluded/closed/off-budget account)
    return {
      transferAccountId,
      targetAccount: undefined,
      isTransfer: true,
      targetName: tx.transfer_account_name || 'Destination Account',
    };
  }

  // 2. Parse from payee name ONLY if it explicitly indicates an account transfer
  const payee = tx.payee_name ? tx.payee_name.trim() : '';
  let targetSearch = '';
  if (/^transfer\s*:\s*/i.test(payee)) {
    targetSearch = payee
      .replace(/^transfer\s*:\s*/i, '')
      .trim()
      .toLowerCase();
  } else if (/^transfer\s+(to|from)\s+/i.test(payee)) {
    targetSearch = payee
      .replace(/^transfer\s+(to|from)\s+/i, '')
      .trim()
      .toLowerCase();
  } else if (/^payment\s+(to|for)\s+/i.test(payee)) {
    targetSearch = payee
      .replace(/^payment\s+(to|for)\s+/i, '')
      .trim()
      .toLowerCase();
  }

  if (targetSearch) {
    const matched = accounts.find((a) => {
      if (a.id === tx.account_id) return false;
      const aLower = a.name.toLowerCase().trim();
      const aClean = aLower.replace(/\s*\([^)]*\)/g, '').trim();
      return aLower === targetSearch || aClean === targetSearch || targetSearch === aClean;
    });
    if (matched) {
      return {
        transferAccountId: matched.id,
        targetAccount: matched,
        isTransfer: true,
        targetName: tx.transfer_account_name || matched.name,
      };
    }

    // Preserve the explicit transfer target name parsed from the payee
    const explicitTargetName = payee
      .replace(/^transfer\s*:\s*/i, '')
      .replace(/^transfer\s+(to|from)\s+/i, '')
      .replace(/^payment\s+(to|for)\s+/i, '')
      .trim();
    if (explicitTargetName) {
      return {
        transferAccountId: undefined,
        targetAccount: undefined,
        isTransfer: true,
        targetName: explicitTargetName,
      };
    }
  }

  // 3. Check transfer_account_name
  if (tx.transfer_account_name) {
    const tLower = tx.transfer_account_name.toLowerCase().trim();
    const matched = accounts.find((a) => {
      if (a.id === tx.account_id) return false;
      const aLower = a.name.toLowerCase().trim();
      const aClean = aLower.replace(/\s*\([^)]*\)/g, '').trim();
      return aLower === tLower || aClean === tLower;
    });
    if (matched) {
      return {
        transferAccountId: matched.id,
        targetAccount: matched,
        isTransfer: true,
        targetName: tx.transfer_account_name,
      };
    }
    return {
      transferAccountId: undefined,
      targetAccount: undefined,
      isTransfer: true,
      targetName: tx.transfer_account_name,
    };
  }

  return {
    transferAccountId: undefined,
    targetAccount: undefined,
    isTransfer: false,
    targetName: tx.transfer_account_name || 'Destination Account',
  };
}

/**
 * Robust matcher to determine if a scheduled transaction is a payment for a given credit card account
 */
export function matchScheduledPaymentToCard(
  tx: YnabScheduledTransaction,
  card: YnabAccount,
  accounts: YnabAccount[],
): boolean {
  if (tx.enabled === false) return false;

  const cardId = card.id;
  const cardNameLower = card.name.toLowerCase().trim();
  const cardNameClean = cardNameLower.replace(/\s*\([^)]*\)/g, '').trim();

  // 1. Direct transfer_account_id matches card.id
  if (tx.transfer_account_id && tx.transfer_account_id === cardId) {
    return true;
  }

  // 2. Target account resolved from transfer info matches card.id
  const transferInfo = resolveTransferInfo(tx, accounts);
  if (transferInfo.transferAccountId === cardId || transferInfo.targetAccount?.id === cardId) {
    return true;
  }

  // If this transaction is an explicit transfer to a DIFFERENT known account, it cannot be for this card!
  if (
    transferInfo.isTransfer &&
    transferInfo.targetAccount &&
    transferInfo.targetAccount.id !== cardId
  ) {
    return false;
  }
  if (transferInfo.isTransfer && transferInfo.targetName) {
    const tLower = transferInfo.targetName.toLowerCase().trim();
    const tClean = tLower.replace(/\s*\([^)]*\)/g, '').trim();
    if (tLower !== cardNameLower && tClean !== cardNameClean) {
      return false;
    }
    return true;
  }

  // 3. Transaction is directly on the card account:
  // - If amount > 0 (inflow), it is a payment to reduce card balance
  // - If amount < 0 (outflow) but payee/memo/category indicates payment, settlement, autopay, etc.
  if (tx.account_id === cardId) {
    if (tx.amount > 0) return true;
    if (
      isCreditCardPaymentPayee(tx.payee_name, tx.memo, tx.category_name) ||
      isPaymentOrSettlementText(tx.payee_name, tx.memo, tx.category_name)
    ) {
      return true;
    }
    return false;
  }

  // 4. Payee name must specifically identify THIS card
  const payeeLower = (tx.payee_name || '').toLowerCase().trim();
  const cleanPayee = payeeLower
    .replace(/^transfer\s*:\s*/i, '')
    .replace(/^transfer\s+(to|from)?\s+/i, '')
    .replace(/^payment\s+(to|for)?\s+/i, '')
    .replace(/\s+(settlement|payment|autopay|auto-pay|bill|payoff|due)$/i, '')
    .trim();

  if (cleanPayee && (cleanPayee === cardNameLower || cleanPayee === cardNameClean)) {
    return true;
  }

  // Card specific brand / nickname matching:
  // Must have card-identifying keywords and card payment wording
  if (
    isCreditCardPaymentPayee(tx.payee_name, tx.memo, tx.category_name) ||
    isPaymentOrSettlementText(tx.payee_name, tx.memo, tx.category_name)
  ) {
    const cardKeywords = cardNameClean
      .replace(/[#()\-:]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !['card', 'the', 'account', 'credit', 'payment'].includes(w));

    // Do NOT match on a single institutional word alone (like "cibc" or "chase")!
    // Must match all non-generic words in the card's name
    if (cardKeywords.length > 0 && cardKeywords.every((kw) => payeeLower.includes(kw))) {
      return true;
    }
  }

  return false;
}

export function getGoalTargetEndDate(goal: Partial<YnabCategoryGoal>): string | null {
  const raw =
    goal.goal_target_month ||
    (goal as unknown as Record<string, string | undefined>).targetDate ||
    (goal as unknown as Record<string, string | undefined>).goalTargetMonth;
  if (!raw || typeof raw !== 'string') return null;

  const clean = raw.trim().split('T')[0];
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(clean);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const explicitDay = match[3] ? Number(match[3]) : undefined;
  if (!year || month < 1 || month > 12) return null;

  const daysInTargetMonth = new Date(year, month, 0).getDate();
  let targetDay = daysInTargetMonth;
  if (typeof goal.goal_day === 'number' && goal.goal_day > 0 && goal.goal_day <= 31) {
    targetDay = Math.min(goal.goal_day, daysInTargetMonth);
  } else if (explicitDay && explicitDay > 1 && explicitDay <= 31) {
    targetDay = Math.min(explicitDay, daysInTargetMonth);
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

export function runCashFlowProjection(
  accounts: YnabAccount[],
  scheduledTransactions: YnabScheduledTransaction[],
  categoryGoals: YnabCategoryGoal[],
  whatIfTransactions: WhatIfTransaction[],
  settings: ProjectionSettings,
  filterAccountId: string = 'all',
): { daily: DailyProjection[]; summary: ProjectionSummary } {
  const startDate = parseDateISO(settings.startDate);
  const endDate = addDays(startDate, settings.horizonDays - 1);
  const startDateStr = formatDateISO(startDate);
  const endDateStr = formatDateISO(endDate);

  const isSingleAccount = Boolean(filterAccountId && filterAccountId !== 'all');
  const targetSingleAccount = isSingleAccount
    ? accounts.find((a) => a.id === filterAccountId)
    : undefined;

  const includedAccountIds = isSingleAccount
    ? new Set([filterAccountId])
    : new Set(accounts.filter((a) => a.includedInProjection).map((a) => a.id));

  const cardAccounts = accounts.filter((a) => isCreditCardAccount(a));

  // Determine if this is an operating account that handles general category spending
  const isOperatingAccount =
    !isSingleAccount ||
    targetSingleAccount?.type === 'checking' ||
    (!accounts.some((a) => a.type === 'checking' && a.includedInProjection) &&
      Boolean(targetSingleAccount?.includedInProjection));

  // Initial Liquid Balance = single account balance if filtering, or sum of selected accounts
  const initialBalance = isSingleAccount
    ? targetSingleAccount?.balance ?? 0
    : accounts.filter((a) => a.includedInProjection).reduce((sum, a) => sum + a.balance, 0);

  // Map of dateStr -> ProjectedEvent[]
  const eventsByDate = new Map<string, ProjectedEvent[]>();
  const getEventsForDate = (dateStr: string) => {
    if (!eventsByDate.has(dateStr)) {
      eventsByDate.set(dateStr, []);
    }
    return eventsByDate.get(dateStr)!;
  };

  // 1. Process Scheduled Transactions
  // We track scheduled outflows by category & month to deduct from goals if enabled
  const scheduledOutflowsByCategoryMonth = new Map<string, number>(); // key: `${catId}_${yearMonth}`
  const scheduledOutflowsByCatNameMonth = new Map<string, number>();
  const scheduledOutflowDatesByCategoryId = new Map<
    string,
    Array<{ date: string; amount: number }>
  >();
  const scheduledOutflowDatesByCatName = new Map<string, Array<{ date: string; amount: number }>>();

  const addCategoryOutflow = (
    catId: string | undefined,
    catName: string | undefined,
    occDate: string,
    outflowAmount: number,
  ) => {
    if (outflowAmount <= 0) return;
    const ym = occDate.substring(0, 7);
    if (catId && !catId.includes('__Split__')) {
      const idKey = `${catId}_${ym}`;
      scheduledOutflowsByCategoryMonth.set(
        idKey,
        (scheduledOutflowsByCategoryMonth.get(idKey) || 0) + outflowAmount,
      );
      const list = scheduledOutflowDatesByCategoryId.get(catId) || [];
      list.push({ date: occDate, amount: outflowAmount });
      scheduledOutflowDatesByCategoryId.set(catId, list);
    }
    const cleanName = (catName || '').trim().toLowerCase();
    if (cleanName && cleanName !== 'split' && cleanName !== 'internal transfer') {
      const nameKey = `${cleanName}_${ym}`;
      scheduledOutflowsByCatNameMonth.set(
        nameKey,
        (scheduledOutflowsByCatNameMonth.get(nameKey) || 0) + outflowAmount,
      );
      const list = scheduledOutflowDatesByCatName.get(cleanName) || [];
      list.push({ date: occDate, amount: outflowAmount });
      scheduledOutflowDatesByCatName.set(cleanName, list);
    }
  };

  const recordScheduledCategoryOutflow = (tx: YnabScheduledTransaction, occDate: string) => {
    if (tx.split_categories && tx.split_categories.length > 0) {
      for (const split of tx.split_categories) {
        if (split.amount < 0) {
          addCategoryOutflow(
            split.category_id,
            split.category_name,
            occDate,
            Math.abs(split.amount),
          );
        }
      }
      return;
    }
    if (tx.amount < 0) {
      addCategoryOutflow(tx.category_id, tx.category_name, occDate, Math.abs(tx.amount));
    }
  };

  for (const tx of scheduledTransactions) {
    if (!tx.enabled) continue;

    // Check if this transaction represents a Credit Card Payment or Settlement
    const ccPaymentInfo = detectCreditCardPayment(tx, accounts);
    if (ccPaymentInfo.isCreditCardPayment) {
      const defaultBank =
        accounts.find((a) => a.includedInProjection && !isCreditCardAccount(a)) ||
        accounts.find((a) => a.type === 'checking') ||
        accounts.find((a) => !isCreditCardAccount(a)) ||
        accounts[0];
      const payingBankId = ccPaymentInfo.bankAccountId || defaultBank?.id;
      const receivingCardId = ccPaymentInfo.cardAccountId;

      const isBankIncluded = Boolean(payingBankId && includedAccountIds.has(payingBankId));
      const isCardIncluded = Boolean(receivingCardId && includedAccountIds.has(receivingCardId));

      const occurrences = generateOccurrencesForScheduledTx(tx, startDateStr, endDateStr);

      // When checking/liquid account is included or looking at all accounts (liquid cash projection),
      // reflect recurring settlement payments as cash outflows from chequing.
      const isBankExplicitlyExcluded = Boolean(
        ccPaymentInfo.bankAccountId &&
          accounts.some((a) => a.id === ccPaymentInfo.bankAccountId) &&
          !isBankIncluded,
      );
      if (isBankIncluded || (!isSingleAccount && !isBankExplicitlyExcluded)) {
        const effectiveBankId = payingBankId || defaultBank?.id || 'acc-chk-01';
        const effectiveBankName =
          ccPaymentInfo.bankAccountName || defaultBank?.name || 'Primary Checking';

        for (const occDate of occurrences) {
          getEventsForDate(occDate).push({
            id: `event-sch-ccpay-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title:
              tx.payee_name && !tx.payee_name.toLowerCase().startsWith('transfer')
                ? tx.payee_name
                : `Credit Card Settlement: ${ccPaymentInfo.cardAccountName || 'Credit Card'}`,
            categoryName: tx.category_name || 'Credit Card Payment',
            accountId: effectiveBankId,
            accountName: effectiveBankName,
            amount: -ccPaymentInfo.paymentAmount, // ALWAYS NEGATIVE OUTFLOW FROM CHEQUING/LIQUID CASH!
            isInternalTransfer: false,
            isCreditCardPayment: true,
            cardName: ccPaymentInfo.cardAccountName,
            transferDetails: {
              sourceAccountId: effectiveBankId,
              sourceAccountName: effectiveBankName,
              targetAccountId: receivingCardId || '',
              targetAccountName: ccPaymentInfo.cardAccountName || 'Credit Card',
              isSourceIncluded: true,
              isTargetIncluded: isCardIncluded,
              transferAmount: ccPaymentInfo.paymentAmount,
            },
          });
        }
        continue;
      } else if (isSingleAccount && filterAccountId === receivingCardId) {
        // User specifically filtered the projection to inspect the credit card account itself:
        // the payment decreases the card's debt (inflow to card balance)
        for (const occDate of occurrences) {
          getEventsForDate(occDate).push({
            id: `event-sch-ccpay-card-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title:
              tx.payee_name && !tx.payee_name.toLowerCase().startsWith('transfer')
                ? tx.payee_name
                : `Settlement from ${
                    ccPaymentInfo.bankAccountName || defaultBank?.name || 'Chequing'
                  }`,
            categoryName: tx.category_name || 'Credit Card Payment',
            accountId: receivingCardId!,
            accountName: ccPaymentInfo.cardAccountName || 'Credit Card',
            amount: ccPaymentInfo.paymentAmount,
            isInternalTransfer: false,
            isCreditCardPayment: true,
            cardName: ccPaymentInfo.cardAccountName,
            transferDetails: {
              sourceAccountId: payingBankId || '',
              sourceAccountName: ccPaymentInfo.bankAccountName || 'Chequing',
              targetAccountId: receivingCardId!,
              targetAccountName: ccPaymentInfo.cardAccountName || 'Credit Card',
              isSourceIncluded: isBankIncluded,
              isTargetIncluded: true,
              transferAmount: ccPaymentInfo.paymentAmount,
            },
          });
        }
        continue;
      }
      continue;
    }

    // Detect if this transaction is an account-to-account transfer
    const transferInfo = resolveTransferInfo(tx, accounts);
    const transferAccountId = transferInfo.transferAccountId;
    const isTransfer = transferInfo.isTransfer;
    const targetAccount = transferInfo.targetAccount;
    const targetName = transferInfo.targetName;

    const sourceAccountId = tx.account_id;
    const isSourceIncluded = includedAccountIds.has(sourceAccountId);
    const isTargetIncluded = Boolean(
      transferAccountId && includedAccountIds.has(transferAccountId),
    );

    const sourceAccount = accounts.find((a) => a.id === sourceAccountId);
    const sourceName = tx.account_name || sourceAccount?.name || 'Account';

    const isSourceCreditCard = isCreditCardAccount(sourceAccount);
    const isTargetCreditCard = targetAccount
      ? isCreditCardAccount(targetAccount)
      : isTransfer
      ? isCreditCardName(targetName)
      : cardAccounts.some((c) => matchScheduledPaymentToCard(tx, c, accounts));

    // If neither the source nor target account is included in this projection:
    // If it's a scheduled expense charged directly to a credit card, track it as a credit card accrual event!
    // (This allows displaying daily card spending without prematurely reducing the checking cash balance).
    if (!isSourceIncluded && !isTargetIncluded) {
      if (!isSingleAccount && isSourceCreditCard && !isTransfer && tx.amount < 0) {
        const occurrences = generateOccurrencesForScheduledTx(tx, startDateStr, endDateStr);
        for (const occDate of occurrences) {
          getEventsForDate(occDate).push({
            id: `event-sch-cc-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: tx.payee_name,
            categoryName: tx.category_name,
            accountId: tx.account_id,
            accountName: sourceName,
            amount: tx.amount,
            isCreditCardAccrual: true,
            cardName: sourceName,
          });
          recordScheduledCategoryOutflow(tx, occDate);
        }
      }
      continue;
    }

    const occurrences = generateOccurrencesForScheduledTx(tx, startDateStr, endDateStr);

    for (const occDate of occurrences) {
      if (isTransfer || isTargetCreditCard) {
        const isOutflowFromSource = tx.amount <= 0;
        const flowFromId = isOutflowFromSource ? sourceAccountId : transferAccountId || '';
        const flowFromName = isOutflowFromSource ? sourceName : targetName;

        const flowToId = isOutflowFromSource ? transferAccountId || '' : sourceAccountId;
        const flowToName = isOutflowFromSource ? targetName : sourceName;
        const flowToAccount = isOutflowFromSource ? targetAccount : sourceAccount;

        const isFromIncluded = Boolean(flowFromId && includedAccountIds.has(flowFromId));
        const isToIncluded = Boolean(flowToId && includedAccountIds.has(flowToId));
        const isToCC = flowToAccount
          ? isCreditCardAccount(flowToAccount)
          : isOutflowFromSource
          ? isTargetCreditCard
          : isSourceCreditCard;

        if (isFromIncluded && isToCC) {
          getEventsForDate(occDate).push({
            id: `event-sch-ccpay-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: tx.payee_name || `Credit Card Payment: ${flowToName}`,
            categoryName: tx.category_name || 'Credit Card Payment',
            accountId: flowFromId,
            accountName: flowFromName,
            amount: -Math.abs(tx.amount),
            isInternalTransfer: false,
            isCreditCardPayment: true,
            cardName: flowToName,
            transferDetails: {
              sourceAccountId: flowFromId,
              sourceAccountName: flowFromName,
              targetAccountId:
                flowToId ||
                cardAccounts.find((c) => matchScheduledPaymentToCard(tx, c, accounts))?.id ||
                '',
              targetAccountName: flowToName,
              isSourceIncluded: true,
              isTargetIncluded: isToIncluded,
              transferAmount: Math.abs(tx.amount),
            },
          });
          continue;
        }

        if (isFromIncluded && isToIncluded) {
          getEventsForDate(occDate).push({
            id: `event-sch-transfer-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: `Transfer: ${flowFromName} ➔ ${flowToName}`,
            categoryName: 'Internal Transfer (Net $0.00)',
            accountId: flowFromId,
            accountName: `${flowFromName} ➔ ${flowToName}`,
            amount: 0,
            isInternalTransfer: true,
            transferDetails: {
              sourceAccountId: flowFromId,
              sourceAccountName: flowFromName,
              targetAccountId: flowToId,
              targetAccountName: flowToName,
              isSourceIncluded: true,
              isTargetIncluded: true,
              transferAmount: Math.abs(tx.amount),
            },
          });
        } else if (isFromIncluded && !isToIncluded) {
          getEventsForDate(occDate).push({
            id: `event-sch-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: `Transfer: ${flowFromName} ➔ ${flowToName}`,
            categoryName: tx.category_name || `Transfer to ${flowToName}`,
            accountId: flowFromId,
            accountName: flowFromName,
            amount: -Math.abs(tx.amount),
            isInternalTransfer: false,
            isCreditCardPayment: false,
            transferDetails: {
              sourceAccountId: flowFromId,
              sourceAccountName: flowFromName,
              targetAccountId: flowToId,
              targetAccountName: flowToName,
              isSourceIncluded: true,
              isTargetIncluded: false,
              transferAmount: Math.abs(tx.amount),
            },
          });

          if (tx.category_id && Math.abs(tx.amount) > 0) {
            const ym = occDate.substring(0, 7);
            const key = `${tx.category_id}_${ym}`;
            const currentTotal = scheduledOutflowsByCategoryMonth.get(key) || 0;
            scheduledOutflowsByCategoryMonth.set(key, currentTotal + Math.abs(tx.amount));
          }
        } else if (!isFromIncluded && isToIncluded) {
          getEventsForDate(occDate).push({
            id: `event-sch-inflow-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: `Transfer: ${flowFromName} ➔ ${flowToName}`,
            categoryName: tx.category_name || `Transfer from ${flowFromName}`,
            accountId: flowToId,
            accountName: flowToName,
            amount: Math.abs(tx.amount),
            isInternalTransfer: false,
            isCreditCardPayment: false,
            transferDetails: {
              sourceAccountId: flowFromId,
              sourceAccountName: flowFromName,
              targetAccountId: flowToId,
              targetAccountName: flowToName,
              isSourceIncluded: false,
              isTargetIncluded: true,
              transferAmount: Math.abs(tx.amount),
            },
          });
        }
      } else {
        // STANDARD NON-TRANSFER TRANSACTION
        if (isSourceIncluded) {
          getEventsForDate(occDate).push({
            id: `event-sch-${tx.id}-${occDate}`,
            date: occDate,
            type: 'scheduled',
            title: tx.payee_name,
            categoryName: tx.category_name,
            accountId: tx.account_id,
            accountName: tx.account_name,
            amount: tx.amount,
          });

          recordScheduledCategoryOutflow(tx, occDate);
        }
      }
    }
  }

  // 2. Process What-If Transactions
  for (const wif of whatIfTransactions) {
    if (!wif.enabled) continue;

    // What-If transfer handling
    let wifTransferTargetId = wif.transfer_account_id;
    if (
      !wifTransferTargetId &&
      wif.payee_name &&
      wif.payee_name.toLowerCase().startsWith('transfer')
    ) {
      const parts = wif.payee_name.split(':');
      if (parts.length > 1) {
        const targetSearch = parts.slice(1).join(':').trim().toLowerCase();
        const matched = accounts.find(
          (a) =>
            a.name.toLowerCase() === targetSearch || a.name.toLowerCase().includes(targetSearch),
        );
        if (matched) wifTransferTargetId = matched.id;
      }
    }

    const isWifTransfer = Boolean(wifTransferTargetId);
    const wifSourceId = wif.account_id;
    const isWifSourceIncluded = isSingleAccount
      ? wifSourceId === filterAccountId ||
        ((wifSourceId === 'all' || wifSourceId === 'liquid') && isOperatingAccount)
      : wifSourceId === 'all' || wifSourceId === 'liquid' || includedAccountIds.has(wifSourceId);
    const isWifTargetIncluded = Boolean(
      wifTransferTargetId &&
        (isSingleAccount
          ? wifTransferTargetId === filterAccountId
          : wifTransferTargetId === 'all' ||
            wifTransferTargetId === 'liquid' ||
            includedAccountIds.has(wifTransferTargetId)),
    );

    if (isWifTransfer && !isWifSourceIncluded && !isWifTargetIncluded) {
      continue;
    }

    // What-Ifs apply to the cash flow projection if assigned to 'all', 'liquid',
    // or if the account is included in projection, or as a default liquid cash adjustment.
    const isExplicitlyExcluded = isSingleAccount
      ? !isWifTransfer && !isWifSourceIncluded
      : !isWifTransfer &&
        wif.account_id &&
        wif.account_id !== 'all' &&
        wif.account_id !== 'liquid' &&
        accounts.some((a) => a.id === wif.account_id && !a.includedInProjection);

    if (isExplicitlyExcluded) continue;

    const normWifDate = wif.date.split('T')[0];
    const wifAccountName = accounts.find((a) => a.id === wif.account_id)?.name || 'Liquid Cash';

    // If recurring what-if
    if (wif.frequency && wif.frequency !== 'never') {
      const mockTx: YnabScheduledTransaction = {
        id: wif.id,
        date_first: normWifDate,
        date_next: normWifDate,
        frequency: wif.frequency,
        amount: wif.amount,
        payee_name: `[What-If] ${wif.payee_name}`,
        account_id: wif.account_id || 'all',
        account_name: wifAccountName,
        transfer_account_id: wifTransferTargetId,
        enabled: true,
      };
      const occs = generateOccurrencesForScheduledTx(mockTx, startDateStr, endDateStr);
      for (const occDate of occs) {
        if (isWifTransfer) {
          if (isWifSourceIncluded && isWifTargetIncluded) {
            getEventsForDate(occDate).push({
              id: `event-wif-transfer-${wif.id}-${occDate}`,
              date: occDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName: 'Internal Transfer (Net $0.00)',
              accountId: wif.account_id,
              accountName: wifAccountName,
              amount: 0,
              isInternalTransfer: true,
            });
          } else if (isWifSourceIncluded && !isWifTargetIncluded) {
            const signedAmt = wif.amount <= 0 ? -Math.abs(wif.amount) : Math.abs(wif.amount);
            getEventsForDate(occDate).push({
              id: `event-wif-transfer-${signedAmt < 0 ? 'out' : 'in'}-${wif.id}-${occDate}`,
              date: occDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName:
                wif.category_name ||
                (signedAmt < 0 ? 'What-If Transfer Outflow' : 'What-If Transfer Inflow'),
              accountId: wif.account_id,
              accountName: wifAccountName,
              amount: signedAmt,
              isInternalTransfer: false,
            });
          } else if (!isWifSourceIncluded && isWifTargetIncluded) {
            const signedAmt = wif.amount <= 0 ? Math.abs(wif.amount) : -Math.abs(wif.amount);
            getEventsForDate(occDate).push({
              id: `event-wif-transfer-${signedAmt > 0 ? 'in' : 'out'}-${wif.id}-${occDate}`,
              date: occDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName:
                wif.category_name ||
                (signedAmt > 0 ? 'What-If Transfer Inflow' : 'What-If Transfer Outflow'),
              accountId: wifTransferTargetId,
              accountName: accounts.find((a) => a.id === wifTransferTargetId)?.name || 'Account',
              amount: signedAmt,
              isInternalTransfer: false,
            });
          }
        } else {
          getEventsForDate(occDate).push({
            id: `event-wif-${wif.id}-${occDate}`,
            date: occDate,
            type: 'what_if',
            title: `[What-If] ${wif.payee_name}`,
            categoryName: wif.category_name,
            accountId: wif.account_id,
            accountName: wifAccountName,
            amount: wif.amount,
          });
        }
      }
    } else {
      // One-off what-if transaction
      if (normWifDate >= startDateStr && normWifDate <= endDateStr) {
        if (isWifTransfer) {
          if (isWifSourceIncluded && isWifTargetIncluded) {
            getEventsForDate(normWifDate).push({
              id: `event-wif-transfer-${wif.id}`,
              date: normWifDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName: 'Internal Transfer (Net $0.00)',
              accountId: wif.account_id,
              accountName: wifAccountName,
              amount: 0,
              isInternalTransfer: true,
            });
          } else if (isWifSourceIncluded && !isWifTargetIncluded) {
            const signedAmt = wif.amount <= 0 ? -Math.abs(wif.amount) : Math.abs(wif.amount);
            getEventsForDate(normWifDate).push({
              id: `event-wif-transfer-${signedAmt < 0 ? 'out' : 'in'}-${wif.id}`,
              date: normWifDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName:
                wif.category_name ||
                (signedAmt < 0 ? 'What-If Transfer Outflow' : 'What-If Transfer Inflow'),
              accountId: wif.account_id,
              accountName: wifAccountName,
              amount: signedAmt,
              isInternalTransfer: false,
            });
          } else if (!isWifSourceIncluded && isWifTargetIncluded) {
            const signedAmt = wif.amount <= 0 ? Math.abs(wif.amount) : -Math.abs(wif.amount);
            getEventsForDate(normWifDate).push({
              id: `event-wif-transfer-${signedAmt > 0 ? 'in' : 'out'}-${wif.id}`,
              date: normWifDate,
              type: 'what_if',
              title: `[What-If Transfer] ${wif.payee_name}`,
              categoryName:
                wif.category_name ||
                (signedAmt > 0 ? 'What-If Transfer Inflow' : 'What-If Transfer Outflow'),
              accountId: wifTransferTargetId,
              accountName: accounts.find((a) => a.id === wifTransferTargetId)?.name || 'Account',
              amount: signedAmt,
              isInternalTransfer: false,
            });
          }
        } else {
          getEventsForDate(normWifDate).push({
            id: `event-wif-${wif.id}`,
            date: normWifDate,
            type: 'what_if',
            title: `[What-If] ${wif.payee_name}`,
            categoryName: wif.category_name,
            accountId: wif.account_id,
            accountName: wifAccountName,
            amount: wif.amount,
          });
        }
      }
    }
  }

  // 3. Process Category Goals / Targets
  if (settings.includeGoalsInCashFlow && (!isSingleAccount || isOperatingAccount)) {
    // Determine unique year-months across horizon
    const monthsInHorizon: { year: number; month: number; daysInMonth: number; key: string }[] = [];
    let curMonthDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    while (curMonthDate <= endDate) {
      const year = curMonthDate.getFullYear();
      const month = curMonthDate.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      monthsInHorizon.push({ year, month, daysInMonth, key });
      curMonthDate = new Date(year, month + 1, 1);
    }

    for (const goal of categoryGoals) {
      if (
        !goal.enabled ||
        !goal.includeAsCashFlow ||
        (goal.goal_target <= 0 &&
          !goal.monthlyAllocated &&
          !(goal.isApportioned && goal.budgeted > 0))
      )
        continue;

      const goalEndDateStr = getGoalTargetEndDate(goal);
      if (goalEndDateStr && goalEndDateStr < startDateStr) continue;
      const goalHorizonEndStr =
        goalEndDateStr && goalEndDateStr < endDateStr ? goalEndDateStr : endDateStr;

      const goalTargetMonthPrefix = goal.goal_target_month
        ? goal.goal_target_month.trim().slice(0, 7)
        : undefined;
      for (const m of monthsInHorizon) {
        if (
          goalTargetMonthPrefix &&
          /^\d{4}-\d{2}$/.test(goalTargetMonthPrefix) &&
          m.key > goalTargetMonthPrefix
        )
          continue;
        if (`${m.key}-01` > goalHorizonEndStr) break;
        const isApportionedGoal =
          Boolean(goal.isApportioned) ||
          goal.goal_type === 'TBD' ||
          goal.goal_cadence === 13 ||
          (goal.goal_cadence === 1 &&
            typeof goal.goal_cadence_frequency === 'number' &&
            goal.goal_cadence_frequency > 1) ||
          (Boolean(goal.goal_target_month) &&
            goal.goal_cadence !== 2 &&
            (goal.goal_target_month || '').slice(0, 7) > startDateStr.slice(0, 7));
        const isCurrentMonth = m.key === startDateStr.slice(0, 7);
        const explicitMonthAlloc =
          goal.monthlyAllocated &&
          typeof goal.monthlyAllocated[m.key] === 'number' &&
          goal.monthlyAllocated[m.key] > 0
            ? goal.monthlyAllocated[m.key]
            : undefined;
        const baseMonthTarget =
          explicitMonthAlloc !== undefined
            ? explicitMonthAlloc
            : isApportionedGoal && isCurrentMonth && goal.budgeted > 0
            ? goal.budgeted
            : goal.goal_target;

        // In the current month, spending already recorded (activity < 0) has already affected
        // starting account balances, so only project the remaining unspent portion.
        // For targetless Assigned categories, also cap by Available balance.
        let effectiveMonthTarget = baseMonthTarget;
        if (isCurrentMonth && effectiveMonthTarget > 0) {
          const spentThisMonth = goal.activity < 0 ? Math.abs(goal.activity) : 0;
          effectiveMonthTarget = Math.max(0, effectiveMonthTarget - spentThisMonth);
          if (goal.goal_type === null) {
            effectiveMonthTarget = Math.min(effectiveMonthTarget, Math.max(0, goal.balance));
          }
        }
        let netGoalAmount = effectiveMonthTarget;

        const dist = goal.distributionMode || settings.defaultGoalDistribution;
        const previewCadence = dist === 'ynab_cadence' ? interpretYnabGoalCadence(goal) : null;
        const isSingleTargetDateGoal = Boolean(previewCadence?.type === 'yearly' && goalEndDateStr);

        if (settings.deductScheduledFromGoals) {
          const cleanGoalName = (goal.name || '').trim().toLowerCase();
          let scheduledDeduction = 0;

          if (isSingleTargetDateGoal) {
            const byIdList = scheduledOutflowDatesByCategoryId.get(goal.id) || [];
            const idTotal = byIdList
              .filter((item) => item.date >= startDateStr && item.date <= goalHorizonEndStr)
              .reduce((sum, item) => sum + item.amount, 0);
            if (idTotal > 0) {
              scheduledDeduction = idTotal;
            } else if (cleanGoalName) {
              const byNameList = scheduledOutflowDatesByCatName.get(cleanGoalName) || [];
              scheduledDeduction = byNameList
                .filter((item) => item.date >= startDateStr && item.date <= goalHorizonEndStr)
                .reduce((sum, item) => sum + item.amount, 0);
            }
          } else {
            const catMonthKey = `${goal.id}_${m.key}`;
            const idMonthTotal = scheduledOutflowsByCategoryMonth.get(catMonthKey) || 0;
            if (idMonthTotal > 0) {
              scheduledDeduction = idMonthTotal;
            } else if (cleanGoalName) {
              scheduledDeduction =
                scheduledOutflowsByCatNameMonth.get(`${cleanGoalName}_${m.key}`) || 0;
            }
          }

          netGoalAmount = Math.max(0, effectiveMonthTarget - scheduledDeduction);
        }

        if (netGoalAmount <= 0) continue;

        if (dist === 'ynab_cadence') {
          const cadence = interpretYnabGoalCadence(goal);

          if (cadence.type === 'weekly') {
            // Find all matching weekday dates in this month
            const dow =
              typeof goal.goal_day === 'number' && goal.goal_day >= 0 && goal.goal_day <= 6
                ? goal.goal_day
                : 5; // Default Friday (most common for weekly spending in YNAB)
            let matchingDates: string[] = [];
            for (let d = 1; d <= m.daysInMonth; d++) {
              const dt = new Date(m.year, m.month, d);
              if (dt.getDay() === dow) {
                matchingDates.push(
                  `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
                );
              }
            }

            // If every 2 weeks cadence, alternate occurrences
            if (goal.goal_cadence_frequency === 2 && matchingDates.length > 1) {
              matchingDates = matchingDates.filter((_, idx) => idx % 2 === 0);
            }

            const occCount = matchingDates.length || 4;
            const installmentAmount = Math.round((netGoalAmount / occCount) * 100) / 100;

            for (const occDate of matchingDates) {
              if (occDate >= startDateStr && occDate <= goalHorizonEndStr) {
                getEventsForDate(occDate).push({
                  id: `event-goal-${goal.id}-${occDate}`,
                  date: occDate,
                  type: 'goal',
                  title: `YNAB Target: ${goal.name}`,
                  categoryName: goal.name,
                  amount: -installmentAmount,
                });
              }
            }
          } else if (cadence.type === 'yearly') {
            // Only apply in the target month (or if no month specified, at end of year/horizon)
            const targetMonthKey = goalEndDateStr
              ? goalEndDateStr.slice(0, 7)
              : goal.goal_target_month?.slice(0, 7);
            const isTargetMonth = targetMonthKey ? m.key === targetMonthKey : true;

            if (isTargetMonth) {
              const targetDay =
                goal.goal_day && goal.goal_day > 0 && goal.goal_day <= 31
                  ? Math.min(goal.goal_day, m.daysInMonth)
                  : m.daysInMonth;
              const targetDateStr =
                goalEndDateStr && targetMonthKey === m.key
                  ? goalEndDateStr
                  : `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(targetDay).padStart(
                      2,
                      '0',
                    )}`;

              if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
                getEventsForDate(targetDateStr).push({
                  id: `event-goal-${goal.id}-${targetDateStr}`,
                  date: targetDateStr,
                  type: 'goal',
                  title: `YNAB Target (Annual): ${goal.name}`,
                  categoryName: goal.name,
                  amount: -netGoalAmount,
                });
              }
            }
          } else if (cadence.type === 'monthly_due_date') {
            const targetDay =
              goal.goal_day && goal.goal_day > 0 && goal.goal_day <= 31
                ? Math.min(goal.goal_day, m.daysInMonth)
                : m.daysInMonth;
            const targetDateStr = `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(
              targetDay,
            ).padStart(2, '0')}`;

            if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
              getEventsForDate(targetDateStr).push({
                id: `event-goal-${goal.id}-${targetDateStr}`,
                date: targetDateStr,
                type: 'goal',
                title: `YNAB Target: ${goal.name}`,
                categoryName: goal.name,
                amount: -netGoalAmount,
              });
            }
          } else {
            // monthly_end_of_month, as_needed, or fallback: flows on last day of month
            const targetDateStr = `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(
              m.daysInMonth,
            ).padStart(2, '0')}`;

            if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
              getEventsForDate(targetDateStr).push({
                id: `event-goal-${goal.id}-${targetDateStr}`,
                date: targetDateStr,
                type: 'goal',
                title: `YNAB Target: ${goal.name}`,
                categoryName: goal.name,
                amount: -netGoalAmount,
              });
            }
          }
        } else if (dist === 'due_date' || dist === 'end_of_month') {
          const targetDay =
            dist === 'due_date' && goal.goal_day
              ? Math.min(goal.goal_day, m.daysInMonth)
              : m.daysInMonth;
          const targetDateStr = `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(
            targetDay,
          ).padStart(2, '0')}`;

          if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
            getEventsForDate(targetDateStr).push({
              id: `event-goal-${goal.id}-${targetDateStr}`,
              date: targetDateStr,
              type: 'goal',
              title: `Budget Target: ${goal.name}`,
              categoryName: goal.name,
              amount: -netGoalAmount,
            });
          }
        } else if (dist === 'spread_weekly') {
          // Spread across 4 intervals (7th, 14th, 21st, 28th)
          const weeklyAmount = Math.round((netGoalAmount / 4) * 100) / 100;
          const targetDays = [7, 14, 21, 28];
          targetDays.forEach((d) => {
            const targetDateStr = `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(
              d,
            ).padStart(2, '0')}`;
            if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
              getEventsForDate(targetDateStr).push({
                id: `event-goal-${goal.id}-${targetDateStr}`,
                date: targetDateStr,
                type: 'goal',
                title: `Weekly Target: ${goal.name}`,
                categoryName: goal.name,
                amount: -weeklyAmount,
              });
            }
          });
        } else if (dist === 'spread_daily') {
          // Spread daily
          const dailyAmount = Math.round((netGoalAmount / m.daysInMonth) * 100) / 100;
          for (let dayNum = 1; dayNum <= m.daysInMonth; dayNum++) {
            const targetDateStr = `${m.year}-${String(m.month + 1).padStart(2, '0')}-${String(
              dayNum,
            ).padStart(2, '0')}`;
            if (targetDateStr >= startDateStr && targetDateStr <= goalHorizonEndStr) {
              getEventsForDate(targetDateStr).push({
                id: `event-goal-${goal.id}-${targetDateStr}`,
                date: targetDateStr,
                type: 'goal',
                title: `Daily Target: ${goal.name}`,
                categoryName: goal.name,
                amount: -dailyAmount,
              });
            }
          }
        }
      }
    }
  }

  // 4. Build Daily Projections
  const daily: DailyProjection[] = [];
  let rollingBalance = initialBalance;
  let lowestBalance = initialBalance;
  let lowestDate = startDateStr;
  let highestBalance = initialBalance;
  let highestDate = startDateStr;
  let totalInflows = 0;
  let totalOutflows = 0;
  let daysBelowBuffer = 0;
  let daysNegative = 0;

  for (let i = 0; i < settings.horizonDays; i++) {
    const d = addDays(startDate, i);
    const dateStr = formatDateISO(d);
    const dayEvents = eventsByDate.get(dateStr) || [];

    let dayInflows = 0;
    let dayOutflows = 0;

    for (const ev of dayEvents) {
      if (ev.isInternalTransfer || ev.isCreditCardAccrual || ev.amount === 0) {
        // Internal transfer or credit card accrual has $0 cash flow effect on liquid balance
        continue;
      }
      if (ev.amount > 0) {
        dayInflows += ev.amount;
      } else if (ev.amount < 0) {
        dayOutflows += Math.abs(ev.amount);
      }
    }

    const netChange = dayInflows - dayOutflows;
    const dayStartBalance = rollingBalance;
    rollingBalance = Math.round((rollingBalance + netChange) * 100) / 100;

    totalInflows += dayInflows;
    totalOutflows += dayOutflows;

    if (rollingBalance < lowestBalance) {
      lowestBalance = rollingBalance;
      lowestDate = dateStr;
    }

    if (rollingBalance > highestBalance) {
      highestBalance = rollingBalance;
      highestDate = dateStr;
    }

    const isBelowBuffer = rollingBalance < settings.safetyBuffer;
    const isNegative = rollingBalance < 0;

    if (isBelowBuffer) daysBelowBuffer++;
    if (isNegative) daysNegative++;

    daily.push({
      date: dateStr,
      displayDate: formatDisplayDate(dateStr),
      dayOfWeek: formatDayOfWeek(dateStr),
      dayNumber: i + 1,
      inflows: Math.round(dayInflows * 100) / 100,
      outflows: Math.round(dayOutflows * 100) / 100,
      netChange: Math.round(netChange * 100) / 100,
      startingBalance: Math.round(dayStartBalance * 100) / 100,
      endingBalance: rollingBalance,
      events: dayEvents,
      isBelowBuffer,
      isNegative,
      isLowestPoint: false,
    });
  }

  // Mark lowest point item
  const lowestItem = daily.find((d) => d.date === lowestDate);
  if (lowestItem) {
    lowestItem.isLowestPoint = true;
  }

  // Calculate safe days remaining before dipping below buffer or 0
  let safeDaysRemaining: number | 'inf' = 'inf';
  const firstDipIndex = daily.findIndex((d) => d.endingBalance < settings.safetyBuffer);
  if (firstDipIndex !== -1) {
    safeDaysRemaining = firstDipIndex;
  }

  const burnRatePerDay =
    settings.horizonDays > 0
      ? Math.round(((totalOutflows - totalInflows) / settings.horizonDays) * 100) / 100
      : 0;

  const summary: ProjectionSummary = {
    startingBalance: Math.round(initialBalance * 100) / 100,
    endingBalance: rollingBalance,
    lowestBalance: Math.round(lowestBalance * 100) / 100,
    lowestDate,
    highestBalance: Math.round(highestBalance * 100) / 100,
    highestDate,
    totalInflows: Math.round(totalInflows * 100) / 100,
    totalOutflows: Math.round(totalOutflows * 100) / 100,
    netChange: Math.round((rollingBalance - initialBalance) * 100) / 100,
    daysBelowBuffer,
    daysNegative,
    burnRatePerDay,
    safeDaysRemaining,
  };

  return { daily, summary };
}

/**
 * Computes credit card float, daily accruals, and projected statement settlements.
 * Shows the user how expenses accumulate on the card without reducing liquid cash,
 * and tracks the statement payoff against the scheduled Chequing payment.
 */
export function computeCreditCardObligations(
  accounts: YnabAccount[],
  scheduledTransactions: YnabScheduledTransaction[],
  daily: DailyProjection[],
  startDateStr: string,
  horizonDays: number,
): CreditCardObligation[] {
  const cardAccounts = accounts.filter((a) => isCreditCardAccount(a));

  const startDate = parseDateISO(startDateStr);
  const endDate = addDays(startDate, horizonDays - 1);
  const endDateStr = formatDateISO(endDate);

  return cardAccounts.map((card) => {
    // Current debt owed on credit card (YNAB stores debt as negative numbers)
    const currentBalance = Math.round(Math.max(0, -card.balance) * 100) / 100;

    // Look for ALL scheduled payment transactions that match this card
    const matchingPaymentTxs = scheduledTransactions.filter((tx) =>
      matchScheduledPaymentToCard(tx, card, accounts),
    );

    // Prioritize upcoming transactions on or after startDateStr, sorted by date_next ascending
    const futureTxs = matchingPaymentTxs.filter((tx) => tx.date_next >= startDateStr);
    futureTxs.sort((a, b) => a.date_next.localeCompare(b.date_next));

    // Fallback: past transactions sorted descending (most recent first)
    const pastTxs = matchingPaymentTxs.filter((tx) => tx.date_next < startDateStr);
    pastTxs.sort((a, b) => b.date_next.localeCompare(a.date_next));

    const scheduledPaymentTx = futureTxs[0] || pastTxs[0] || matchingPaymentTxs[0];

    const nextPaymentDate = scheduledPaymentTx?.date_next;
    const scheduledPaymentAmount = scheduledPaymentTx
      ? Math.round(Math.abs(scheduledPaymentTx.amount) * 100) / 100
      : 0;
    const sourceCheckingAccount = scheduledPaymentTx
      ? accounts.find((a) => a.id === scheduledPaymentTx.account_id)
      : undefined;

    // Calculate accumulation window: up to next payment date or 30 days
    const cutoffDateStr =
      nextPaymentDate && nextPaymentDate <= endDateStr
        ? nextPaymentDate
        : formatDateISO(addDays(startDate, Math.min(30, horizonDays)));

    // Scheduled transactions charged to this credit card
    const cardTransactions = scheduledTransactions.filter(
      (tx) => tx.enabled && tx.account_id === card.id && tx.amount < 0,
    );

    const upcomingCardCharges: CreditCardCharge[] = [];
    let accumulatedChargesBeforePayment = 0;

    for (const ctx of cardTransactions) {
      const occurrences = generateOccurrencesForScheduledTx(ctx, startDateStr, cutoffDateStr);
      for (const occ of occurrences) {
        const chargeAmount = Math.round(Math.abs(ctx.amount) * 100) / 100;
        upcomingCardCharges.push({
          id: `${ctx.id}-${occ}`,
          date: occ,
          payee: ctx.payee_name,
          amount: chargeAmount,
          category: ctx.category_name,
          frequency: ctx.frequency,
        });
        accumulatedChargesBeforePayment += chargeAmount;
      }
    }

    // Sort upcoming charges chronologically
    upcomingCardCharges.sort((a, b) => a.date.localeCompare(b.date));

    accumulatedChargesBeforePayment = Math.round(accumulatedChargesBeforePayment * 100) / 100;
    const projectedStatementPayoff =
      Math.round((currentBalance + accumulatedChargesBeforePayment) * 100) / 100;
    const variance = Math.round((projectedStatementPayoff - scheduledPaymentAmount) * 100) / 100;

    // Find projected Chequing balance on payment day
    let projectedCheckingBalanceOnDueDate: number | undefined;
    let isFullyCovered = true;

    if (nextPaymentDate) {
      const dayProj = daily.find((d) => d.date === nextPaymentDate);
      if (dayProj) {
        // Starting balance of Chequing before payment clears
        projectedCheckingBalanceOnDueDate = dayProj.startingBalance;
        isFullyCovered =
          dayProj.startingBalance >= (scheduledPaymentAmount || projectedStatementPayoff);
      }
    } else {
      const defaultChk =
        sourceCheckingAccount?.balance ??
        accounts.find((a) => a.includedInProjection)?.balance ??
        0;
      projectedCheckingBalanceOnDueDate = defaultChk;
      isFullyCovered = defaultChk >= projectedStatementPayoff;
    }

    // Generate all upcoming payment occurrences across the horizon for this card
    const upcomingPaymentOccurrences: ProjectedPaymentOccurrence[] = [];
    for (const ptx of matchingPaymentTxs) {
      if (!ptx.enabled) continue;
      const occs = generateOccurrencesForScheduledTx(ptx, startDateStr, endDateStr);
      const srcAcc = accounts.find((a) => a.id === ptx.account_id);
      const srcName = ptx.account_name || srcAcc?.name || 'Chequing';
      const pAmount = Math.round(Math.abs(ptx.amount) * 100) / 100;

      for (const occDate of occs) {
        const dayProj = daily.find((d) => d.date === occDate);
        const bankBal = dayProj?.startingBalance ?? srcAcc?.balance ?? 0;
        upcomingPaymentOccurrences.push({
          date: occDate,
          amount: pAmount,
          sourceAccountId: ptx.account_id,
          sourceAccountName: srcName,
          cycleNumber: 1, // updated after sorting
          projectedBankBalanceOnDueDate: bankBal,
          isCovered: bankBal >= pAmount,
        });
      }
    }
    upcomingPaymentOccurrences.sort((a, b) => a.date.localeCompare(b.date));
    upcomingPaymentOccurrences.forEach((po, idx) => {
      po.cycleNumber = idx + 1;
    });

    return {
      cardAccount: card,
      currentBalance,
      scheduledPaymentTx,
      sourceCheckingAccount,
      nextPaymentDate,
      scheduledPaymentAmount,
      accumulatedChargesBeforePayment,
      projectedStatementPayoff,
      variance,
      upcomingCardCharges,
      projectedCheckingBalanceOnDueDate,
      isFullyCovered,
      upcomingPaymentOccurrences,
    };
  });
}
