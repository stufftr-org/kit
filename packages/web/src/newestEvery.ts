/** Hands on the newest of many updates, at most every `ms`; `drop` forgets one still waiting */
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
