import * as React from 'react';
import { act } from 'react-dom/test-utils';
import { createRoot, Root } from 'react-dom/client';
import { logToolkitError } from 'toolkit/core/common/errors/with-toolkit-error';
import { ReportErrorBoundary } from './component';

jest.mock('toolkit/core/common/errors/with-toolkit-error', () => ({ logToolkitError: jest.fn() }));
jest.mock('toolkit/extension/utils/toolkit', () => ({
  l10n: (_key: string, fallback: string) => fallback,
}));

const Crash = () => {
  throw new Error('toUTCMoment is not a function');
};
const Working = () => <p>report body</p>;

describe('ReportErrorBoundary', () => {
  let container: HTMLElement;
  let root: Root;

  const show = (key: string, Report: React.ComponentType) =>
    act(() => {
      root.render(
        <>
          <nav>report selector</nav>
          <ReportErrorBoundary key={key} reportName={key}>
            <Report />
          </ReportErrorBoundary>
        </>,
      );
    });

  beforeEach(() => {
    (global as any).IS_REACT_ACT_ENVIRONMENT = true;
    (global as any).ynabToolKit = { options: { ToolkitReports: true } };
    jest.spyOn(console, 'error').mockImplementation(() => {});
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    jest.restoreAllMocks();
  });

  it('shows the report when nothing goes wrong', () => {
    show('Forecast', Working);
    expect(container.textContent).toContain('report body');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps the selector on screen and names the report and error', () => {
    show('Forecast', Crash);
    expect(container.textContent).toContain('report selector');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Forecast');
    expect(container.querySelector('pre')?.textContent).toEqual('toUTCMoment is not a function');
  });

  it('recovers as soon as another report is chosen', () => {
    show('Forecast', Crash);
    show('Net Worth', Working);
    expect(container.textContent).toContain('report body');
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('sends the crash through the existing error reporting', () => {
    show('Forecast', Crash);
    expect(logToolkitError).toHaveBeenCalledWith(
      expect.objectContaining({ featureName: 'ToolkitReports', functionName: 'Forecast' }),
    );
  });
});
