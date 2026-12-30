/** A storage's rows in a database that may be opened again (`workerWatch`): they go on in it */

import type { GroupRows } from '../private/groupStore';

export interface ReopeningRows {
  rows: GroupRows;
  /** The database was opened again */
  reopen: () => void;
}

/** `open` gives the rows in the database that is open now */
export function reopeningRows(open: () => Promise<GroupRows>): ReopeningRows {
  const changes = new Set<() => void>();
  const details = new Set<() => void>();
  const tell = (listeners: Set<() => void>) => {
    for (const listener of [...listeners]) listener();
  };
  const follow = (listeners: Set<() => void>) => (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  let isStopped = false;
  const start = async (): Promise<GroupRows> => {
    const rows = await open();
    if (isStopped) rows.stop();
    rows.onChange(() => tell(changes));
    rows.onDetails?.(() => tell(details));
    return rows;
  };
  const begin = (): Promise<GroupRows> => {
    const starting = start();
    // Said where it is used
    starting.then(
      () => {
        tell(changes);
        tell(details);
      },
      () => {}
    );
    return starting;
  };
  let current = begin();
  const stopCurrent = () => {
    void current.then(
      (rows) => rows.stop(),
      () => {}
    );
  };
  return {
    rows: {
      all: async () => (await current).all(),
      put: async (wrapper) => (await current).put(wrapper),
      onChange: follow(changes),
      size: async () => (await current).size(),
      remove: async () => (await current).remove(),
      synced: async () => (await (await current).synced?.()) ?? true,
      details: async () => {
        const found = await (await current).details?.();
        if (!found) throw new Error('This storage has no details');
        return found;
      },
      onDetails: follow(details),
      stop: () => {
        isStopped = true;
        stopCurrent();
      },
    },
    reopen: () => {
      if (isStopped) return;
      stopCurrent();
      current = begin();
    },
  };
}
