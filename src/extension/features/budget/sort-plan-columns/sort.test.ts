import { computeRowLayout, RowInfo, SortConfig } from './sort';

const m = (value: number | string | null): RowInfo => ({ kind: 'master', value });
const s = (value: number | string | null): RowInfo => ({ kind: 'sub', value });

// Two groups: A (subs 30, 10, 20) and B (subs 5, 50).
const rows: RowInfo[] = [m(60), s(30), s(10), s(20), m(55), s(5), s(50)];

const config = (patch: Partial<SortConfig>): SortConfig => ({
  column: 'available',
  direction: 'desc',
  mode: 'within',
  sortGroups: false,
  ...patch,
});

// Turn a layout into the row indexes in display order.
function displayed(input: RowInfo[], cfg: SortConfig) {
  const { order, hidden } = computeRowLayout(input, cfg);
  return input
    .map((_, index) => index)
    .sort((a, b) => order[a] - order[b])
    .filter((index) => !hidden[index]);
}

describe('computeRowLayout', () => {
  it('keeps the original order when no column is selected', () => {
    expect(displayed(rows, config({ column: 'none' }))).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('sorts categories within each group, descending', () => {
    expect(displayed(rows, config({}))).toEqual([0, 1, 3, 2, 4, 6, 5]);
  });

  it('sorts categories within each group, ascending', () => {
    expect(displayed(rows, config({ direction: 'asc' }))).toEqual([0, 2, 3, 1, 4, 5, 6]);
  });

  it('sorts groups by their totals when enabled', () => {
    expect(displayed(rows, config({ direction: 'asc', sortGroups: true }))).toEqual([
      4, 5, 6, 0, 2, 3, 1,
    ]);
  });

  it('falls back to summing categories when a group total is unknown', () => {
    const input = [m(null), s(1), s(2), m(null), s(10)];
    expect(displayed(input, config({ sortGroups: true }))).toEqual([3, 4, 0, 2, 1]);
  });

  it('flattens: hides group rows and sorts every category together', () => {
    expect(displayed(rows, config({ mode: 'flatten' }))).toEqual([6, 1, 3, 2, 5]);
    expect(displayed(rows, config({ mode: 'flatten', direction: 'asc' }))).toEqual([5, 2, 3, 1, 6]);
  });

  it('ignores sortGroups in flatten mode', () => {
    expect(displayed(rows, config({ mode: 'flatten', sortGroups: true }))).toEqual([6, 1, 3, 2, 5]);
  });

  it('handles negative activity values', () => {
    const input = [m(-30), s(-25), s(0), s(-5)];
    expect(displayed(input, config({ direction: 'asc' }))).toEqual([0, 1, 3, 2]);
  });

  it('keeps ties stable and sinks unknown values in both directions', () => {
    const input = [m(0), s(null), s(5), s(5), s(1)];
    expect(displayed(input, config({}))).toEqual([0, 2, 3, 4, 1]);
    expect(displayed(input, config({ direction: 'asc' }))).toEqual([0, 4, 2, 3, 1]);
  });

  it('puts unrecognized rows last in their original order', () => {
    const input: RowInfo[] = [{ kind: 'other', value: null }, m(0), s(1), s(2)];
    expect(displayed(input, config({}))).toEqual([1, 3, 2, 0]);
  });

  describe('by name', () => {
    // Two groups: Bills (Rent, electric, Water) and Fun (zoo, Arcade).
    const named: RowInfo[] = [
      m('Bills'),
      s('Rent'),
      s('electric'),
      s('Water'),
      m('Fun'),
      s('zoo'),
      s('Arcade'),
    ];
    const byName = (patch: Partial<SortConfig>) => config({ column: 'name', ...patch });

    it('sorts categories within each group, A to Z ascending', () => {
      expect(displayed(named, byName({ direction: 'asc' }))).toEqual([0, 2, 1, 3, 4, 6, 5]);
    });

    it('sorts categories within each group, Z to A descending', () => {
      expect(displayed(named, byName({ direction: 'desc' }))).toEqual([0, 3, 1, 2, 4, 5, 6]);
    });

    it('sorts groups by name when enabled', () => {
      const input = [m('fun'), s('b'), s('a'), m('Bills'), s('x')];
      expect(displayed(input, byName({ direction: 'asc', sortGroups: true }))).toEqual([
        3, 4, 0, 2, 1,
      ]);
      expect(displayed(input, byName({ direction: 'desc', sortGroups: true }))).toEqual([
        0, 1, 2, 3, 4,
      ]);
    });

    it('flattens: sorts every category together by name', () => {
      expect(displayed(named, byName({ mode: 'flatten', direction: 'asc' }))).toEqual([
        6, 2, 1, 3, 5,
      ]);
      expect(displayed(named, byName({ mode: 'flatten', direction: 'desc' }))).toEqual([
        5, 3, 1, 2, 6,
      ]);
    });

    it('ignores case and accents, keeping ties stable', () => {
      const input = [m('G'), s('apple'), s('Banana'), s('APPLE'), s('Äpple'), s('banana')];
      expect(displayed(input, byName({ direction: 'asc' }))).toEqual([0, 1, 3, 4, 2, 5]);
    });

    it('sinks unknown names in both directions', () => {
      const input = [m('G'), s(null), s('b'), s('a')];
      expect(displayed(input, byName({ direction: 'asc' }))).toEqual([0, 3, 2, 1]);
      expect(displayed(input, byName({ direction: 'desc' }))).toEqual([0, 2, 3, 1]);
    });
  });
});
