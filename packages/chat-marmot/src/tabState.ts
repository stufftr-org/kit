/** What the transport knows of its turn (`oneTab`), and what it does while it has one */

import type { TabState } from '@stufftr/chat';

/** How long an action may still take when another tab takes over (ms) */
const FINISH_MS = 5_000;

/** Where the groups are in use; `settled` resolves once they are here, elsewhere or failed */
export function tabState(changed: () => void) {
  let now: TabState = { state: 'starting' };
  const waiting = new Set<() => void>();
  let isLate = false;
  return {
    tab: { state: () => now },
    show: (state: TabState): void => {
      now = state;
      isLate ||= state.state === 'elsewhere';
      if (state.state !== 'starting') {
        for (const go of waiting) go();
        waiting.clear();
      }
      changed();
    },
    /** Another tab had them: what it received is on the device, not in this tab */
    hadOther: () => isLate,
    settled: async (): Promise<void> => {
      if (now.state === 'starting') await new Promise<void>((resolve) => waiting.add(resolve));
    },
  };
}

/** What is being done: `done` waits for it, for a while */
export function pending() {
  const all = new Set<Promise<unknown>>();
  return {
    add: <T>(action: Promise<T>): Promise<T> => {
      all.add(action);
      const over = () => all.delete(action);
      action.then(over, over);
      return action;
    },
    done: async (): Promise<void> => {
      await Promise.race([
        Promise.allSettled(all),
        new Promise((resolve) => setTimeout(resolve, FINISH_MS)),
      ]);
    },
  };
}
