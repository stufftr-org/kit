/**
 * What the browser says about the connection (the Network Information API), for work that costs
 * a download: the outbox's uploads, loading events ahead, relay health
 */

import type { RunConditions } from '../item';

/** The Network Information API: Chrome on Android only; Safari and Firefox have none */
interface NetworkInformation extends EventTarget {
  type?: string;
  saveData?: boolean;
}

export const networkInformation = (): NetworkInformation | undefined =>
  (globalThis.navigator as (Navigator & { connection?: NetworkInformation }) | undefined)
    ?.connection;

/** Calls `listener` when the kind of connection changes, where the browser tells it */
export function onConnectionChange(listener: () => void): () => void {
  const connection = networkInformation();
  connection?.addEventListener('change', listener);
  return () => connection?.removeEventListener('change', listener);
}

/**
 * What the browser says about the connection: `wifi` true on wifi or ethernet, false on
 * mobile data or with data saving on (`saveData`), undefined when it can't tell
 */
export function connectionConditions(): Pick<RunConditions, 'wifi'> {
  const connection = networkInformation();
  if (!connection) return {};
  if (connection.saveData) return { wifi: false };
  if (connection.type === 'wifi' || connection.type === 'ethernet') return { wifi: true };
  if (connection.type === undefined || connection.type === 'unknown') return {};
  return { wifi: false };
}

/**
 * Whether work that costs a download may run now: not with data saving on or on mobile data;
 * where the browser can't tell (Safari, Firefox, desktop), yes
 */
export const mayDownload = (): boolean => connectionConditions().wifi !== false;
