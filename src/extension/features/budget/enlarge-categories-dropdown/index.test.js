jest.mock('toolkit/extension/features/feature');

import { EnlargeCategoriesDropdown } from './index';

describe('EnlargeCategoriesDropdown', () => {
  const feature = new EnlargeCategoriesDropdown();

  beforeEach(() => {
    jest.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(window.innerHeight);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  function resizeDropdown(top, cssTop = '') {
    document.body.innerHTML = `
      <style>.dropdown-modal { position: absolute; height: 300px; }</style>
      <div class="dropdown-container categories-dropdown-container">
        <div class="dropdown-modal"></div>
      </div>`;
    const modal = document.querySelector('.dropdown-modal');
    modal.style.top = cssTop;
    const height = parseFloat(getComputedStyle(modal).height);
    const rect = { top, bottom: top + height, height };
    modal.getBoundingClientRect = () => rect;
    modal.getClientRects = () => [rect];

    feature.invoke();
    return modal;
  }

  it('preserves the native height while YNAB positions a dropdown near the bottom', () => {
    const modal = resizeDropdown(window.innerHeight - 89);

    expect(getComputedStyle(modal).height).toBe('300px');
    expect(modal.style.height).toBe('');
    expect(modal.style.top).toBe('');
  });

  it('uses only the space below the dropdown, leaving a 4px margin', () => {
    const modal = resizeDropdown(window.innerHeight - 344, '85px');

    expect(modal.style.height).toBe('340px');
    expect(modal.style.top).toBe('85px');
  });

  it('keeps an upward dropdown anchored without extending past the top margin', () => {
    const modal = resizeDropdown(44, '-257px');

    expect(modal.style.height).toBe('340px');
    expect(modal.style.top).toBe('-297px');
  });

  it('adds at most 100px when there is plenty of room', () => {
    const modal = resizeDropdown(100, '85px');

    expect(modal.style.height).toBe('400px');
  });
});
