import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import { ToolkitErrorBoundary } from 'toolkit/core/common/errors/toolkit-error-boundary';

export function renderComponent(renderable, container, fallback) {
  ReactDOM.createRoot(container).render(
    <ToolkitErrorBoundary fallback={fallback}>{renderable}</ToolkitErrorBoundary>,
  );
}

export function componentAppend(renderable, element) {
  if (element != null && !(element instanceof HTMLElement)) {
    console.error('componentAppend must be passed an HTML Element');
    return;
  }

  const div = document.createElement('div');
  renderComponent(renderable, div);
  if (element) {
    element.append(div);
  }
}

export function componentPrepend(renderable, element) {
  if (element != null && !(element instanceof HTMLElement)) {
    console.error('componentPrepend must be passed an HTML Element');
    return;
  }

  const div = document.createElement('div');
  renderComponent(renderable, div);
  if (element) {
    element.prepend(div);
  }
}

export function componentAfter(renderable, element) {
  if (element != null && !(element instanceof HTMLElement)) {
    console.error('componentAfter must be passed an HTML Element');
    return;
  }

  const div = document.createElement('div');
  renderComponent(renderable, div);
  if (element) {
    element.after(div);
  }
}

export function componentBefore(renderable, element) {
  if (element != null && !(element instanceof HTMLElement)) {
    console.error('componentBefore must be passed an HTML Element');
    return;
  }

  const div = document.createElement('div');
  renderComponent(renderable, div);
  if (element) {
    element.before(div);
  }
}
