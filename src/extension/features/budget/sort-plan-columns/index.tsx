import * as React from 'react';
import debounce from 'debounce';
import { Feature } from 'toolkit/extension/features/feature';
import { componentPrepend } from 'toolkit/extension/utils/react';
import { getToolkitStorageKey, setToolkitStorageKey } from 'toolkit/extension/utils/toolkit';
import { isCurrentRouteBudgetPage } from 'toolkit/extension/utils/ynab';
import { getBudgetMonthDisplayMasterCategory, getBudgetMonthDisplaySubCategory } from '../utils';
import { SortPlanControls } from './SortPlanControls';
import { computeRowLayout, DEFAULT_SORT_CONFIG, RowInfo, SortConfig } from './sort';

const STORAGE_KEY = 'sort-plan-columns';
const CONTAINER_SELECTOR = '.budget-table-draggable';
const ACTIVE_CLASS = 'tk-sort-plan-active';
const HIDDEN_CLASS = 'tk-sort-plan-hidden';
const GROUP_SUFFIX_CLASS = 'tk-sort-plan-group-suffix';

function readStoredConfig(): SortConfig {
  return { ...DEFAULT_SORT_CONFIG, ...getToolkitStorageKey(STORAGE_KEY, {}) };
}

export class SortPlanColumns extends Feature {
  config: SortConfig = readStoredConfig();

  injectCSS() {
    return require('./index.css');
  }

  shouldInvoke() {
    return isCurrentRouteBudgetPage();
  }

  invoke() {
    this.ensureControls();
    this.applySort();
  }

  observe(changedNodes: Set<string>) {
    if (!this.shouldInvoke()) return;

    // Rows re-render on edits, month changes and collapse/expand. Re-applying is
    // idempotent, so the class changes we make ourselves settle after one pass.
    for (const node of changedNodes) {
      if (node.startsWith('budget-table') || node === 'budget-toolbar') {
        this.debouncedInvoke();
        return;
      }
    }
  }

  onRouteChanged() {
    if (this.shouldInvoke()) {
      this.debouncedInvoke();
    }
  }

  destroy() {
    $('#tk-sort-plan-columns').parent().remove();
    this.resetSort();
  }

  debouncedInvoke = debounce(() => this.invoke(), 100);

  handleConfigChange = (config: SortConfig) => {
    this.config = config;
    setToolkitStorageKey(STORAGE_KEY, config);
    this.applySort();
  };

  ensureControls() {
    if (document.querySelector('#tk-sort-plan-columns')) return;

    const toolbar = document.querySelector<HTMLElement>('.budget-toolbar');
    if (!toolbar) return;

    componentPrepend(
      <SortPlanControls initialConfig={this.config} onChange={this.handleConfigChange} />,
      toolbar,
    );
  }

  getRowInfo(row: HTMLElement): RowInfo {
    const { column } = this.config;

    if (column === 'name') {
      const name = this.getRowName(row) || null;
      if (row.classList.contains('is-master-category')) return { kind: 'master', value: name };
      if (row.classList.contains('is-sub-category')) return { kind: 'sub', value: name };
      return { kind: 'other', value: null };
    }

    if (row.classList.contains('is-master-category')) {
      const item = getBudgetMonthDisplayMasterCategory(row) as Record<string, unknown> | null;
      const value = item?.[column];
      return { kind: 'master', value: typeof value === 'number' ? value : null };
    }

    if (row.classList.contains('is-sub-category')) {
      const item = getBudgetMonthDisplaySubCategory(row.dataset.entityId) as Record<
        string,
        unknown
      > | null;
      const value = item?.[column];
      return { kind: 'sub', value: typeof value === 'number' ? value : null };
    }

    return { kind: 'other', value: null };
  }

  applySort() {
    // Storage is the source of truth so every tab (and any stray second copy of the
    // extension) converges on the same settings instead of fighting over the rows.
    this.config = readStoredConfig();

    if (this.config.column === 'none') {
      this.resetSort();
      return;
    }

    document.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR).forEach((container) => {
      const rows = Array.from(container.children).filter((child): child is HTMLElement =>
        child.classList.contains('budget-table-row'),
      );
      const { order, hidden } = computeRowLayout(
        rows.map((row) => this.getRowInfo(row)),
        this.config,
      );

      if (!container.classList.contains(ACTIVE_CLASS)) {
        container.classList.add(ACTIVE_CLASS);
      }

      const showGroupSuffix = this.config.mode === 'flatten';
      let groupName = '';

      rows.forEach((row, index) => {
        if (row.classList.contains('is-master-category')) {
          groupName = this.getRowName(row);
        } else if (row.classList.contains('is-sub-category')) {
          this.setGroupSuffix(row, showGroupSuffix ? groupName : null);
        }

        const nextOrder = String(order[index]);
        if (row.style.order !== nextOrder) {
          row.style.order = nextOrder;
        }
        if (row.classList.contains(HIDDEN_CLASS) !== hidden[index]) {
          row.classList.toggle(HIDDEN_CLASS, hidden[index]);
        }
      });
    });
  }

  /** The category or category group name shown in the row. */
  getRowName(row: HTMLElement): string {
    const button = row.querySelector('.budget-table-cell-name button');
    return (button?.getAttribute('title') || button?.textContent || '').trim();
  }

  /** Show the category group's name after the category name (flatten mode), or remove it. */
  setGroupSuffix(row: HTMLElement, groupName: string | null) {
    const cell = row.querySelector('.budget-table-cell-name');
    if (!cell) return;

    const existing = cell.querySelector<HTMLElement>(`.${GROUP_SUFFIX_CLASS}`);
    if (!groupName) {
      existing?.remove();
      return;
    }

    if (existing) {
      if (existing.textContent !== groupName) existing.textContent = groupName;
      return;
    }

    const suffix = document.createElement('span');
    suffix.className = GROUP_SUFFIX_CLASS;
    suffix.textContent = groupName;
    suffix.title = groupName;
    cell.append(suffix);
  }

  resetSort() {
    document.querySelectorAll(`.${GROUP_SUFFIX_CLASS}`).forEach((suffix) => suffix.remove());

    document.querySelectorAll<HTMLElement>(`.${ACTIVE_CLASS}`).forEach((container) => {
      container.classList.remove(ACTIVE_CLASS);
      Array.from(container.children).forEach((child) => {
        (child as HTMLElement).style.removeProperty('order');
      });
    });
    document.querySelectorAll(`.${HIDDEN_CLASS}`).forEach((row) => {
      row.classList.remove(HIDDEN_CLASS);
    });
  }
}
