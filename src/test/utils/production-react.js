/**
 * Loads modules against React's production build, as in a released extension. The development
 * build also reports errors caught by an error boundary on `window`.
 */
export function loadWithProductionReact(load) {
  const originalEnv = process.env.NODE_ENV;
  let loaded;

  process.env.NODE_ENV = 'production';
  try {
    jest.isolateModules(() => {
      loaded = load();
    });
  } finally {
    process.env.NODE_ENV = originalEnv;
  }

  return loaded;
}
