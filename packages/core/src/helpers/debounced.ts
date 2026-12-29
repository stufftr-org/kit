/**
 * @stufftr/core/helpers - Doing something once its calls pause, e.g. a search while typing
 */

// No DOM types here: every runtime has timers
declare const setTimeout: (run: () => void, ms: number) => unknown;
declare const clearTimeout: (timer: unknown) => void;

export interface Debounced<Args extends unknown[]> {
  /** Runs the function with these arguments after the wait, unless called again before */
  (...args: Args): void;
  /** Drops the call that is waiting, e.g. when an element leaves the page */
  cancel: () => void;
}

/** `run`, `ms` after the last call */
export function debounced<Args extends unknown[]>(
  run: (...args: Args) => void,
  ms: number
): Debounced<Args> {
  let timer: unknown;
  const cancel = (): void => clearTimeout(timer);
  const call = (...args: Args): void => {
    cancel();
    timer = setTimeout(() => run(...args), ms);
  };
  return Object.assign(call, { cancel });
}
