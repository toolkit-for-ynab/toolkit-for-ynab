import { loadWithProductionReact } from 'toolkit/test/utils/production-react';
import { waitFor } from 'toolkit/test/utils/wait-for';

let mockFilters;
jest.mock('../../common/components/report-context/reports-provider', () => ({
  withReportContextProvider: (component) => component,
}));
jest.mock('./components/report-filters', () => ({ ReportFilters: () => mockFilters() }));
jest.mock('./components/report-selector', () => ({ ReportSelector: () => 'report selector' }));

describe('RootComponent', () => {
  const callRemovedMethod = () => ({}.toUTCMoment());
  const brokenReport = { key: 'forecast', component: callRemovedMethod };
  const workingReport = { key: 'net-worth', component: () => 'net worth report' };
  let container;
  let onWindowError;
  let render;

  beforeEach(() => {
    mockFilters = () => 'report filters';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    onWindowError = jest.fn((event) => event.preventDefault());
    window.addEventListener('error', onWindowError);

    const { React, ReactDOM, RootComponent } = loadWithProductionReact(() => ({
      React: require('react'),
      ReactDOM: require('react-dom/client'),
      RootComponent: require('./component').RootComponent,
    }));
    container = document.createElement('div');
    const root = ReactDOM.createRoot(container);
    render = (props) => root.render(React.createElement(RootComponent, props));
  });

  afterEach(() => {
    window.removeEventListener('error', onWindowError);
    jest.restoreAllMocks();
  });

  it('shows which report failed and lets another one be selected', async () => {
    render({ selectedReport: brokenReport });
    await waitFor(() => container.textContent.includes('Forecast could not be displayed'));

    expect(container.textContent).toContain('toUTCMoment is not a function');
    expect(container.textContent).toContain('report selector');
    expect(console.error.mock.calls.flat().join()).toContain('Feature: ToolkitReports');

    render({ selectedReport: workingReport });
    await waitFor(() => container.textContent.includes('net worth report'));

    expect(container.textContent).not.toContain('could not be displayed');
    expect(onWindowError).not.toHaveBeenCalled();
  });

  it('keeps the selector and the report when the filters fail', async () => {
    mockFilters = callRemovedMethod;

    render({ selectedReport: workingReport });
    await waitFor(() => container.textContent.includes('net worth report'));

    expect(container.textContent).toContain('report selector');
    expect(onWindowError).not.toHaveBeenCalled();
  });

  it('tries a failed report again when the filters change', async () => {
    let isBroken = true;
    const report = {
      key: 'forecast',
      component: () => (isBroken ? callRemovedMethod() : 'forecast report'),
    };
    render({ selectedReport: report, filters: {} });
    await waitFor(() => container.textContent.includes('could not be displayed'));

    isBroken = false;
    render({ selectedReport: report, filters: {} });
    await waitFor(() => container.textContent.includes('forecast report'));

    expect(container.textContent).not.toContain('could not be displayed');
  });
});
