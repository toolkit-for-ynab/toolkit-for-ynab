import { Feature } from 'toolkit/extension/features/feature';
import { getRegisterGridService, isCurrentRouteAccountsPage } from 'toolkit/extension/utils/ynab';

const RESIZE_DEBOUNCE_MS = 250;

export class AutoResetColumnWidths extends Feature {
  private lastWidth = window.innerWidth;
  private resizeTimer?: number;

  private handleResize = () => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      if (window.innerWidth === this.lastWidth) {
        return;
      }

      this.lastWidth = window.innerWidth;
      if (isCurrentRouteAccountsPage()) {
        getRegisterGridService()?.saveColumnSizes();
      }
    }, RESIZE_DEBOUNCE_MS);
  };

  shouldInvoke() {
    return true;
  }

  invoke() {
    this.lastWidth = window.innerWidth;
    window.addEventListener('resize', this.handleResize);
  }

  destroy() {
    window.removeEventListener('resize', this.handleResize);
    window.clearTimeout(this.resizeTimer);
  }
}
