import { Feature } from 'toolkit/extension/features/feature';
import { getEntityManager, isCurrentRouteAccountsPage } from 'toolkit/extension/utils/ynab';
import type { YNABTransaction } from 'toolkit/types/ynab/data/transaction';

const ICON_CLASS = 'tk-matched-transaction';
const TOOLTIP_ID = 'tk-matched-transaction-tooltip';
const TOOLTIP_GAP = 8;
const SHOW_COLUMN_CLASS = 'tk-show-notification-column';

// No whitespace between tags, so the icon adds nothing to the cell's text.
const LINK_ICON =
  '<svg class="ynab-new-icon" width="16" height="16" aria-hidden="true">' +
  '<use href="#icon_sprite_link"></use></svg>';

export class ShowMatchedTransactions extends Feature {
  private tooltip: HTMLElement | null = null;

  private tooltipOwner: HTMLElement | null = null;

  injectCSS() {
    return require('./index.css');
  }

  shouldInvoke() {
    return isCurrentRouteAccountsPage();
  }

  invoke() {
    // YNAB hides this column whenever nothing needs approval, which would hide our icons too.
    if (!document.body.classList.contains(SHOW_COLUMN_CLASS)) {
      document.body.classList.add(SHOW_COLUMN_CLASS);
    }

    document
      .querySelectorAll<HTMLElement>('.ynab-grid-body-row[data-row-id]')
      .forEach((row) => this.updateRow(row));
  }

  // The notification cell is included because approving a transaction removes YNAB's button from
  // it without changing the row.
  observe(changedNodes: Set<string>) {
    if (!this.shouldInvoke()) {
      return;
    }

    if (
      changedNodes.has('ynab-grid-body') ||
      changedNodes.has('ynab-grid-body-row') ||
      changedNodes.has('ynab-grid-cell-notification')
    ) {
      this.invoke();
    }
  }

  onRouteChanged() {
    if (this.shouldInvoke()) {
      this.invoke();
    }
  }

  destroy() {
    document.body.classList.remove(SHOW_COLUMN_CLASS);
    document.querySelectorAll(`.${ICON_CLASS}`).forEach((icon) => icon.remove());
    this.tooltip?.remove();
    this.tooltip = null;
    this.tooltipOwner = null;
  }

  private updateRow(row: HTMLElement) {
    const existingIcon = row.querySelector<HTMLElement>(`.${ICON_CLASS}`);
    const cell = row.querySelector('.ynab-grid-cell-notification');
    // Give way to YNAB's approval button.
    const hasYnabContent =
      !!cell && [...cell.children].some((child) => !child.classList.contains(ICON_CLASS));
    const match =
      !cell || hasYnabContent || row.classList.contains('is-editing')
        ? null
        : this.getMatch(row.dataset.rowId);

    if (!cell || !match) {
      if (existingIcon) {
        this.removeIcon(existingIcon);
      }
      return;
    }

    const label = getLabel(match);
    if (existingIcon?.dataset.tkLabel === label) {
      return;
    }

    if (existingIcon) {
      this.removeIcon(existingIcon);
    }
    cell.append(this.createIcon(label));
  }

  private getMatch(rowId: string | undefined) {
    const transaction = rowId ? getEntityManager().getTransactionById(rowId) : null;
    return transaction?.matchedTransactionId ? transaction : null;
  }

  private createIcon(label: string) {
    const icon = document.createElement('span');
    icon.className = ICON_CLASS;
    icon.dataset.tkLabel = label;
    icon.tabIndex = 0;
    icon.setAttribute('role', 'img');
    icon.setAttribute('aria-label', label.split('\n')[0]);
    icon.innerHTML = LINK_ICON;

    const show = () => this.showTooltip(icon);
    const hide = () => this.hideTooltip();
    icon.addEventListener('mouseenter', show);
    icon.addEventListener('focus', show);
    icon.addEventListener('mouseleave', hide);
    icon.addEventListener('blur', hide);
    return icon;
  }

  private removeIcon(icon: HTMLElement) {
    if (this.tooltipOwner === icon) {
      this.hideTooltip();
    }
    icon.remove();
  }

  // Use YNAB's shared tooltip container and class, so it looks like YNAB's and isn't clipped.
  private showTooltip(icon: HTMLElement) {
    if (!this.tooltip) {
      this.tooltip = document.createElement('span');
      this.tooltip.id = TOOLTIP_ID;
      this.tooltip.className = `tooltip-content ${TOOLTIP_ID}`;
      this.tooltip.setAttribute('role', 'tooltip');
    }

    const container = document.querySelector('.tooltip-global') || document.body;
    if (this.tooltip.parentElement !== container) {
      container.append(this.tooltip);
    }

    this.tooltip.replaceChildren(
      ...(icon.dataset.tkLabel ?? '').split('\n').map((text) => {
        const line = document.createElement('div');
        line.textContent = text;
        return line;
      }),
    );
    this.tooltip.classList.add('tooltip-visible');
    // The tooltip is shared, so only the icon it is showing points at it.
    this.tooltipOwner?.removeAttribute('aria-describedby');
    icon.setAttribute('aria-describedby', TOOLTIP_ID);
    this.tooltipOwner = icon;
    this.positionTooltip(icon, this.tooltip);
  }

  private hideTooltip() {
    this.tooltip?.classList.remove('tooltip-visible');
    this.tooltipOwner?.removeAttribute('aria-describedby');
    this.tooltipOwner = null;
  }

  // Below the icon like YNAB's, or above it if there's no room.
  private positionTooltip(icon: HTMLElement, tooltip: HTMLElement) {
    const iconRect = icon.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const maxLeft = window.innerWidth - width - TOOLTIP_GAP;
    const left = Math.max(
      TOOLTIP_GAP,
      Math.min(iconRect.left + iconRect.width / 2 - width / 2, maxLeft),
    );
    const below = iconRect.bottom + TOOLTIP_GAP;
    const top =
      below + height > window.innerHeight - TOOLTIP_GAP
        ? Math.max(TOOLTIP_GAP, iconRect.top - TOOLTIP_GAP - height)
        : below;

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }
}

function formatDate(date: NonNullable<YNABTransaction['importedDate']>) {
  try {
    const dateFormatter =
      typeof ynab === 'undefined' ? undefined : ynab.YNABSharedLib?.dateFormatter;
    const formatted = dateFormatter?.formatDate(date);
    if (typeof formatted === 'string' && formatted) {
      return formatted;
    }
  } catch (_error) {
    // Fall back to the plain date.
  }

  try {
    return date.format() || null;
  } catch (_error) {
    return null;
  }
}

// importedPayee is the name YNAB shows as "Imported as ...", not the bank's raw text.
function getLabel({ importedPayee, importedDate }: YNABTransaction) {
  const date = importedDate && formatDate(importedDate);
  return [
    'Matched transaction',
    importedPayee && `Imported as ${importedPayee}`,
    date && `Imported on ${date}`,
  ]
    .filter(Boolean)
    .join('\n');
}
