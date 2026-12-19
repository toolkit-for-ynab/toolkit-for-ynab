import * as React from 'react';

interface ReportErrorProps {
  error: unknown;
  reportName: string;
}

function getErrorDetails(error: unknown) {
  if (!(error instanceof Error)) {
    return String(error);
  }

  // Firefox leaves the message out of the stack.
  const stack = error.stack ?? '';
  return stack.includes(error.message) ? stack : `${error.message}\n${stack}`;
}

export function ReportError({ error, reportName }: ReportErrorProps) {
  return (
    <div className="tk-mg-1" role="alert">
      <h2>{reportName} could not be displayed</h2>
      <p>
        Something it relies on may have changed in YNAB. If you report this, please include the
        details below.
      </p>
      <pre style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
        {getErrorDetails(error)}
      </pre>
    </div>
  );
}
