jest.mock('toolkit/extension/features/feature');
import { CustomAverageBudgeting } from './index';
import * as ynabUtils from 'toolkit/extension/utils/ynab';

describe('CustomAverageBudgeting', () => {
  const createFromYearMonthDate = jest.fn();

  // returns the months passed to isBetweenMonths as [year, zero-based month]
  const getMonthRange = (today: Date, months: string) => {
    jest.setSystemTime(today);
    const feature = new CustomAverageBudgeting();
    feature.settings = { enabled: months };
    feature._calculateAverage();
    return createFromYearMonthDate.mock.calls.map(([year, month]) => [year, month]);
  };

  beforeEach(() => {
    jest.useFakeTimers();
    createFromYearMonthDate.mockReset();
    (global as any).ynab = { utilities: { DateWithoutTime: { createFromYearMonthDate } } };
    jest.spyOn(ynabUtils, 'getBudgetService').mockReturnValue({ checkedRowsCount: 0 } as any);
  });

  afterEach(() => {
    delete (global as any).ynab;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('uses the previous months in the middle of a month', () => {
    expect(getMonthRange(new Date(2026, 11, 15), '3')).toEqual([
      [2026, 8],
      [2026, 10],
    ]);
  });

  it('does not include the current month on the last day of a month', () => {
    expect(getMonthRange(new Date(2026, 11, 31), '3')).toEqual([
      [2026, 8],
      [2026, 10],
    ]);
  });

  it('starts in February when the current day does not exist there', () => {
    expect(getMonthRange(new Date(2027, 2, 31), '1')).toEqual([
      [2027, 1],
      [2027, 1],
    ]);
  });
});
