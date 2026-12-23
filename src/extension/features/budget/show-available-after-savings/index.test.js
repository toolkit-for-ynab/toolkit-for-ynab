jest.mock('toolkit/extension/features/feature');
jest.mock('toolkit/extension/utils/currency');
jest.mock('../subtract-upcoming-from-available/categories', () => ({
  isSavingsCategory: (category) => category.isSavings,
}));

import * as ynabUtils from 'toolkit/extension/utils/ynab';
import { ShowAvailableAfterSavings } from './index';

describe('ShowAvailableAfterSavings', () => {
  const rows = () => document.querySelectorAll('#tk-total-available-after-savings');

  beforeEach(() => {
    document.body.innerHTML = `
      <div class="budget-breakdown">
        <section class="card" id="summary"><div class="ynab-breakdown"></div></section>
        <section class="card" id="tk-last-months-income"><div class="ynab-breakdown"></div></section>
      </div>
    `;
    jest.spyOn(ynabUtils, 'getBudgetService').mockReturnValue({
      inspectorCategories: [{ available: 100 }, { available: 50, isSavings: true }],
    });
  });

  it('only adds the row to the month summary when another card has a breakdown', () => {
    new ShowAvailableAfterSavings().handleBudgetBreakdown();

    expect(rows()).toHaveLength(1);
    expect(rows()[0].closest('.card').id).toBe('summary');
  });

  it('does not add more rows when the inspector updates again', () => {
    const feature = new ShowAvailableAfterSavings();
    feature.handleBudgetBreakdown();
    feature.handleBudgetBreakdown();
    feature.handleBudgetBreakdown();

    expect(rows()).toHaveLength(1);
  });
});
