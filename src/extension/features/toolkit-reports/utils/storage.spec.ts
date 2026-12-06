import { getDateFilterScope, SHARED_DATE_FILTER_KEY } from './storage';

describe('getDateFilterScope', () => {
  it('keeps each report on its own key when the range is not shared', () => {
    expect(getDateFilterScope('inflow-outflow', false)).toEqual('inflow-outflow');
    expect(getDateFilterScope('net-worth', false)).toEqual('net-worth');
  });

  it('collapses every report onto one key when the range is shared', () => {
    expect(getDateFilterScope('inflow-outflow', true)).toEqual(SHARED_DATE_FILTER_KEY);
    expect(getDateFilterScope('net-worth', true)).toEqual(SHARED_DATE_FILTER_KEY);
  });

  it('does not collide with a report key', () => {
    expect(getDateFilterScope(SHARED_DATE_FILTER_KEY, false)).toEqual(SHARED_DATE_FILTER_KEY);
  });
});
