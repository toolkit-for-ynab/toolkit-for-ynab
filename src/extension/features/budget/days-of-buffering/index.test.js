import moment from 'moment';
import { DaysOfBuffering } from './index';

let mockTransactions = [];
let mockFirstMonth;
let mockOnBudgetPage = true;

const makeDate = (value) => ({
  addMonths: (count) => makeDate(moment.utc(value).add(count, 'months')),
  clone: () => makeDate(value),
  isBefore: (other) => moment.utc(value).isBefore(other.value),
  subtractDays: (count) => makeDate(moment.utc(value).subtract(count, 'days')),
  value: moment.utc(value),
});

jest.mock('toolkit/extension/utils/ynab', () => ({
  getEntityManager: () => ({ getAllTransactions: () => mockTransactions }),
  isCurrentRouteBudgetPage: () => mockOnBudgetPage,
}));
jest.mock('toolkit/extension/utils/date', () => ({ getFirstMonthOfBudget: () => mockFirstMonth }));
jest.mock('toolkit/extension/utils/collections', () => ({
  Collections: { accountsCollection: { getCashAccounts: () => [], getCreditAccounts: () => [] } },
}));
jest.mock('toolkit/extension/features/feature', () => ({ Feature: class {} }));

describe('DaysOfBuffering while transactions are still loading', () => {
  let feature;

  const oldestLoaded = (iso) => {
    mockTransactions = [{ date: makeDate(iso) }];
  };
  const draws = () => feature._updateDisplay.mock.calls.length;
  const start = (lookback) => {
    feature.settings = { enabled: lookback };
    feature.invoke();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    global.ynab = {
      utilities: { DateWithoutTime: { createForToday: () => makeDate('2026-12-23') } },
    };
    mockFirstMonth = makeDate('2020-01-01');
    mockOnBudgetPage = true;
    feature = new DaysOfBuffering();
    feature._eligibleTransactionFilter = () => true;
    feature._calculateDaysOfBuffering = (_balance, transactions) => transactions;
    feature._updateDisplay = jest.fn();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it.each([
    ['12', '2025-12-01'],
    ['all', '2020-01-20'],
  ])('draws again with the older transactions, look back %s', (lookback, oldest) => {
    oldestLoaded('2026-11-20');
    start(lookback);
    oldestLoaded(oldest);
    jest.advanceTimersByTime(60000);
    expect(draws()).toEqual(2);
    expect(feature._updateDisplay).toHaveBeenLastCalledWith(mockTransactions);
  });

  it.each([
    ['1', '2026-11-22', '2020-01-01'],
    ['12', '2026-10-15', '2026-10-01'],
    ['all', '2020-01-31', '2020-01-01'],
  ])('draws once when look back %s is already loaded', (lookback, oldest, firstMonth) => {
    mockFirstMonth = makeDate(firstMonth);
    oldestLoaded(oldest);
    start(lookback);
    jest.advanceTimersByTime(60000);
    expect(draws()).toEqual(1);
  });

  it.each([
    ['1', '2026-11-23'],
    ['all', '2020-02-01'],
  ])('keeps waiting when look back %s starts before %s', (lookback, oldest) => {
    oldestLoaded(oldest);
    start(lookback);
    jest.advanceTimersByTime(1000);
    expect(draws()).toEqual(2);
  });

  it('ignores deleted transactions when deciding whether history has loaded', () => {
    mockTransactions = [{ date: makeDate('2020-01-05'), isTombstone: true }];
    start('all');
    jest.advanceTimersByTime(1000);
    expect(draws()).toEqual(2);
  });

  it('stops after thirty tries', () => {
    oldestLoaded('2026-11-20');
    start('all');
    jest.advanceTimersByTime(120000);
    expect(draws()).toEqual(31);
  });

  it('does not draw after leaving the budget page', () => {
    oldestLoaded('2026-11-20');
    start('all');
    mockOnBudgetPage = false;
    jest.advanceTimersByTime(60000);
    expect(draws()).toEqual(1);
  });

  it('does not draw after the feature is turned off', () => {
    oldestLoaded('2026-11-20');
    start('all');
    feature.destroy();
    jest.advanceTimersByTime(60000);
    expect(draws()).toEqual(1);
  });
});
