import { findRate } from './utils';

// `deposits` are [years before the end, amount], like the flagged transactions of an account.
function rateOfReturn(deposits, currentValue) {
  const total = deposits.reduce((sum, [, amount]) => sum + amount, 0);
  return findRate(
    (rate) =>
      deposits.reduce((sum, [years, amount]) => sum - amount * (1 + rate) ** years, currentValue),
    (rate) =>
      deposits.reduce(
        (sum, [years, amount]) => sum - years * amount * (1 + rate) ** (years - 1),
        0,
      ),
    total / currentValue,
  );
}

function weeklyDeposits(count, amount) {
  return Array.from({ length: count }, (_, i) => [(i + 1) / 52, amount]);
}

function valueAtRate(deposits, rate) {
  return deposits.reduce((sum, [years, amount]) => sum + amount * (1 + rate) ** years, 0);
}

describe('findRate', () => {
  it('finds the rate of a single deposit', () => {
    expect(rateOfReturn([[2, 1000]], 1210)).toBeCloseTo(0.1, 8);
  });

  it.each([0.25, 0.05, 0, -0.2, -0.5, -0.6, -0.9])(
    'finds a rate of %d for a year of weekly deposits',
    (rate) => {
      const deposits = weeklyDeposits(52, 300);
      expect(rateOfReturn(deposits, valueAtRate(deposits, rate))).toBeCloseTo(rate, 8);
    },
  );

  it('finds the rate when more was withdrawn than deposited', () => {
    const transactions = [
      [3, 5000],
      [0.5, -6000],
    ];
    const value = valueAtRate(transactions, 0.17);
    expect(rateOfReturn(transactions, value)).toBeCloseTo(0.17, 8);
  });

  it('finds the rate of an emptied account', () => {
    const transactions = [
      [2, 1000],
      [1, -1200],
    ];
    expect(rateOfReturn(transactions, 0)).toBeCloseTo(0.2, 8);
  });

  it('returns NaN when no rate leads to the current value', () => {
    expect(rateOfReturn([[1, 1000]], -200)).toBeNaN();
  });
});
