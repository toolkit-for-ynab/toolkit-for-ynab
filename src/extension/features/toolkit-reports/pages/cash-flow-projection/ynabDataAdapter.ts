import moment from 'moment';
import { Collections } from 'toolkit/extension/utils/collections';
import {
  getAllBudgetMonthsViewModel,
  getApplicationService,
  getBudgetViewModel,
  getEntityManager,
  getSelectedMonth,
  toUTCMoment,
} from 'toolkit/extension/utils/ynab';
import { getCurrentBudgetId } from 'toolkit/extension/features/toolkit-reports/utils/url-navigation';
import type { YNABAccount } from 'toolkit/types/ynab/data/account';
import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import { YNABAccountType } from 'toolkit/types/ynab/window/ynab-enums';
import type { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';
import type {
  AccountType,
  GoalType,
  RecurrenceFrequency,
  YnabAccount,
  YnabCategoryGoal,
  YnabScheduledTransaction,
} from './types';
import { interpretYnabGoalCadence, isCreditCardName, normalizeFrequency } from './projectionEngine';

export interface LiveYnabBudgetData {
  budgetId: string;
  budgetName: string;
  accounts: YnabAccount[];
  scheduledTransactions: YnabScheduledTransaction[];
  categoryGoals: YnabCategoryGoal[];
}

interface RawYnabAccount extends Omit<YNABAccount, 'accountCalculation'> {
  closed?: boolean;
  isTombstone?: boolean;
  accountCalculation?: {
    balance?: number;
    clearedBalance?: number;
    unclearedBalance?: number;
    isTombstone?: boolean;
  };
}

interface RawYnabSubCategory {
  entityId?: string;
  masterCategoryId?: string;
  accountId?: string | null;
  internalName?: string | null;
  name?: string;
  isTombstone?: boolean;
  isHidden?: boolean;
  goalType?: GoalType | null;
  goalTargetAmount?: number | null;
  goalTarget?: number | null;
  goalCadence?: number | null;
  goalCadenceFrequency?: number | null;
  goalDay?: number | null;
  goalTargetMonth?: DateWithoutTime | string | null;
  goalTargetDate?: DateWithoutTime | string | null;
  __goalTargetDate?: DateWithoutTime | string | null;
  goalCreatedOn?: DateWithoutTime | string | null;
  __goalCreatedOn?: DateWithoutTime | string | null;
  goalCreationMonth?: DateWithoutTime | string | null;
}

interface RawMonthlySubCatCalc {
  goalUnderFunded?: number | null;
  goalOverallLeft?: number | null;
  goalOverallFunded?: number | null;
  goalTargetMonth?: DateWithoutTime | string | null;
  budgeted?: number;
  activity?: number;
  balance?: number;
  goalTarget?: number | null;
  goalType?: GoalType | null;
  goalDay?: number | null;
  goalCadence?: number | null;
  goalCadenceFrequency?: number | null;
}

interface EntityManagerExt {
  budgetVersionName?: string;
  getBudgetVersion?: () => { versionName?: string };
  getAllAccounts?: () => RawYnabAccount[];
  getAllAccountCalculations?: () => Array<
    RawYnabAccount['accountCalculation'] & { accountId?: string }
  >;
  getAllPayees?: () => Array<{
    entityId?: string;
    name?: string;
    transferAccountId?: string | null;
  }>;
  getAllSubCategories?: () => RawYnabSubCategory[];
  getAllMasterCategories?: () => Array<{
    entityId?: string;
    name?: string;
    isTombstone?: boolean;
    isHiddenMasterCategory?: () => boolean;
    isInternalMasterCategory?: () => boolean;
  }>;
  getMonthlySubCategoryBudgetCalculationByMonthlySubCategoryBudgetId?: (
    id: string,
  ) => RawMonthlySubCatCalc | undefined;
}

function toArraySafe<T>(col: unknown): T[] {
  if (!col) return [];
  if (Array.isArray(col)) return col as T[];
  const obj = col as {
    collectionItems?: T[];
    forEach?: (cb: (item: T) => void) => void;
    toArray?: () => T[];
  };
  if (Array.isArray(obj.collectionItems)) return obj.collectionItems;
  if (typeof obj.forEach === 'function') {
    const out: T[] = [];
    obj.forEach((item) => out.push(item));
    return out;
  }
  if (typeof obj.toArray === 'function') return obj.toArray();
  return [];
}

const toDollars = (milli?: number | null) => (milli ? Math.round((milli / 1000) * 100) / 100 : 0);

function dateLikeToISO(value?: DateWithoutTime | string | null): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value.split('T')[0];
  const raw = value as unknown as {
    _internalUTCMoment?: string;
    toISOString?: () => string;
  };
  try {
    const formatted = toUTCMoment(value).format('YYYY-MM-DD');
    if (formatted && formatted !== 'Invalid date') return formatted;
  } catch {}
  if (typeof raw._internalUTCMoment === 'string') {
    return raw._internalUTCMoment.split('T')[0];
  }
  return typeof raw.toISOString === 'function' ? raw.toISOString().split('T')[0] : undefined;
}

function mapAccountType(
  accountType: YNABAccountType | string,
  name: string,
  onBudget: boolean,
): AccountType {
  if (accountType === YNABAccountType.Checking) return 'checking';
  if (accountType === YNABAccountType.Savings) return 'savings';
  if (
    accountType === YNABAccountType.CreditCard ||
    accountType === YNABAccountType.LineOfCredit ||
    (onBudget && isCreditCardName(name))
  ) {
    return 'creditCard';
  }
  if (accountType === YNABAccountType.Cash) return 'cash';
  return 'other';
}

export function getActiveBudgetMeta(): { budgetId: string; budgetName: string } {
  const budgetId = getApplicationService()?.budgetVersionId || getCurrentBudgetId() || 'default';
  const em = getEntityManager() as unknown as EntityManagerExt;
  const bvm = getBudgetViewModel() as unknown as { budgetVersionName?: string };
  const domName =
    typeof document !== 'undefined'
      ? document
          .querySelector('.sidebar-budget-name, .nav-budget-name, .budget-name')
          ?.textContent?.trim()
      : undefined;
  return {
    budgetId,
    budgetName:
      em?.budgetVersionName ||
      em?.getBudgetVersion?.()?.versionName ||
      bvm?.budgetVersionName ||
      domName ||
      'Live YNAB Budget',
  };
}

function buildCalcIndexBySubCatMonth(): Map<string, RawMonthlySubCatCalc> {
  const index = new Map<string, RawMonthlySubCatCalc>();
  const vm = getAllBudgetMonthsViewModel() as unknown as {
    monthlySubCategoryBudgetCalculationsCollection?: unknown;
  } | null;
  const items = toArraySafe<
    RawMonthlySubCatCalc & {
      entityId?: string;
      subCategoryId?: string;
      monthlyBudgetId?: string;
      month?: DateWithoutTime | string | null;
    }
  >(vm?.monthlySubCategoryBudgetCalculationsCollection);

  for (const item of items) {
    if (!item) continue;
    let mk: string | undefined;
    let subId: string | undefined = item.subCategoryId;
    if (item.entityId) {
      const parts = item.entityId.split('/');
      if (parts.length >= 3) {
        mk = parts[1].slice(0, 7);
        if (!subId) subId = parts.slice(2).join('/');
      }
    }
    if (!mk && item.monthlyBudgetId) {
      const m = item.monthlyBudgetId.match(/(\d{4}-\d{2})/);
      if (m) mk = m[1];
    }
    if (!mk && item.month) {
      const iso = dateLikeToISO(item.month);
      if (iso) mk = iso.slice(0, 7);
    }
    if (mk && subId) {
      index.set(`${mk}_${subId}`, item);
    }
  }
  return index;
}

async function getSubCategoryCalcLookup(
  rawSubCats: RawYnabSubCategory[],
): Promise<Map<string, RawMonthlySubCatCalc>> {
  const lookup = new Map<string, RawMonthlySubCatCalc>();
  let vm = getAllBudgetMonthsViewModel() as unknown as {
    monthlySubCategoryBudgetCalculationsCollection?: {
      findItemByEntityId?: (id: string) => RawMonthlySubCatCalc | undefined;
    };
  } | null;
  if (
    !vm &&
    typeof ynab?.YNABSharedLib?.getBudgetViewModel_AllBudgetMonthsViewModel === 'function'
  ) {
    try {
      vm = await ynab.YNABSharedLib.getBudgetViewModel_AllBudgetMonthsViewModel();
    } catch {}
  }
  const calcsCol = vm?.monthlySubCategoryBudgetCalculationsCollection;
  const calcIndex = buildCalcIndexBySubCatMonth();
  const monthKeys = Array.from(
    new Set(
      [moment().format('YYYY-MM'), getSelectedMonth()?.format('YYYY-MM')].filter((k): k is string =>
        Boolean(k),
      ),
    ),
  );
  const em = getEntityManager() as unknown as EntityManagerExt;

  for (const subCat of rawSubCats) {
    if (!subCat?.entityId) continue;
    for (const mk of monthKeys) {
      const entityKey = `mcbc/${mk}/${subCat.entityId}`;
      const found =
        calcIndex.get(`${mk}_${subCat.entityId}`) ||
        calcsCol?.findItemByEntityId?.(entityKey) ||
        calcsCol?.findItemByEntityId?.(`mcbc/${mk}-01/${subCat.entityId}`) ||
        em?.getMonthlySubCategoryBudgetCalculationByMonthlySubCategoryBudgetId?.(
          `m/${mk}/${subCat.entityId}`,
        ) ||
        em?.getMonthlySubCategoryBudgetCalculationByMonthlySubCategoryBudgetId?.(entityKey);
      if (found) {
        lookup.set(subCat.entityId, found);
        break;
      }
    }
  }
  return lookup;
}

async function getGoalMonthlyAllocationsLookup(
  rawSubCats: RawYnabSubCategory[],
  currentMonthKey: string,
): Promise<Map<string, Record<string, number>>> {
  const result = new Map<string, Record<string, number>>();
  let vm = getAllBudgetMonthsViewModel() as unknown as {
    monthlySubCategoryBudgetCalculationsCollection?: {
      findItemByEntityId?: (id: string) => RawMonthlySubCatCalc | undefined;
    };
  } | null;
  if (
    !vm &&
    typeof ynab?.YNABSharedLib?.getBudgetViewModel_AllBudgetMonthsViewModel === 'function'
  ) {
    try {
      vm = await ynab.YNABSharedLib.getBudgetViewModel_AllBudgetMonthsViewModel();
    } catch {}
  }
  const calcsCol = vm?.monthlySubCategoryBudgetCalculationsCollection;
  const calcIndex = buildCalcIndexBySubCatMonth();
  const em = getEntityManager() as unknown as EntityManagerExt;
  const [cy, cm] = currentMonthKey.split('-').map(Number);

  for (const sc of rawSubCats) {
    if (!sc?.entityId || sc.isTombstone || sc.isHidden || sc.accountId || sc.internalName) continue;
    const targetIso = dateLikeToISO(sc.goalTargetDate ?? sc.__goalTargetDate ?? sc.goalTargetMonth);
    const targetMk = targetIso ? targetIso.slice(0, 7) : undefined;
    let monthsAhead = 18;
    if (targetMk && targetMk >= currentMonthKey) {
      const [ty, tm] = targetMk.split('-').map(Number);
      monthsAhead = Math.min(60, Math.max(1, (ty - cy) * 12 + (tm - cm) + 1));
    }

    const allocated: Record<string, number> = {};
    for (let offset = 0; offset < monthsAhead; offset++) {
      const d = new Date(cy, cm - 1 + offset, 1);
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const entityKey = `mcbc/${mk}/${sc.entityId}`;
      const mCalc =
        calcIndex.get(`${mk}_${sc.entityId}`) ||
        calcsCol?.findItemByEntityId?.(entityKey) ||
        calcsCol?.findItemByEntityId?.(`mcbc/${mk}-01/${sc.entityId}`) ||
        em?.getMonthlySubCategoryBudgetCalculationByMonthlySubCategoryBudgetId?.(
          `m/${mk}/${sc.entityId}`,
        ) ||
        em?.getMonthlySubCategoryBudgetCalculationByMonthlySubCategoryBudgetId?.(entityKey);
      if (mCalc && typeof mCalc.budgeted === 'number' && mCalc.budgeted > 0) {
        allocated[mk] = toDollars(mCalc.budgeted);
      }
    }
    if (Object.keys(allocated).length > 0) {
      result.set(sc.entityId, allocated);
    }
  }
  return result;
}

export async function readLiveYnabBudgetData(
  allScheduledTransactions: YNABTransaction[],
): Promise<LiveYnabBudgetData> {
  const { budgetId, budgetName } = getActiveBudgetMeta();
  const em = getEntityManager() as unknown as EntityManagerExt;
  const accountsCol = Collections.accountsCollection;
  const accountCalcsCol = Collections.accountCalculationsCollection as unknown as {
    findItemByAccountId?: (id: string) => RawYnabAccount['accountCalculation'];
  };

  const calcsByAccountId = new Map<string, RawYnabAccount['accountCalculation']>();
  for (const c of toArraySafe<RawYnabAccount['accountCalculation'] & { accountId?: string }>(
    em?.getAllAccountCalculations?.(),
  )) {
    if (c?.accountId) calcsByAccountId.set(c.accountId, c);
  }

  let rawGroups: RawYnabAccount[] = [
    ...toArraySafe<RawYnabAccount>(accountsCol?.getCashAccounts?.()),
    ...toArraySafe<RawYnabAccount>(accountsCol?.getCreditAccounts?.()),
    ...toArraySafe<RawYnabAccount>(accountsCol?.getTrackingAccounts?.()),
    ...toArraySafe<RawYnabAccount>(accountsCol?.getLoanAccounts?.()),
  ];
  if (rawGroups.length === 0) {
    rawGroups = toArraySafe<RawYnabAccount>(em?.getAllAccounts?.() || accountsCol);
  }

  const seen = new Set<string>();
  const allAccountsById = new Map<string, RawYnabAccount>();
  const accounts: YnabAccount[] = [];
  for (const rawAcc of rawGroups) {
    if (!rawAcc?.entityId || seen.has(rawAcc.entityId)) continue;
    seen.add(rawAcc.entityId);
    allAccountsById.set(rawAcc.entityId, rawAcc);
    if (rawAcc.isTombstone || rawAcc.closed) continue;
    const calc =
      rawAcc.accountCalculation ||
      accountCalcsCol?.findItemByAccountId?.(rawAcc.entityId) ||
      calcsByAccountId.get(rawAcc.entityId);
    if (calc?.isTombstone) continue;
    const cleared = calc?.clearedBalance ?? 0;
    const uncleared = calc?.unclearedBalance ?? 0;
    const balance = typeof calc?.balance === 'number' ? calc.balance : cleared + uncleared;
    const type = mapAccountType(rawAcc.accountType, rawAcc.accountName, Boolean(rawAcc.onBudget));
    accounts.push({
      id: rawAcc.entityId,
      name: rawAcc.accountName,
      type,
      balance: toDollars(balance),
      cleared_balance: toDollars(cleared),
      uncleared_balance: toDollars(uncleared),
      closed: Boolean(rawAcc.closed),
      on_budget: Boolean(rawAcc.onBudget),
      includedInProjection: Boolean(rawAcc.onBudget) && type === 'checking',
    });
  }

  const payeesMap = new Map<string, { name?: string; transferAccountId?: string | null }>();
  for (const p of toArraySafe<{
    entityId?: string;
    name?: string;
    transferAccountId?: string | null;
  }>(em?.getAllPayees?.() || Collections.payeesCollection)) {
    if (p?.entityId) payeesMap.set(p.entityId, p);
  }

  const subCatsMap = new Map<string, RawYnabSubCategory>();
  const rawSubCats = toArraySafe<RawYnabSubCategory>(
    em?.getAllSubCategories?.() || Collections.subCategoriesCollection,
  );
  for (const sc of rawSubCats) if (sc?.entityId) subCatsMap.set(sc.entityId, sc);

  const subTxByParent = new Map<string, YNABTransaction[]>();
  for (const st of allScheduledTransactions || []) {
    if (st.isScheduledSubTransaction && !st.isTombstone && st.parentEntityId) {
      const list = subTxByParent.get(st.parentEntityId) || [];
      list.push(st);
      subTxByParent.set(st.parentEntityId, list);
    }
  }

  interface MappedScheduledEntry {
    tx: YnabScheduledTransaction;
    transferTransactionId?: string | null;
  }

  const mappedEntries: MappedScheduledEntry[] = (allScheduledTransactions || [])
    .filter((st) => !st.isScheduledSubTransaction && !st.isTombstone && Boolean(st.date))
    .map((st) => {
      const acc = accounts.find((a) => a.id === st.accountId) || allAccountsById.get(st.accountId);
      const accName =
        (acc && 'name' in acc ? acc.name : acc?.accountName) || st.accountName || 'Account';
      const subCat = st.subCategoryId ? subCatsMap.get(st.subCategoryId) : undefined;
      const payee = st.payeeId ? payeesMap.get(st.payeeId) : undefined;
      let transferAccountId = st.transferAccountId || payee?.transferAccountId || undefined;
      if (!transferAccountId) {
        const childSubs = subTxByParent.get(st.entityId) || st.subTransactions || [];
        const subWithTransfer = childSubs.find((sub) => Boolean(sub.transferAccountId));
        if (subWithTransfer?.transferAccountId)
          transferAccountId = subWithTransfer.transferAccountId;
      }
      const rawPayee = (st.payeeName || payee?.name || '').trim();
      let extractedTarget = '';
      if (/^transfer\s*:\s*/i.test(rawPayee))
        extractedTarget = rawPayee.replace(/^transfer\s*:\s*/i, '').trim();
      else if (/^transfer\s+(to|from)\s+/i.test(rawPayee))
        extractedTarget = rawPayee.replace(/^transfer\s+(to|from)\s+/i, '').trim();
      else if (/^payment\s+(to|for)\s+/i.test(rawPayee))
        extractedTarget = rawPayee.replace(/^payment\s+(to|for)\s+/i, '').trim();

      if (!transferAccountId && extractedTarget) {
        const tSearch = extractedTarget.toLowerCase();
        const matched = accounts.find(
          (a) =>
            a.id !== st.accountId &&
            (a.name.toLowerCase().trim() === tSearch ||
              a.name
                .toLowerCase()
                .replace(/\s*\([^)]*\)/g, '')
                .trim() === tSearch),
        );
        if (matched) transferAccountId = matched.id;
      }
      const targetAcc = transferAccountId
        ? accounts.find((a) => a.id === transferAccountId) || allAccountsById.get(transferAccountId)
        : undefined;
      const targetName =
        (targetAcc ? ('name' in targetAcc ? targetAcc.name : targetAcc.accountName) : undefined) ||
        extractedTarget ||
        undefined;
      const isTransfer = Boolean(transferAccountId || extractedTarget);
      const dateStr = dateLikeToISO(st.date) || moment().format('YYYY-MM-DD');
      const hasInOut = typeof st.inflow === 'number' || typeof st.outflow === 'number';
      const signedInOut = (st.inflow || 0) - (st.outflow || 0);
      const amountMilli = hasInOut && signedInOut !== 0 ? signedInOut : st.amount ?? 0;

      const splitChildSubs = subTxByParent.get(st.entityId) || st.subTransactions || [];

      return {
        transferTransactionId: st.transferTransactionId || st.transferTransaction?.entityId || null,
        tx: {
          id: st.entityId,
          date_first: dateStr,
          date_next: dateStr,
          frequency: (st.frequency || 'never') as RecurrenceFrequency,
          amount: toDollars(amountMilli),
          memo: st.memo || undefined,
          payee_name:
            rawPayee ||
            (isTransfer && targetName ? `Transfer : ${targetName}` : 'Scheduled Transaction'),
          category_id: st.subCategoryId || undefined,
          category_name:
            subCat?.name ||
            st.subCategoryNameWrapped ||
            (isTransfer ? 'Internal Transfer' : undefined),
          account_id: st.accountId,
          account_name: accName,
          transfer_account_id: transferAccountId,
          transfer_account_name: targetName,
          split_categories:
            splitChildSubs.length > 0
              ? splitChildSubs
                  .filter((sub) => !sub.isTombstone && Boolean(sub.subCategoryId))
                  .map((sub) => {
                    const subSc = sub.subCategoryId ? subCatsMap.get(sub.subCategoryId) : undefined;
                    const subHasInOut =
                      typeof sub.inflow === 'number' || typeof sub.outflow === 'number';
                    const subSigned = (sub.inflow || 0) - (sub.outflow || 0);
                    const subMilli = subHasInOut && subSigned !== 0 ? subSigned : sub.amount ?? 0;
                    return {
                      category_id: sub.subCategoryId || undefined,
                      category_name: subSc?.name || sub.subCategoryNameWrapped || undefined,
                      amount: toDollars(subMilli),
                    };
                  })
              : undefined,
          enabled: true,
        },
      };
    });

  // Deduplicate YNAB's mirror transfer legs (YNAB emits two rows per transfer: outflow on sender, inflow on receiver).
  // Keep one canonical row per transfer (preferring the outflow leg where amount < 0 so source -> target matches money flow).
  const byId = new Map<string, number>();
  mappedEntries.forEach((entry, idx) => byId.set(entry.tx.id, idx));
  const consumed = new Set<number>();
  const scheduledTransactions: YnabScheduledTransaction[] = [];

  const pickCanonicalIndex = (i: number, j: number): number => {
    const a = mappedEntries[i].tx;
    const b = mappedEntries[j].tx;
    if (a.amount < 0 && b.amount >= 0) return i;
    if (b.amount < 0 && a.amount >= 0) return j;
    return i;
  };

  for (let i = 0; i < mappedEntries.length; i++) {
    if (consumed.has(i)) continue;
    const cur = mappedEntries[i];
    let pairedIdx = -1;

    if (cur.transferTransactionId && byId.has(cur.transferTransactionId)) {
      const candidateIdx = byId.get(cur.transferTransactionId)!;
      if (candidateIdx !== i && !consumed.has(candidateIdx)) {
        pairedIdx = candidateIdx;
      }
    }

    if (
      pairedIdx === -1 &&
      cur.tx.transfer_account_id &&
      cur.tx.account_id !== cur.tx.transfer_account_id &&
      cur.tx.amount !== 0
    ) {
      const curFreq = normalizeFrequency(cur.tx.frequency);
      for (let j = i + 1; j < mappedEntries.length; j++) {
        if (consumed.has(j)) continue;
        const other = mappedEntries[j].tx;
        if (
          other.transfer_account_id === cur.tx.account_id &&
          other.account_id === cur.tx.transfer_account_id &&
          other.date_next === cur.tx.date_next &&
          normalizeFrequency(other.frequency) === curFreq &&
          Math.round((other.amount + cur.tx.amount) * 100) === 0
        ) {
          pairedIdx = j;
          break;
        }
      }
    }

    if (pairedIdx !== -1) {
      consumed.add(i);
      consumed.add(pairedIdx);
      scheduledTransactions.push(mappedEntries[pickCanonicalIndex(i, pairedIdx)].tx);
    } else {
      consumed.add(i);
      scheduledTransactions.push(cur.tx);
    }
  }

  const masterCatsMap = new Map<
    string,
    {
      name?: string;
      isTombstone?: boolean;
      isHiddenMasterCategory?: () => boolean;
      isInternalMasterCategory?: () => boolean;
    }
  >();
  for (const mc of toArraySafe<{
    entityId?: string;
    name?: string;
    isTombstone?: boolean;
    isHiddenMasterCategory?: () => boolean;
    isInternalMasterCategory?: () => boolean;
  }>(em?.getAllMasterCategories?.() || Collections.masterCategoriesCollection)) {
    if (mc?.entityId) masterCatsMap.set(mc.entityId, mc);
  }
  const subCatCalcs = await getSubCategoryCalcLookup(rawSubCats);
  const monthlyAllocationsBySubCat = await getGoalMonthlyAllocationsLookup(
    rawSubCats,
    moment().format('YYYY-MM'),
  );

  const categoryGoals: YnabCategoryGoal[] = [];
  for (const sc of rawSubCats) {
    if (!sc.entityId || sc.isTombstone || sc.isHidden) continue;
    const mc = sc.masterCategoryId ? masterCatsMap.get(sc.masterCategoryId) : undefined;
    if (
      mc?.isTombstone ||
      mc?.isHiddenMasterCategory?.() ||
      mc?.isInternalMasterCategory?.() ||
      sc.accountId ||
      sc.internalName ||
      /^(Internal Master Category|Credit Card Payments)$/i.test(mc?.name || '')
    ) {
      continue;
    }
    const calc = subCatCalcs.get(sc.entityId);
    const goalType = (sc.goalType || calc?.goalType || null) as GoalType | null;
    const currentMonthKey = moment().format('YYYY-MM');

    if (!goalType) {
      const assignedMonths = { ...(monthlyAllocationsBySubCat.get(sc.entityId) || {}) };
      if ((calc?.budgeted ?? 0) > 0 && !assignedMonths[currentMonthKey]) {
        assignedMonths[currentMonthKey] = toDollars(calc?.budgeted);
      }
      if (Object.keys(assignedMonths).length === 0) continue;

      const cadence = interpretYnabGoalCadence({
        goal_type: null,
        name: sc.name,
      });

      categoryGoals.push({
        id: sc.entityId,
        category_group_name: mc?.name || 'Categories',
        name: sc.name || 'Category',
        budgeted: toDollars(calc?.budgeted),
        activity: toDollars(calc?.activity),
        balance: toDollars(calc?.balance),
        goal_type: null,
        goal_target: 0,
        isApportioned: false,
        isRepeatingCycle: false,
        monthlyAllocated: assignedMonths,
        ynabCadenceLabel: cadence.label,
        ynabCadenceType: cadence.type,
        enabled: true,
        includeAsCashFlow: true,
        distributionMode: 'ynab_cadence',
      });
      continue;
    }

    const rawTargetDateISO = dateLikeToISO(
      sc.goalTargetDate ?? sc.__goalTargetDate ?? sc.goalTargetMonth ?? calc?.goalTargetMonth,
    );
    const rawGoalDay =
      typeof sc.goalDay === 'number'
        ? sc.goalDay
        : typeof calc?.goalDay === 'number'
        ? calc.goalDay
        : undefined;
    const goalCadence =
      typeof sc.goalCadence === 'number'
        ? sc.goalCadence
        : typeof calc?.goalCadence === 'number'
        ? calc.goalCadence
        : undefined;
    const goalCadenceFrequency =
      typeof sc.goalCadenceFrequency === 'number'
        ? sc.goalCadenceFrequency
        : typeof calc?.goalCadenceFrequency === 'number'
        ? calc.goalCadenceFrequency
        : undefined;

    const isRepeatingCycle =
      goalCadence === 13 ||
      (goalCadence === 1 && typeof goalCadenceFrequency === 'number' && goalCadenceFrequency > 1);

    // Non-repeating Target Date goals (TBD or NEED with goalCadence 0/undefined) stop at goalTargetDate.
    // Repeating multi-month/yearly goals (goalCadence 13 or cadence 1 freq > 1) roll forward continuously.
    const goalTargetMonth = !isRepeatingCycle ? rawTargetDateISO : undefined;
    const parsedTargetDay = rawTargetDateISO ? Number(rawTargetDateISO.split('-')[2]) : undefined;
    const goalDay =
      rawGoalDay && rawGoalDay > 0
        ? rawGoalDay
        : parsedTargetDay && parsedTargetDay > 1
        ? parsedTargetDay
        : undefined;
    const targetMonthKey = goalTargetMonth ? goalTargetMonth.slice(0, 7) : undefined;
    const isApportioned = goalType === 'TBD' || isRepeatingCycle || Boolean(targetMonthKey);

    const rawTotalTargetMilli =
      goalType === 'TB' || goalType === 'TBD' || isApportioned
        ? sc.goalTargetAmount ?? calc?.goalTarget ?? 0
        : calc?.goalTarget ?? sc.goalTargetAmount ?? 0;

    const monthlyAllocated = { ...(monthlyAllocationsBySubCat.get(sc.entityId) || {}) };
    if ((calc?.budgeted ?? 0) > 0 && !monthlyAllocated[currentMonthKey]) {
      monthlyAllocated[currentMonthKey] = toDollars(calc?.budgeted);
    }

    let effectiveMonthlyTargetMilli = rawTotalTargetMilli;
    let toGoMilli: number | undefined;

    if (isApportioned) {
      const [cy, cm] = currentMonthKey.split('-').map(Number);

      if (isRepeatingCycle) {
        const cycleMonths =
          goalCadence === 13
            ? 12 *
              (typeof goalCadenceFrequency === 'number' && goalCadenceFrequency > 0
                ? goalCadenceFrequency
                : 1)
            : Math.max(1, goalCadenceFrequency || 1);
        if (
          typeof calc?.goalTarget === 'number' &&
          calc.goalTarget > 0 &&
          calc.goalTarget < rawTotalTargetMilli
        ) {
          effectiveMonthlyTargetMilli = calc.goalTarget;
        } else {
          effectiveMonthlyTargetMilli = Math.round(rawTotalTargetMilli / cycleMonths);
        }
      } else if (targetMonthKey) {
        if (targetMonthKey < currentMonthKey) {
          // Past non-repeating Target Date -> 0
          effectiveMonthlyTargetMilli = 0;
          toGoMilli = 0;
        } else {
          const [ty, tm] = targetMonthKey.split('-').map(Number);
          const monthsTotal = Math.max(1, (ty - cy) * 12 + (tm - cm) + 1);

          const budgetedMilli = calc?.budgeted ?? 0;
          const balanceMilli = calc?.balance ?? 0;
          const activityMilli = calc?.activity ?? 0;
          const priorRolloverMilli = Math.max(0, balanceMilli - budgetedMilli - activityMilli);

          let allocatedInWindowCount = 0;
          let sumFutureAllocatedMilli = 0;
          let sumAllAllocatedMilli = 0;

          for (let offset = 0; offset < monthsTotal; offset++) {
            const d = new Date(cy, cm - 1 + offset, 1);
            const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const allocDollars = monthlyAllocated[mk] || 0;
            if (allocDollars > 0) {
              allocatedInWindowCount++;
              const allocMilli = Math.round(allocDollars * 1000);
              sumAllAllocatedMilli += allocMilli;
              if (mk > currentMonthKey) {
                sumFutureAllocatedMilli += allocMilli;
              }
            }
          }

          const unallocatedMonthsCount = Math.max(0, monthsTotal - allocatedInWindowCount);
          if (goalType === 'TBD') {
            toGoMilli = Math.max(
              0,
              rawTotalTargetMilli - Math.max(0, balanceMilli) - sumFutureAllocatedMilli,
            );
          } else {
            toGoMilli = Math.max(
              0,
              rawTotalTargetMilli - priorRolloverMilli - sumAllAllocatedMilli,
            );
          }

          if (toGoMilli <= 0 || unallocatedMonthsCount === 0) {
            effectiveMonthlyTargetMilli = 0;
          } else {
            effectiveMonthlyTargetMilli = Math.round(toGoMilli / unallocatedMonthsCount);
          }
        }
      }
    }

    const cadence = interpretYnabGoalCadence({
      goal_type: goalType,
      goal_cadence: goalCadence,
      goal_cadence_frequency: goalCadenceFrequency,
      goal_day: goalDay,
      goal_target_month: goalTargetMonth,
      isApportioned,
      isRepeatingCycle,
      name: sc.name,
    });

    categoryGoals.push({
      id: sc.entityId,
      category_group_name: mc?.name || 'Categories',
      name: sc.name || 'Category',
      budgeted: toDollars(calc?.budgeted),
      activity: toDollars(calc?.activity),
      balance: toDollars(calc?.balance),
      goal_type: goalType,
      goal_target: toDollars(effectiveMonthlyTargetMilli),
      goal_total_target: isApportioned ? toDollars(rawTotalTargetMilli) : undefined,
      goal_to_go: typeof toGoMilli === 'number' ? toDollars(toGoMilli) : undefined,
      goal_underfunded:
        typeof calc?.goalUnderFunded === 'number' ? toDollars(calc.goalUnderFunded) : undefined,
      isApportioned,
      isRepeatingCycle,
      monthlyAllocated: Object.keys(monthlyAllocated).length > 0 ? monthlyAllocated : undefined,
      goal_target_month: goalTargetMonth,
      goal_day: goalDay,
      goal_cadence: goalCadence,
      goal_cadence_frequency: goalCadenceFrequency,
      goal_creation_month: dateLikeToISO(
        sc.goalCreatedOn ?? sc.__goalCreatedOn ?? sc.goalCreationMonth,
      ),
      ynabCadenceLabel: cadence.label,
      ynabCadenceType: cadence.type,
      enabled: true,
      includeAsCashFlow: goalType === 'NEED' || goalType === 'MF' || goalType === 'TBD',
      distributionMode: 'ynab_cadence',
    });
  }

  return { budgetId, budgetName, accounts, scheduledTransactions, categoryGoals };
}
