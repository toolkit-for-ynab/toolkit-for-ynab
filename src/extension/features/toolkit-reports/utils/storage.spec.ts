import { getStoredFilters, storeDateFilters } from './storage';

const mockStore = new Map<string, unknown>();

jest.mock('toolkit/extension/utils/toolkit', () => ({
  getToolkitStorageKey: (key: string, fallback: unknown) =>
    mockStore.has(key) ? mockStore.get(key) : fallback,
  setToolkitStorageKey: (key: string, value: unknown) => mockStore.set(key, value),
}));

jest.mock('toolkit/extension/utils/ynab', () => ({
  getApplicationService: () => ({ budgetVersionId: 'budget-1' }),
}));

jest.mock('toolkit/extension/utils/date', () => ({
  getFirstMonthOfBudget: () => makeDate('2020-01-01'),
  getToday: () => makeDate('2026-12-01'),
}));

function makeDate(iso: string) {
  return { toISOString: () => iso };
}

function dateFilter(fromDate: string, toDate: string) {
  return { fromDate: makeDate(fromDate), toDate: makeDate(toDate) } as never;
}

function setSharedDateRange(enabled: boolean) {
  (global as unknown as { ynabToolKit: { options: Record<string, unknown> } }).ynabToolKit = {
    options: { SharedReportDateRange: enabled },
  };
}

beforeAll(() => {
  (global as unknown as { ynab: unknown }).ynab = {
    utilities: { DateWithoutTime: { createFromISOString: (iso: string) => makeDate(iso) } },
  };
});

beforeEach(() => {
  mockStore.clear();
});

describe('report date filter storage', () => {
  it('keeps each report on its own date range by default', () => {
    setSharedDateRange(false);
    storeDateFilters('inflow-outflow', dateFilter('2026-01-01', '2026-06-01'));
    storeDateFilters('net-worth', dateFilter('2024-01-01', '2024-03-01'));

    expect(getStoredFilters('inflow-outflow').dateFilter.fromDate.toISOString()).toEqual(
      '2026-01-01',
    );
    expect(getStoredFilters('net-worth').dateFilter.fromDate.toISOString()).toEqual('2024-01-01');
  });

  it('gives every report the same date range when sharing is enabled', () => {
    setSharedDateRange(true);
    storeDateFilters('inflow-outflow', dateFilter('2026-01-01', '2026-06-01'));

    expect(getStoredFilters('net-worth').dateFilter.fromDate.toISOString()).toEqual('2026-01-01');
    expect(getStoredFilters('net-worth').dateFilter.toDate.toISOString()).toEqual('2026-06-01');
  });

  it('restores each report’s own range when sharing is turned back off', () => {
    setSharedDateRange(false);
    storeDateFilters('net-worth', dateFilter('2024-01-01', '2024-03-01'));

    setSharedDateRange(true);
    storeDateFilters('inflow-outflow', dateFilter('2026-01-01', '2026-06-01'));

    setSharedDateRange(false);
    expect(getStoredFilters('net-worth').dateFilter.fromDate.toISOString()).toEqual('2024-01-01');
  });

  it('leaves account and category filters per-report while the date range is shared', () => {
    setSharedDateRange(true);
    storeDateFilters('inflow-outflow', dateFilter('2026-01-01', '2026-06-01'));
    mockStore.set('budget-1-net-worth-account-filters', ['account-1']);

    expect([...getStoredFilters('net-worth').accountFilterIds]).toEqual(['account-1']);
    expect([...getStoredFilters('inflow-outflow').accountFilterIds]).toEqual([]);
  });
});
