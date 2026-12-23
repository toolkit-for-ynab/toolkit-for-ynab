jest.mock('toolkit/extension/features/feature');
import * as ynabUtils from 'toolkit/extension/utils/ynab';
import { CalculateIRR } from './index';

const DAY = 24 * 60 * 60 * 1000;

class FakeDate {
  constructor(year, month, day) {
    this.time = Date.UTC(year, month, day);
  }

  setDate(day) {
    const date = new Date(this.time);
    return new FakeDate(date.getUTCFullYear(), date.getUTCMonth(), day);
  }

  setMonth(month) {
    const date = new Date(this.time);
    return new FakeDate(date.getUTCFullYear(), month, date.getUTCDate());
  }

  isBefore = (other) => this.time < other.time;

  isAfter = (other) => this.time > other.time;

  equalsDateWithoutTime = (other) => this.time === other.time;

  daysApart = (other) => Math.abs(this.time - other.time) / DAY;
}

function transaction(day, amount, flag = null) {
  return { date: new FakeDate(2025, 0, day), amount, flag, cleared: 'Cleared' };
}

describe('CalculateIRR', () => {
  let feature;

  beforeEach(() => {
    global.ynab = {
      utilities: { DateWithoutTime: { createForToday: () => new FakeDate(2026, 5, 1) } },
    };
    feature = new CalculateIRR();
    feature.settings = { enabled: 'Blue' };
  });

  afterEach(() => {
    delete global.ynab;
    jest.restoreAllMocks();
  });

  // Fifty weekly contributions of 300, followed by a loss on the last day of the year.
  it.each([
    [-3000, -0.354],
    [-6000, -0.6492],
  ])('calculates the rate after a loss of %d', (loss, expectedRate) => {
    const transactions = Array.from({ length: 50 }, (_, i) =>
      transaction(1 + i * 7, 300000, 'Blue'),
    );
    transactions.push(transaction(365, loss * 1000));
    jest.spyOn(ynabUtils, 'getEntityManager').mockReturnValue({
      getAccountById: () => ({ getTransactions: () => transactions }),
    });

    expect(feature._calculateIRR('account')).toBeCloseTo(expectedRate, 4);
  });
});
