import * as React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { SummaryRow } from './component';

jest.mock('toolkit/extension/features/toolkit-reports/common/components/currency', () => ({
  Currency: ({ value }: { value: number }) => <span>{value}</span>,
}));

describe('SummaryRow', () => {
  let container: HTMLElement;
  let root: Root;

  const show = (inflows: number[], outflows: number[], diffs: number[]) => {
    act(() => root.render(<SummaryRow inflows={inflows} outflows={outflows} diffs={diffs} />));
    return [...container.querySelectorAll('span')].map((value) => Number(value.textContent));
  };
  const coloredValues = (color: string) =>
    [...container.querySelectorAll(`[class$="--${color}"]`)].map((value) =>
      Number(value.textContent),
    );

  beforeEach(() => {
    (global as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => act(() => root.unmount()));

  it('shows averages then totals for inflows, outflows and net', () => {
    expect(show([300, 100], [-100, -500], [200, -400])).toEqual([200, -300, -100, 400, -600, -200]);
  });

  it('shows zeros for an empty range', () => {
    expect(show([], [], [])).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it.each([
    ['negative', [100], [-500], [-400], [-400, -400], []],
    ['positive', [500], [-100], [400], [], [400, 400]],
    ['zero', [100], [-100], [0], [], []],
  ])('colors only the net figures, %s net', (_name, inflows, outflows, diffs, red, green) => {
    show(inflows, outflows, diffs);
    expect(coloredValues('negative')).toEqual(red);
    expect(coloredValues('positive')).toEqual(green);
  });
});
