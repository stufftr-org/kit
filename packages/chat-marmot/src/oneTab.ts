/**
 * One tab at a time uses what two would break (a Web Lock). Another tab can take over: it asks the
 * one in use to let go, which finishes what it's doing, and gets the lock before any tab that waits.
 * When the tab in use closes, one that waits goes on by itself.
 */

import type { TabState } from '@stufftr/chat';
import { asError } from '@stufftr/core/helpers/result';

export interface TabRun {
  /** Runs once this tab has its turn; what it throws is shown (`failed`) */
  start: () => Promise<void>;
  /** Ends what `start` began: the next tab starts when it's done */
  stop: () => Promise<void>;
  show: (state: TabState) => void;
}

export interface TabTurn {
  takeOver: () => void;
  /** This tab doesn't use it anymore, nor waits for it; `stop` isn't called */
  end: () => void;
}

/** A tab that doesn't answer (it hangs) loses its turn after this long (ms) */
const ANSWER_MS = 10_000;
/** The tab that asked may be gone by now: the turn is then for the next one that waits (ms) */
const KEEP_MS = 2_000;

type Message = 'letGo' | 'free';

interface Turn {
  started: Promise<boolean>;
  /** Gives the lock back */
  release: () => void;
  /** Set once it lets go: what `start` began has ended */
  left?: Promise<void>;
}

export function oneTab(name: string, { start, stop, show }: TabRun): TabTurn {
  if (!navigator.locks) {
    void start().then(
      () => show({ state: 'here' }),
      (error: unknown) => show({ state: 'failed', reason: asError(error).message })
    );
    return { takeOver: () => undefined, end: () => undefined };
  }
  const { locks } = navigator;
  const channel = new BroadcastChannel(name);
  const tell = (message: Message) => channel.postMessage(message);
  let isEnded = false;
  let queued: AbortController | undefined;
  /** Set while this tab has the lock */
  let turn: Turn | undefined;
  let onFree: (() => void) | undefined;

  /** What runs while this tab has the lock */
  const hold = async (took: (mine: Turn) => void): Promise<void> => {
    if (isEnded) return;
    show({ state: 'starting' });
    const started = start().then(
      () => true,
      (error: unknown) => {
        show({ state: 'failed', reason: asError(error).message });
        return false;
      }
    );
    let release = (): void => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    const mine: Turn = { started, release };
    turn = mine;
    took(mine);
    if (await started) {
      if (!mine.left && !isEnded) show({ state: 'here' });
      await released;
    } else if (turn === mine) turn = undefined;
  };

  const leave = (): Promise<void> => {
    if (!turn) return Promise.resolve();
    const { started } = turn;
    turn.left ??= started.then(async (isOn) => {
      if (isOn) await stop();
      if (!isEnded) show({ state: 'elsewhere' });
    });
    return turn.left;
  };

  const ask = (options: LockOptions): Promise<void> => {
    let mine: Turn | undefined;
    return locks
      .request(name, options, async (lock) => {
        if (lock)
          return hold((taken) => {
            mine = taken;
          });
        show({ state: 'elsewhere' });
        wait();
      })
      .catch(() => undefined) // stopped while it waited, or another tab took the lock
      .then(async () => {
        if (!mine || turn !== mine || isEnded) return;
        await leave();
        turn = undefined;
        wait();
      });
  };

  /** Goes on here when the tab in use closes */
  function wait(): void {
    queued = new AbortController();
    void ask({ signal: queued.signal });
  }

  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data === 'free') onFree?.();
    if (data !== 'letGo' || !turn) return;
    const { release } = turn;
    void leave().then(() => {
      tell('free');
      setTimeout(release, KEEP_MS);
    });
  };

  /** Asks the tab in use to let go, and waits until it did */
  const freed = async (): Promise<void> => {
    const { held = [] } = await locks.query();
    if (!held.some((lock) => lock.name === name)) return;
    await new Promise<void>((resolve) => {
      onFree = resolve;
      setTimeout(resolve, ANSWER_MS);
      tell('letGo');
    });
    onFree = undefined;
  };

  void ask({ ifAvailable: true });
  return {
    takeOver: () => {
      if (turn || onFree || isEnded) return;
      queued?.abort();
      show({ state: 'starting' });
      void freed().then(() => (isEnded ? undefined : ask({ steal: true })));
    },
    end: () => {
      isEnded = true;
      queued?.abort();
      turn?.release();
      channel.close();
    },
  };
}
