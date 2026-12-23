import { FilterCategories } from './index';

const mockCategories = {
  groceries: 'Groceries',
  coffee: 'Coffee Out',
  rent: 'Rent',
};

jest.mock('toolkit/extension/utils/react', () => ({ componentPrepend: jest.fn() }));
jest.mock('toolkit/extension/features/feature', () => ({ Feature: class {} }));
jest.mock('../utils', () => ({
  getBudgetMonthDisplaySubCategory: (id) =>
    mockCategories[id] ? { displayName: mockCategories[id] } : null,
}));

describe('FilterCategories', () => {
  const visibleRows = (text) => {
    new FilterCategories().applySearch(text);
    return [...document.querySelectorAll('li:not(.tk-categories-filter-hidden)')].map(
      (row) => row.id,
    );
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <ul class="budget-table-container">
        <li id="food" class="is-master-category"></li>
        <li id="groceries" class="is-sub-category" data-entity-id="groceries"></li>
        <li id="coffee" class="is-sub-category" data-entity-id="coffee"></li>
        <li id="bills" class="is-master-category"></li>
        <li id="rent" class="is-sub-category" data-entity-id="rent"></li>
      </ul>`;
  });

  it.each([
    ['groceries', 'food'],
    ['coffee', 'food'],
    ['rent', 'bills'],
  ])('shows %s under its group', (category, group) => {
    expect(visibleRows(category)).toEqual([group, category]);
  });

  it('shows everything again once the text is cleared', () => {
    visibleRows('coffee');
    expect(visibleRows('')).toEqual(['food', 'groceries', 'coffee', 'bills', 'rent']);
  });
});
