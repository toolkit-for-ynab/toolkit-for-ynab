import * as React from 'react';
import { logToolkitError } from './with-toolkit-error';

interface ToolkitErrorBoundaryProps {
  children?: React.ReactNode;
  fallback?: (error: unknown) => React.ReactNode;
  featureName?: FeatureName;
  /** Renders the children again after an error once this value changes. */
  resetKey?: unknown;
}

interface ToolkitErrorBoundaryState {
  error: unknown;
  hasError: boolean;
}

/**
 * Contains errors thrown while rendering. React rethrows an uncaught render error on `window`,
 * where it can make YNAB replace the whole page with its "Something Went Wrong" screen.
 *
 * React's development build, which our development and beta builds use, also reports caught errors
 * on `window`, so only a production build shows the containment.
 */
export class ToolkitErrorBoundary extends React.Component<
  ToolkitErrorBoundaryProps,
  ToolkitErrorBoundaryState
> {
  state: ToolkitErrorBoundaryState = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown): ToolkitErrorBoundaryState {
    return { error, hasError: true };
  }

  componentDidCatch(exception: unknown) {
    const { featureName } = this.props;
    logToolkitError({
      exception,
      featureName: featureName ?? 'unknown',
      featureSetting: featureName ? ynabToolKit.options[featureName] : 'unknown',
      functionName: 'render',
    });
  }

  componentDidUpdate(previousProps: ToolkitErrorBoundaryProps) {
    if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null, hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback?.(this.state.error) ?? null;
    }

    return this.props.children;
  }
}
