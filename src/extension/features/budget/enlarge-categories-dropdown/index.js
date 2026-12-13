import { Feature } from 'toolkit/extension/features/feature';
import { isCurrentRouteBudgetPage } from 'toolkit/extension/utils/ynab';

const MAX_ADDITIONAL_HEIGHT = 100;
const VIEWPORT_MARGIN = 4;

export class EnlargeCategoriesDropdown extends Feature {
  shouldInvoke() {
    return isCurrentRouteBudgetPage();
  }

  invoke() {
    const modal = document.querySelector('.categories-dropdown-container .dropdown-modal');
    if (!modal) {
      return;
    }

    const { top, bottom } = modal.getBoundingClientRect();
    const style = getComputedStyle(modal);
    const currentTop = parseFloat(style.top);
    const opensAbove = currentTop < 0;
    const space = opensAbove ? top : document.documentElement.clientHeight - bottom;
    const extraHeight = Math.min(MAX_ADDITIONAL_HEIGHT, space - VIEWPORT_MARGIN);

    // YNAB can still be deciding whether to open above the input. Never shrink it to fit below.
    if (extraHeight <= 0) {
      return;
    }

    modal.style.height = `${parseFloat(style.height) + extraHeight}px`;
    if (opensAbove) {
      modal.style.top = `${currentTop - extraHeight}px`;
    }
  }

  observe(changedNodes) {
    if (!this.shouldInvoke()) {
      return;
    }

    if (changedNodes.has('dropdown-container categories-dropdown-container')) {
      this.invoke();
    }
  }
}
