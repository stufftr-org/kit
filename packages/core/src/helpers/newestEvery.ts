/**
 * @stufftr/core/helpers - Handing on the newest of many updates, at most so often, e.g. while a
 * list loads from several relays
 */

// No DOM types here: every runtime has timers
declare const setTimeout: (run: () => void, ms: number) => unknown;

/** `show` gets the newest value, at most every `ms`; `drop` forgets one still waiting */
export function newestEvery<T>(ms: number, show: (value: T) => void) {
  let waiting: { value: T } | undefined;
  return {
    update: (value: T): void => {
      if (!waiting)
        setTimeout(() => {
          if (waiting) show(waiting.value);
          waiting = undefined;
        }, ms);
      waiting = { value };
    },
    drop: (): void => {
      waiting = undefined;
    },
  };
}
