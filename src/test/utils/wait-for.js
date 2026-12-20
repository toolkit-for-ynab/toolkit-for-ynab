import { pause } from './pause';

const POLL_INTERVAL = 5;

export async function waitFor(condition, timeout = 2000) {
  if (condition()) {
    return;
  }

  if (timeout <= 0) {
    throw new Error(`Timed out waiting for: ${condition}`);
  }

  await pause(POLL_INTERVAL);
  await waitFor(condition, timeout - POLL_INTERVAL);
}
