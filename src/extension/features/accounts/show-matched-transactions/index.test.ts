jest.mock('toolkit/extension/features/feature');

import * as ynabUtils from 'toolkit/extension/utils/ynab';
import { ShowMatchedTransactions } from './index';

const ICON = '.tk-matched-transaction';
const TOOLTIP = '.tk-matched-transaction-tooltip';

// The notification cell as YNAB renders it on approved and unapproved rows.
const EMPTY_NOTIFICATION = '<div class="ynab-grid-cell ynab-grid-cell-notification"><!----></div>';
const APPROVE_NOTIFICATION = `<div class="ynab-grid-cell ynab-grid-cell-notification">
  <button class="transaction-notification" aria-label="This transaction needs approval" type="button">
    <svg class="ynab-new-icon"><use href="#icon_sprite_info_circle_fill"></use></svg>
  </button>
</div>`;
const PAYEE =
  '<div class="ynab-grid-cell ynab-grid-cell-payeeName"><span>Example Charity</span></div>';

describe('ShowMatchedTransactions', () => {
  let feature: ShowMatchedTransactions;
  let transactions: Record<string, any>;

  beforeEach(() => {
    document.body.innerHTML = '<div class="tooltip-global"></div>';
    document.body.className = '';
    transactions = {};
    jest.spyOn(ynabUtils, 'getEntityManager').mockReturnValue({
      getTransactionById: (id: string) => transactions[id],
    } as any);
    jest.spyOn(ynabUtils, 'isCurrentRouteAccountsPage').mockReturnValue(true);
    feature = new ShowMatchedTransactions();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as any).ynab;
  });

  function addRow(id: string, notification = EMPTY_NOTIFICATION) {
    const row = document.createElement('div');
    row.className = 'ynab-grid-body-row';
    row.dataset.rowId = id;
    row.innerHTML = notification + PAYEE;
    document.body.appendChild(row);
    return row;
  }

  // Shaped like YNAB's DateWithoutTime, which is an object rather than a string.
  const dateWithoutTime = (iso: string) => ({ format: () => iso });

  function addTransaction(id: string, overrides = {}) {
    transactions[id] = {
      entityId: id,
      accepted: true,
      importedDate: dateWithoutTime('2026-01-15'),
      importedPayee: 'Example Payroll',
      matchedTransactionId: `import-${id}`,
      originalImportedPayee: 'AUTOMATIC DEPOSIT, EXAMPLE PAYROLL PPD',
      ...overrides,
    };
  }

  const getIcon = (row: HTMLElement) => row.querySelector<HTMLElement>(ICON);
  const getTooltip = () => document.querySelector<HTMLElement>(TOOLTIP);
  const isShown = () => !!getTooltip()?.classList.contains('tooltip-visible');
  const hover = (icon: HTMLElement | null) => icon?.dispatchEvent(new Event('mouseenter'));
  const unhover = (icon: HTMLElement | null) => icon?.dispatchEvent(new Event('mouseleave'));
  const tooltipLines = () => [...(getTooltip()?.children ?? [])].map((line) => line.textContent);
  const describedBy = (icon: HTMLElement | null) => {
    const id = icon?.getAttribute('aria-describedby');
    return id ? document.getElementById(id) : null;
  };

  it('puts the icon in the notification cell, leaving the payee alone', () => {
    addTransaction('matched');
    addTransaction('ordinary', { matchedTransactionId: null, matchedTransaction: null });
    const matched = addRow('matched');
    const ordinary = addRow('ordinary');
    const unknown = addRow('unknown');

    feature.invoke();

    expect(matched.querySelector(`.ynab-grid-cell-notification > ${ICON}`)).not.toBeNull();
    expect(matched.querySelector('.ynab-grid-cell-payeeName')?.innerHTML).toBe(
      '<span>Example Charity</span>',
    );
    expect(getIcon(ordinary)).toBeNull();
    expect(getIcon(unknown)).toBeNull();
  });

  it('keeps the notification column visible while on the register', () => {
    addTransaction('matched');
    addRow('matched');

    feature.invoke();

    expect(document.body.classList).toContain('tk-show-notification-column');
  });

  it("uses YNAB's own link icon", () => {
    addTransaction('matched');
    const row = addRow('matched');

    feature.invoke();

    expect(row.querySelector(`${ICON} svg.ynab-new-icon use`)?.getAttribute('href')).toBe(
      '#icon_sprite_link',
    );
  });

  it("leaves the cell to YNAB's approval button when there is one", () => {
    addTransaction('matched');
    const row = addRow('matched', APPROVE_NOTIFICATION);

    feature.invoke();

    expect(getIcon(row)).toBeNull();
  });

  it('removes the icon if YNAB adds its approval button later', () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();
    expect(getIcon(row)).not.toBeNull();

    const button = document.createElement('button');
    button.className = 'transaction-notification';
    row.querySelector('.ynab-grid-cell-notification')?.prepend(button);
    feature.invoke();

    expect(getIcon(row)).toBeNull();
  });

  it("shows YNAB's imported payee in a YNAB-style tooltip while hovered", () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(document.querySelector(`.tooltip-global > ${TOOLTIP}`)).not.toBeNull();
    expect(getTooltip()?.classList).toContain('tooltip-content');
    expect(getTooltip()?.getAttribute('role')).toBe('tooltip');
    expect(isShown()).toBe(true);
    expect(tooltipLines()).toEqual([
      'Matched transaction',
      'Imported as Example Payroll',
      'Imported on 2026-01-15',
    ]);
    expect(getTooltip()?.textContent).not.toContain('AUTOMATIC DEPOSIT');

    unhover(getIcon(row));

    expect(isShown()).toBe(false);
  });

  it('links the icon to its tooltip for screen readers and keyboards', () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();
    const icon = getIcon(row);
    expect(icon?.hasAttribute('aria-describedby')).toBe(false);

    icon?.dispatchEvent(new Event('focus'));

    expect(icon?.getAttribute('tabindex')).toBe('0');
    expect(describedBy(icon)).not.toBeNull();
    expect(describedBy(icon)).toBe(getTooltip());
    expect(isShown()).toBe(true);

    icon?.dispatchEvent(new Event('blur'));

    expect(isShown()).toBe(false);
    expect(icon?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('only links the icon whose details the tooltip is showing', () => {
    addTransaction('first');
    addTransaction('second', { importedPayee: 'Second Payee' });
    const first = addRow('first');
    const second = addRow('second');
    feature.invoke();

    getIcon(first)?.dispatchEvent(new Event('focus'));
    hover(getIcon(second));

    expect(getIcon(first)?.hasAttribute('aria-describedby')).toBe(false);
    expect(describedBy(getIcon(second))?.textContent).toContain('Imported as Second Payee');
  });

  it('formats the imported date the way YNAB does', () => {
    (window as any).ynab = {
      YNABSharedLib: {
        dateFormatter: { formatDate: (date: { format(): string }) => `formatted ${date.format()}` },
      },
    };
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(tooltipLines()[2]).toBe('Imported on formatted 2026-01-15');
  });

  it('falls back to the plain date if YNAB cannot format it', () => {
    (window as any).ynab = {
      YNABSharedLib: {
        dateFormatter: {
          formatDate: () => {
            throw new Error('unexpected');
          },
        },
      },
    };
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(tooltipLines()[2]).toBe('Imported on 2026-01-15');
  });

  it('leaves the date out if it cannot be formatted at all', () => {
    addTransaction('matched', {
      importedDate: {
        format: () => {
          throw new Error('unexpected');
        },
      },
    });
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(tooltipLines()).toEqual(['Matched transaction', 'Imported as Example Payroll']);
  });

  it('shows payee text as text, not HTML', () => {
    addTransaction('matched', { importedPayee: 'Payroll <img src=x onerror=alert(1)>' });
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(getTooltip()?.querySelector('img')).toBeNull();
    expect(tooltipLines()[1]).toBe('Imported as Payroll <img src=x onerror=alert(1)>');
  });

  it('leaves missing details out of the tooltip', () => {
    addTransaction('matched', { importedDate: null, importedPayee: null });
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(tooltipLines()).toEqual(['Matched transaction']);
  });

  it('works when YNAB has no shared tooltip container', () => {
    document.querySelector('.tooltip-global')?.remove();
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();

    hover(getIcon(row));

    expect(document.querySelector(`body > ${TOOLTIP}`)).not.toBeNull();
    expect(isShown()).toBe(true);
  });

  it('does not touch the page again when nothing has changed', () => {
    addTransaction('matched');
    addRow('matched');
    feature.invoke();
    const observer = new MutationObserver(() => {});
    observer.observe(document.body, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });

    feature.invoke();

    expect(document.querySelectorAll(ICON)).toHaveLength(1);
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });

  it('updates the icon when YNAB reuses a row for another match', () => {
    addTransaction('first');
    addTransaction('second', { importedPayee: 'Second Payee' });
    const row = addRow('first');
    feature.invoke();

    row.dataset.rowId = 'second';
    feature.invoke();
    hover(getIcon(row));

    expect(row.querySelectorAll(ICON)).toHaveLength(1);
    expect(tooltipLines()[1]).toBe('Imported as Second Payee');
  });

  it('hides the tooltip if its icon goes away while hovered', () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();
    hover(getIcon(row));
    expect(isShown()).toBe(true);

    transactions.matched.matchedTransactionId = null;
    feature.invoke();

    expect(getIcon(row)).toBeNull();
    expect(isShown()).toBe(false);
  });

  it('removes the icon while a row is being edited', () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();
    expect(getIcon(row)).not.toBeNull();

    row.classList.add('is-editing');
    feature.invoke();

    expect(getIcon(row)).toBeNull();
  });

  it('skips rows without a notification cell', () => {
    addTransaction('matched');
    const row = addRow('matched', '');
    const other = addRow('matched');

    feature.invoke();

    expect(getIcon(row)).toBeNull();
    expect(getIcon(other)).not.toBeNull();
  });

  it.each(['ynab-grid-body', 'ynab-grid-body-row', 'ynab-grid-cell-notification'])(
    'checks the rows when %s changes',
    (className) => {
      addTransaction('matched');
      const row = addRow('matched');

      feature.observe(new Set([className]));

      expect(getIcon(row)).not.toBeNull();
    },
  );

  it('ignores unrelated page changes', () => {
    addTransaction('matched');
    const row = addRow('matched');

    feature.observe(new Set(['modal']));

    expect(getIcon(row)).toBeNull();
  });

  it('adds icons when another account is opened', () => {
    addTransaction('matched');
    const row = addRow('matched');

    feature.onRouteChanged();

    expect(getIcon(row)).not.toBeNull();
  });

  it('does nothing outside the account register', () => {
    jest.spyOn(ynabUtils, 'isCurrentRouteAccountsPage').mockReturnValue(false);
    addTransaction('matched');
    const row = addRow('matched');

    feature.observe(new Set(['ynab-grid-body']));
    feature.onRouteChanged();

    expect(feature.shouldInvoke()).toBe(false);
    expect(getIcon(row)).toBeNull();
    expect(document.body.classList).not.toContain('tk-show-notification-column');
  });

  it('removes its icons and tooltip when turned off', () => {
    addTransaction('matched');
    const row = addRow('matched');
    feature.invoke();
    hover(getIcon(row));
    expect(getTooltip()).not.toBeNull();

    feature.destroy();

    expect(getIcon(row)).toBeNull();
    expect(getTooltip()).toBeNull();
    expect(document.body.classList).not.toContain('tk-show-notification-column');
    expect(row.querySelector('.ynab-grid-cell-notification')?.innerHTML).toBe('<!---->');
  });
});
