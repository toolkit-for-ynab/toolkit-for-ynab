import debounce from 'debounce';
import { Feature } from 'toolkit/extension/features/feature';
import { formatCurrency } from 'toolkit/extension/utils/currency';
import { getFirstMonthOfBudget } from 'toolkit/extension/utils/date';
import { l10n } from 'toolkit/extension/utils/toolkit';
import {
  getBudgetService,
  getEntityManager,
  isCurrentMonthSelected,
} from 'toolkit/extension/utils/ynab';
import { getBudgetMonthDisplayMasterCategory } from 'toolkit/extension/features/budget/utils';
import {
  buildGroupPacing,
  capFromTargets,
  capFromTrailingAverage,
  hasHistoryBefore,
  spendByMonth,
  spentFromActivity,
} from './utils';

const BADGE_CLASS = 'tk-group-pacing';
const AVERAGE_MONTHS = { 'average-3': 3, 'average-6': 6 };
const HISTORY_RETRY_MS = 1000;
const HISTORY_MAX_RETRIES = 30;

export class CategoryGroupPacing extends Feature {
  historyRetries = 0;

  historyTimer = null;

  injectCSS() {
    return require('./index.css');
  }

  shouldInvoke() {
    return isCurrentMonthSelected();
  }

  destroy() {
    clearTimeout(this.historyTimer);
    $(`.${BADGE_CLASS}`).remove();
  }

  invoke() {
    const today = ynab.utilities.DateWithoutTime.createForToday();
    const months = AVERAGE_MONTHS[ynabToolKit.options.CategoryGroupPacingCap];
    if (months && this.isWaitingForHistory(today, months)) {
      return;
    }

    const subCategories = getBudgetService()?.budgetMonthDisplaySubCategoryItems ?? [];

    $('.budget-table-container .is-master-category').each((_, row) => {
      this.renderGroup(row, subCategories, today);
    });
  }

  debouncedInvoke = debounce(this.invoke, 100);

  observe(changedNodes) {
    if (!this.shouldInvoke()) {
      return;
    }

    if ([...changedNodes].some((node) => node.includes('budget-table-row'))) {
      this.debouncedInvoke();
    }
  }

  onRouteChanged() {
    if (this.shouldInvoke()) {
      this.invoke();
    }
  }

  // YNAB loads older transactions after the budget renders, and an average taken early is too low.
  isWaitingForHistory(today, months) {
    const oldestMonth = today.clone().subtractMonths(months).startOfMonth();
    const isLoaded =
      !getFirstMonthOfBudget().isBefore(oldestMonth) ||
      hasHistoryBefore(getEntityManager().getAllTransactions(), oldestMonth);
    if (isLoaded || this.historyRetries >= HISTORY_MAX_RETRIES) {
      return false;
    }

    clearTimeout(this.historyTimer);
    this.historyTimer = setTimeout(() => {
      this.historyRetries += 1;
      if (this.shouldInvoke()) {
        this.invoke();
      }
    }, HISTORY_RETRY_MS);
    return true;
  }

  renderGroup(row, subCategories, today) {
    const displayItem = getBudgetMonthDisplayMasterCategory(row);
    const masterCategoryId = displayItem?.masterCategory?.entityId;
    if (!masterCategoryId) {
      return;
    }

    const children = subCategories.filter(
      (item) => item.subCategory?.masterCategoryId === masterCategoryId,
    );
    if (!children.length) {
      return;
    }

    const cap = this.capForGroup(children, today);
    if (cap <= 0) {
      row.querySelector(`.${BADGE_CLASS}`)?.remove();
      return;
    }

    const pacing = buildGroupPacing({
      spent: spentFromActivity(children.map((item) => item.activity ?? 0)),
      cap,
      dayOfMonth: today.getDate(),
      daysInMonth: today.daysInMonth(),
    });

    this.paint(row, pacing);
  }

  capForGroup(children, today) {
    const mode = ynabToolKit.options.CategoryGroupPacingCap;
    const months = AVERAGE_MONTHS[mode];
    if (!months) {
      return capFromTargets(children.map((item) => item.goalTarget ?? 0));
    }

    const reduction = parseFloat(ynabToolKit.options.CategoryGroupPacingReduction) || 0;
    return capFromTrailingAverage(this.monthlySpends(children, today, months), reduction);
  }

  // Past months are not in the budget view, so recent spend comes from the transactions.
  monthlySpends(children, today, months) {
    const entityManager = getEntityManager();
    const monthKeys = Array.from({ length: months }, (_, index) =>
      today
        .clone()
        .subtractMonths(index + 1)
        .format('YYYY-MM'),
    );
    const transactions = children.flatMap((item) => {
      const subCategoryId = item.subCategory?.entityId;
      if (!subCategoryId) {
        return [];
      }

      return [
        ...(entityManager.getTransactionsBySubCategoryId(subCategoryId) ?? []),
        ...(entityManager.getSubTransactionsBySubCategoryId(subCategoryId) ?? []),
      ];
    });

    return spendByMonth(transactions, monthKeys);
  }

  paint(row, pacing) {
    const cell = row.querySelector('.budget-table-cell-name');
    if (!cell) {
      return;
    }

    let badge = row.querySelector(`.${BADGE_CLASS}`);
    if (!badge) {
      badge = document.createElement('div');
      badge.className = BADGE_CLASS;
      cell.append(badge);
    }

    const perDay = formatCurrency(pacing.dailySafeToSpend);
    const summary = `${formatCurrency(pacing.spent)} / ${formatCurrency(pacing.cap)}`;
    const text = `${summary} · ${perDay}${l10n('toolkit.groupPacingPerDay', '/day left')}`;
    if (badge.dataset.tkText !== text) {
      badge.dataset.tkText = text;
      badge.textContent = text;
    }

    badge.classList.toggle(`${BADGE_CLASS}--under`, pacing.status === 'under');
    badge.classList.toggle(`${BADGE_CLASS}--near`, pacing.status === 'near');
    badge.classList.toggle(`${BADGE_CLASS}--over`, pacing.status === 'over');
    badge.title = `${text}. ${Math.round(pacing.capUsedRatio * 100)}% of cap spent, ${Math.round(
      pacing.monthElapsedRatio * 100,
    )}% of the month elapsed`;
  }
}
