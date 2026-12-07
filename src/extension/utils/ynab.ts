import moment, { Moment } from 'moment';
import { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';
import { YNABModalService } from 'toolkit/types/ynab/services/YNABModalService';
import { getRouter, serviceLookup } from './ember';
import { YNABBudgetService } from 'toolkit/types/ynab/services/YNABBudgetService';
import type { YNABAccountsService } from 'toolkit/types/ynab/services/YNABAccountsService';
import type { YNABRegisterGridService } from 'toolkit/types/ynab/services/YNABRegisterGridService';
import type { YNABApplicationService } from 'toolkit/types/ynab/services/YNABApplicationService';

export function getEntityManager() {
  return ynab.YNABSharedLib.defaultInstance.entityManager;
}

// YNAB removed entityManager.getAllMonthlyBudgetCalculations() (#3772).
export function getAllMonthlyBudgetCalculations() {
  const entityManager = getEntityManager();
  return entityManager
    .getAllMonthlyBudgets()
    .map((monthlyBudget) =>
      entityManager.getMonthlyBudgetCalculationByMonthlyBudgetId(monthlyBudget.entityId),
    )
    .filter(Boolean);
}

// YNAB removed DateWithoutTime#toUTCMoment() (#3794).
export function toUTCMoment(date: DateWithoutTime): Moment {
  return moment(date.getUTCTime()).utc();
}

export function getCurrentBudgetDate() {
  const date = getSelectedMonth()?.format('YYYYMM');
  return { year: date?.slice(0, 4), month: date?.slice(4, 6) };
}

export function isCurrentRouteBudgetPage() {
  const currentRoute = getCurrentRouteName();

  return (
    currentRoute === ynab.constants.RouteNames.BudgetSelect ||
    currentRoute === ynab.constants.RouteNames.BudgetIndex
  );
}

export function isCurrentRouteAccountsPage() {
  const currentRoute = getCurrentRouteName();

  return (
    currentRoute === ynab.constants.RouteNames.AccountsSelect ||
    currentRoute === ynab.constants.RouteNames.AccountsIndex
  );
}

export function isCurrentRouteReportPage(
  report?: 'spending' | 'income-expense' | 'net-worth' | 'any',
) {
  const currentRoute = getCurrentRouteName();
  if (report === 'any' || !report) {
    return currentRoute?.includes('reports.');
  }

  return currentRoute === `reports.${report}`;
}

export function getSelectedAccount() {
  const selectedAccountId = serviceLookup<YNABAccountsService>('accounts')?.selectedAccountId;
  if (selectedAccountId) {
    return getEntityManager().getAccountById(selectedAccountId);
  }

  return null;
}

export function getCurrentRouteName() {
  return getRouter()?.currentRouteName;
}

export function getAllBudgetMonthsViewModel() {
  return getBudgetService()?.budgetViewModel?.allBudgetMonthsViewModel;
}

export function getBudgetViewModel() {
  return getBudgetService()?.budgetViewModel;
}

export function getSelectedMonth() {
  return getBudgetViewModel()?.month;
}

export function getApplicationService() {
  return serviceLookup<YNABApplicationService>('application');
}

export function getAccountsService() {
  return serviceLookup<YNABAccountsService>('accounts');
}

export function getBudgetService() {
  return serviceLookup<YNABBudgetService>('budget');
}

export function getModalService() {
  return serviceLookup<YNABModalService>('modal');
}

export function getRegisterGridService() {
  return serviceLookup<YNABRegisterGridService>('registerGrid');
}

export function isCurrentMonthSelected() {
  const today = ynab.utilities.DateWithoutTime.createForToday();
  const selectedMonth = getSelectedMonth();

  if (selectedMonth) {
    return today.equalsByMonth(selectedMonth);
  }

  return false;
}

export function isYNABReady() {
  return (
    typeof $ !== 'undefined' &&
    !$('.ember-view.is-loading').length &&
    typeof ynabToolKit !== 'undefined'
  );
}
