/**
 * Work that waits until things settle (#1016): what changes again meanwhile is done once. Evolu's
 * relay counts every change it ever got against the user's limit, so a draft isn't sent at every
 * pause in typing.
 */

export interface Settler {
  /** Runs `work` for `key` once nothing new came for it; with no wait, now */
  settle: (key: string, work: () => Promise<void>) => Promise<void>;
  /** Forgets what waits for `key` */
  drop: (key: string) => void;
  /** Runs all that waits now, e.g. as the page goes to the background */
  flush: () => Promise<void>;
}

export function settler(waitMs: number): Settler {
  const waiting = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; work: () => Promise<void> }
  >();
  const drop = (key: string) => {
    clearTimeout(waiting.get(key)?.timer);
    waiting.delete(key);
  };
  const run = async (key: string) => {
    const work = waiting.get(key)?.work;
    drop(key);
    await work?.().catch(() => {});
  };
  return {
    settle: async (key, work) => {
      drop(key);
      if (waitMs <= 0) return work();
      waiting.set(key, { work, timer: setTimeout(() => void run(key), waitMs) });
    },
    drop,
    flush: async () => {
      await Promise.all([...waiting.keys()].map(run));
    },
  };
}
