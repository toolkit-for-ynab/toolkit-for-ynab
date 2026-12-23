import * as React from 'react';
import { logToolkitError } from 'toolkit/core/common/errors/with-toolkit-error';
import { l10n } from 'toolkit/extension/utils/toolkit';

type ReportErrorBoundaryProps = {
  reportName: string;
  children: React.ReactNode;
};

type ReportErrorBoundaryState = {
  error: Error | null;
};

/** Contains a report's crash so the toolbar, and with it the report selector, stays usable. */
export class ReportErrorBoundary extends React.Component<
  ReportErrorBoundaryProps,
  ReportErrorBoundaryState
> {
  state: ReportErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    logToolkitError({
      exception: error,
      featureName: 'ToolkitReports',
      featureSetting: ynabToolKit.options.ToolkitReports,
      functionName: this.props.reportName,
    });
  }

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    return (
      <div className="tk-pd-1" role="alert">
        <h3>
          {this.props.reportName} {l10n('toolkit.reportCrashed', 'could not be shown')}
        </h3>
        <p>{l10n('toolkit.reportCrashedHelp', 'Choose another report above.')}</p>
        <p>{l10n('toolkit.reportCrashedReport', 'If you report this, include the error:')}</p>
        <pre>{error.message}</pre>
      </div>
    );
  }
}
