import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import moment from 'moment';
import { CalendarComponent } from './component';
import { showTransactionModal } from '../../utils/show-transaction-modal';
import { YNABTransaction } from 'toolkit/types/ynab/data/transaction';
import { DateWithoutTime } from 'toolkit/types/ynab/window/ynab-utilities';

jest.mock('toolkit/extension/utils/currency', () => ({
  formatCurrency: (value: number) => `$${(value / 1000).toFixed(2)}`,
}));

jest.mock('../../utils/show-transaction-modal', () => ({
  showTransactionModal: jest.fn(),
}));

(global as any).IS_REACT_ACT_ENVIRONMENT = true;

function makeDate(isoDate: string): DateWithoutTime {
  return {
    getUTCTime: () => moment.utc(isoDate).valueOf(),
  } as unknown as DateWithoutTime;
}

function makeTransaction(date: string, amount: number): YNABTransaction {
  return {
    amount,
    date: makeDate(date),
    isOnBudgetTransfer: false,
  } as unknown as YNABTransaction;
}

describe('CalendarComponent', () => {
  let container: HTMLDivElement;
  let root: Root;

  const transactions = [
    makeTransaction('2026-01-05', 100000),
    makeTransaction('2026-01-05', -25000),
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root.render(
        <CalendarComponent
          filteredTransactions={transactions}
          filters={{
            accountFilterIds: new Set(),
            categoryFilterIds: new Set(),
            dateFilter: {
              fromDate: makeDate('2026-01-01'),
              toDate: makeDate('2026-01-31'),
            },
          }}
        />,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows income, expense and net for a day and for the month', () => {
    const day = container.querySelector('[data-testid="tk-calendar-day-2026-01-05"]');

    expect(day).not.toBeNull();
    expect(day!.textContent).toContain('+$100.00');
    expect(day!.textContent).toContain('$-25.00');
    expect(day!.textContent).toContain('$75.00');

    const summary = container.querySelector('.tk-calendar__summary');
    expect(summary!.textContent).toContain('$100.00');
    expect(summary!.textContent).toContain('$-25.00');
    expect(summary!.textContent).toContain('$75.00');
  });

  it('opens the transaction modal for the day when its cell is clicked', () => {
    const day = container.querySelector('[data-testid="tk-calendar-day-2026-01-05"]');

    act(() => {
      (day as HTMLButtonElement).click();
    });

    expect(showTransactionModal).toHaveBeenCalledWith('Monday, January 5, 2026', transactions);
  });

  it('renders days without transactions as non-clickable cells', () => {
    const day = container.querySelector('[data-testid="tk-calendar-day-2026-01-06"]');

    expect(day).not.toBeNull();
    expect(day!.tagName).toBe('DIV');
    expect((day as HTMLElement).getAttribute('aria-label')).toContain('January 6, 2026');
  });

  it('disables month navigation at the bounds of the date filter', () => {
    const previous = container.querySelector<HTMLButtonElement>('[aria-label="Previous month"]');
    const next = container.querySelector<HTMLButtonElement>('[aria-label="Next month"]');

    // The filter range is a single month, so both directions are clamped.
    expect(previous!.disabled).toBe(true);
    expect(next!.disabled).toBe(true);
    expect(container.textContent).toContain('January 2026');
  });
});
