jest.mock('toolkit/extension/features/feature');
import { AutoResetColumnWidths } from './index';
import * as ynabUtils from 'toolkit/extension/utils/ynab';

describe('AutoResetColumnWidths', () => {
  let feature: AutoResetColumnWidths;
  let saveColumnSizes: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    saveColumnSizes = jest.fn();
    jest.spyOn(ynabUtils, 'getRegisterGridService').mockReturnValue({ saveColumnSizes } as any);
    jest.spyOn(ynabUtils, 'isCurrentRouteAccountsPage').mockReturnValue(true);
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1200,
    });
    feature = new AutoResetColumnWidths();
    feature.invoke();
  });

  afterEach(() => {
    feature.destroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('resets column widths after debounce when window width changes on accounts page', () => {
    window.innerWidth = 800;
    window.dispatchEvent(new Event('resize'));

    expect(saveColumnSizes).not.toHaveBeenCalled();
    jest.advanceTimersByTime(250);
    expect(saveColumnSizes).toHaveBeenCalledTimes(1);
  });

  it('does not reset when window width is unchanged', () => {
    window.dispatchEvent(new Event('resize'));
    jest.advanceTimersByTime(250);
    expect(saveColumnSizes).not.toHaveBeenCalled();
  });

  it('does not reset when not on accounts page', () => {
    jest.spyOn(ynabUtils, 'isCurrentRouteAccountsPage').mockReturnValue(false);
    window.innerWidth = 800;
    window.dispatchEvent(new Event('resize'));
    jest.advanceTimersByTime(250);
    expect(saveColumnSizes).not.toHaveBeenCalled();
  });

  it('cleans up listener and pending timer on destroy', () => {
    window.innerWidth = 800;
    window.dispatchEvent(new Event('resize'));
    feature.destroy();
    jest.advanceTimersByTime(250);
    expect(saveColumnSizes).not.toHaveBeenCalled();
  });
});
