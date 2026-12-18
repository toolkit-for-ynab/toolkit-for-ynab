export type SortColumn = 'none' | 'name' | 'budgeted' | 'activity' | 'available';
export type SortDirection = 'asc' | 'desc';
export type SortMode = 'within' | 'flatten';

export interface SortConfig {
  column: SortColumn;
  direction: SortDirection;
  mode: SortMode;
  /** Only applies in 'within' mode: also reorder the category groups by their totals (or names). */
  sortGroups: boolean;
}

export const DEFAULT_SORT_CONFIG: SortConfig = {
  column: 'none',
  direction: 'desc',
  mode: 'within',
  sortGroups: false,
};

export type RowKind = 'master' | 'sub' | 'other';

export interface RowInfo {
  kind: RowKind;
  /** Value of the sort column for this row (milliunits, or the name), or null if unknown. */
  value: SortValue;
}

export type SortValue = number | string | null;

export interface RowLayout {
  /** CSS flex `order` for each input row, same indexing as the input. */
  order: number[];
  /** Whether each input row should be hidden. */
  hidden: boolean[];
}

interface Entry {
  index: number;
  value: SortValue;
}

function compareValues(a: number | string, b: number | string): number {
  if (typeof a === 'string' || typeof b === 'string') {
    return String(a).localeCompare(String(b), undefined, { sensitivity: 'base' });
  }
  return a - b;
}

interface Group {
  master: Entry | null;
  subs: Entry[];
}

function compareEntries(a: Entry, b: Entry, direction: SortDirection): number {
  // Unknown values always sink to the bottom regardless of direction.
  if (a.value === null && b.value === null) return a.index - b.index;
  if (a.value === null) return 1;
  if (b.value === null) return -1;

  const diff =
    direction === 'asc' ? compareValues(a.value, b.value) : compareValues(b.value, a.value);
  // Keep the original order for ties so the sort is stable.
  return diff !== 0 ? diff : a.index - b.index;
}

function groupTotal(group: Group): SortValue {
  if (group.master && group.master.value !== null) return group.master.value;

  // Names can't be summed, so a group with no name of its own has no sort value.
  const known = group.subs.filter((sub) => typeof sub.value === 'number');
  if (known.length === 0) return null;
  return known.reduce((sum, sub) => sum + (sub.value as number), 0);
}

/**
 * Work out a display order for the plan table's rows without moving any DOM nodes.
 * The input is the rows in their current DOM order: a master (group) row followed by
 * its sub-category rows, repeated.
 */
export function computeRowLayout(rows: RowInfo[], config: SortConfig): RowLayout {
  const order = rows.map((_, index) => index);
  const hidden = rows.map(() => false);

  if (config.column === 'none') {
    return { order, hidden };
  }

  const groups: Group[] = [];
  const others: Entry[] = [];
  let current: Group | null = null;

  rows.forEach((row, index) => {
    const entry = { index, value: row.value };

    if (row.kind === 'master') {
      current = { master: entry, subs: [] };
      groups.push(current);
    } else if (row.kind === 'sub') {
      if (!current) {
        current = { master: null, subs: [] };
        groups.push(current);
      }
      current.subs.push(entry);
    } else {
      others.push(entry);
    }
  });

  const sequence: Entry[] = [];

  if (config.mode === 'flatten') {
    const subs = groups.flatMap((group) => group.subs);
    subs.sort((a, b) => compareEntries(a, b, config.direction));
    sequence.push(...subs);

    groups.forEach((group) => {
      if (group.master) {
        hidden[group.master.index] = true;
        sequence.push(group.master);
      }
    });
  } else {
    const orderedGroups = config.sortGroups
      ? groups
          .map((group) => ({
            group,
            entry: {
              index: group.master?.index ?? group.subs[0]?.index ?? 0,
              value: groupTotal(group),
            },
          }))
          .sort((a, b) => compareEntries(a.entry, b.entry, config.direction))
          .map(({ group }) => group)
      : groups;

    orderedGroups.forEach((group) => {
      if (group.master) sequence.push(group.master);
      sequence.push(...[...group.subs].sort((a, b) => compareEntries(a, b, config.direction)));
    });
  }

  // Rows we don't recognize keep their relative order at the end.
  sequence.push(...others);
  sequence.forEach((entry, position) => {
    order[entry.index] = position;
  });

  return { order, hidden };
}
