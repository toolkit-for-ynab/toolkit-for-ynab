import { CategoryGroupPacing } from './index';

let mockTransactions = [];
let mockFirstMonth;
let mockGroup;
let mockSpend = {};

const makeDate = (iso) => ({
  clone: () => makeDate(iso),
  isBefore: (other) => iso < other.iso,
  iso,
  startOfMonth: () => makeDate(`${iso.slice(0, 7)}-01`),
  subtractMonths: (count) => {
    const [year, month] = iso.split('-').map(Number);
    return makeDate(new Date(Date.UTC(year, month - 1 - count, 1)).toISOString().slice(0, 10));
  },
});

jest.mock('toolkit/extension/utils/ynab', () => ({
  getBudgetService: () => ({}),
  getEntityManager: () => ({
    getAllTransactions: () => mockTransactions,
    getTransactionsBySubCategoryId: () => mockSpend.plain,
    getSubTransactionsBySubCategoryId: () => mockSpend.split,
  }),
  isCurrentMonthSelected: () => true,
}));
jest.mock('toolkit/extension/utils/date', () => ({ getFirstMonthOfBudget: () => mockFirstMonth }));
jest.mock('toolkit/extension/utils/currency', () => ({ formatCurrency: String }));
jest.mock('toolkit/extension/features/budget/utils', () => ({
  getBudgetMonthDisplayMasterCategory: () => mockGroup,
}));
jest.mock('toolkit/extension/features/feature', () => ({ Feature: class {} }));

describe('waiting for transaction history', () => {
  const today = makeDate('2026-12-23');
  let feature;

  beforeEach(() => {
    jest.useFakeTimers();
    mockTransactions = [{ date: makeDate('2026-11-02') }];
    mockFirstMonth = makeDate('2020-01-01');
    feature = new CategoryGroupPacing();
    feature.invoke = jest.fn();
  });

  afterEach(() => jest.useRealTimers());

  it('waits and then renders again while only recent months have loaded', () => {
    expect(feature.isWaitingForHistory(today, 3)).toEqual(true);
    jest.runOnlyPendingTimers();
    expect(feature.invoke).toHaveBeenCalledTimes(1);
  });

  it('does not wait once a transaction older than the window has loaded', () => {
    mockTransactions = [{ date: makeDate('2026-08-31') }];
    expect(feature.isWaitingForHistory(today, 3)).toEqual(false);
  });

  it('does not wait for history a new budget cannot have', () => {
    mockFirstMonth = makeDate('2026-09-01');
    expect(feature.isWaitingForHistory(today, 3)).toEqual(false);
  });

  it('gives up waiting after thirty tries', () => {
    for (let attempt = 0; attempt < 30; attempt++) {
      expect(feature.isWaitingForHistory(today, 3)).toEqual(true);
      jest.runOnlyPendingTimers();
    }
    expect(feature.isWaitingForHistory(today, 3)).toEqual(false);
  });

  it('stops waiting when the feature is turned off', () => {
    feature.isWaitingForHistory(today, 3);
    global.$ = () => ({ remove: jest.fn() });
    feature.destroy();
    jest.runOnlyPendingTimers();
    expect(feature.invoke).not.toHaveBeenCalled();
  });

  it.each([
    ['targets', 1],
    ['average-3', 0],
  ])('with the %s cap, paints rows %i time(s) before history loads', (cap, paints) => {
    const each = jest.fn();
    global.$ = () => ({ each });
    global.ynab = { utilities: { DateWithoutTime: { createForToday: () => today } } };
    global.ynabToolKit = { options: { CategoryGroupPacingCap: cap } };
    CategoryGroupPacing.prototype.invoke.call(feature);
    expect(each).toHaveBeenCalledTimes(paints);
  });
});

describe('drawing the group badge', () => {
  const day = {
    clone: () => ({
      subtractMonths: (count) => ({ format: () => `month-${count}` }),
    }),
    daysInMonth: () => 30,
    getDate: () => 15,
  };
  const inMonth = (count, amount) => ({ amount, date: { format: () => `month-${count}` } });
  let row;
  let feature;

  const child = (overrides) => ({
    activity: -100,
    goalTarget: 1000,
    subCategory: { entityId: 'groceries', masterCategoryId: 'food' },
    ...overrides,
  });
  const draw = (children, options = {}) => {
    global.ynabToolKit = { options: { CategoryGroupPacingCap: 'targets', ...options } };
    feature.renderGroup(row, children, day);
    return row.querySelector('.tk-group-pacing');
  };

  beforeEach(() => {
    mockGroup = { masterCategory: { entityId: 'food' } };
    mockSpend = {};
    row = document.createElement('div');
    row.innerHTML = '<div class="budget-table-cell-name"></div>';
    feature = new CategoryGroupPacing();
  });

  it.each([
    [-400, 'under'],
    [-550, 'near'],
    [-900, 'over'],
  ])('with %i spent of 1000 at mid-month, is only marked %s', (activity, status) => {
    const badge = draw([child({ activity })]);
    expect([...badge.classList]).toEqual(['tk-group-pacing', `tk-group-pacing--${status}`]);
  });

  it('counts only the categories in its own group', () => {
    const other = child({ subCategory: { entityId: 'rent', masterCategoryId: 'bills' } });
    expect(draw([child(), other]).textContent).toContain('100 / 1000');
  });

  it('updates the same badge instead of adding another', () => {
    draw([child()]);
    draw([child({ activity: -300 })]);
    expect(row.querySelectorAll('.tk-group-pacing')).toHaveLength(1);
    expect(row.textContent).toContain('300 / 1000');
  });

  it('removes the badge when the group no longer has a cap', () => {
    draw([child()]);
    expect(draw([child({ goalTarget: 0 })])).toBeNull();
  });

  it('draws nothing for a row that is not a known group', () => {
    mockGroup = null;
    expect(draw([child()])).toBeNull();
  });

  it.each([
    ['0.10', '100 / 270'],
    ['0', '100 / 300'],
  ])('averages plain and split spending, reduction %s', (reduction, expected) => {
    mockSpend = {
      plain: [inMonth(1, -300), inMonth(2, -300), inMonth(4, -9000)],
      split: [inMonth(3, -300)],
    };
    const badge = draw([child()], {
      CategoryGroupPacingCap: 'average-3',
      CategoryGroupPacingReduction: reduction,
    });
    expect(badge.textContent).toContain(expected);
  });
});
