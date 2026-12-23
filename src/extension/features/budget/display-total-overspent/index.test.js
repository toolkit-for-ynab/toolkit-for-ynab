jest.mock('toolkit/extension/features/feature');
jest.mock('toolkit/extension/utils/currency');

import { DisplayTotalOverspent } from './index';

describe('DisplayTotalOverspent', () => {
  it('only adds the row to the first breakdown in the inspector', () => {
    document.body.innerHTML = `
      <section class="card" id="summary"><div class="ynab-breakdown"></div></section>
      <section class="card" id="tk-last-months-income"><div class="ynab-breakdown"></div></section>
    `;

    new DisplayTotalOverspent().addTotalOverspent();

    const rows = document.querySelectorAll('.tk-display-total-overspent');
    expect(rows).toHaveLength(1);
    expect(rows[0].closest('.card').id).toBe('summary');
  });
});
