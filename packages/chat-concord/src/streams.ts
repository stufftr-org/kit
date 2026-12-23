/** The client's observables, as far as this package needs them */

export interface Stream<T> {
  subscribe: (next: (value: T) => void) => { unsubscribe: () => void };
}

/** Resolves with the first value `is` says yes to, or with `undefined` after `ms` */
export const until = <T>(
  stream: Stream<T>,
  is: (value: T) => boolean,
  ms: number
): Promise<T | undefined> =>
  new Promise((resolve) => {
    let subscription: { unsubscribe: () => void } | undefined;
    let isDone = false;
    const done = (value: T | undefined): void => {
      if (isDone) return;
      isDone = true;
      clearTimeout(timer);
      resolve(value);
      // The first value may come before `subscribe` returns
      queueMicrotask(() => subscription?.unsubscribe());
    };
    const timer = setTimeout(() => done(undefined), ms);
    subscription = stream.subscribe((value) => {
      if (is(value)) done(value);
    });
  });
