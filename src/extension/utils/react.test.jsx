import { loadWithProductionReact } from 'toolkit/test/utils/production-react';
import { waitFor } from 'toolkit/test/utils/wait-for';

describe('component helpers', () => {
  let onWindowError;

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    onWindowError = jest.fn((event) => event.preventDefault());
    window.addEventListener('error', onWindowError);
    document.body.innerHTML = '<main><span id="anchor"></span></main>';
  });

  afterEach(() => {
    window.removeEventListener('error', onWindowError);
    jest.restoreAllMocks();
  });

  it.each(['componentAppend', 'componentPrepend', 'componentAfter', 'componentBefore'])(
    '%s keeps a render error from reaching window',
    async (helper) => {
      const { React, helpers } = loadWithProductionReact(() => ({
        React: require('react'),
        helpers: require('./react'),
      }));
      const transaction = { date: {} };
      const Broken = () => React.createElement('i', null, transaction.date.toUTCMoment());
      const anchor = document.querySelector('#anchor');

      helpers[helper](React.createElement(Broken), anchor);
      helpers[helper](React.createElement('b', null, 'still here'), anchor);
      await waitFor(() => document.querySelector('b')?.textContent === 'still here');

      expect(onWindowError).not.toHaveBeenCalled();
    },
  );

  it('renderComponent shows the fallback in place of a component that throws', async () => {
    const { React, helpers } = loadWithProductionReact(() => ({
      React: require('react'),
      helpers: require('./react'),
    }));
    const Broken = () => {
      throw new Error('broken');
    };
    const container = document.createElement('div');

    helpers.renderComponent(React.createElement(Broken), container, () => 'raw memo');
    await waitFor(() => container.textContent === 'raw memo');

    expect(onWindowError).not.toHaveBeenCalled();
  });
});
