import { availableReports, REPORT_TYPES, ReportType } from './report-types';

describe('availableReports', () => {
  const reports: ReportType[] = [
    { key: 'always', name: 'Always' },
    { key: 'gated', name: 'Gated', requiresOption: 'ToolkitReports' },
  ];
  const keysWith = (options: object) => {
    (global as any).ynabToolKit = { options };
    return availableReports(reports).map(({ key }) => key);
  };

  it('offers a gated report only while its setting is on', () => {
    expect(keysWith({ ToolkitReports: true })).toEqual(['always', 'gated']);
    expect(keysWith({ ToolkitReports: false })).toEqual(['always']);
  });

  it('treats a setting that has never been saved as off', () => {
    expect(keysWith({})).toEqual(['always']);
  });

  it('always offers the reports that do not depend on a setting', () => {
    (global as any).ynabToolKit = { options: {} };
    const ungated = REPORT_TYPES.filter(({ requiresOption }) => !requiresOption);
    expect(availableReports()).toEqual(ungated);
  });
});
