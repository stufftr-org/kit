/** Waiting for what is written to an Evolu database */

interface Done {
  onSuccess: () => void;
  onError: (error: unknown) => void;
}

/** Longer than any write takes; a worker the browser ended never answers (#1009) */
const WRITE_TIMEOUT_MS = 10_000;

/**
 * Waits until Evolu stored the mutation; rejects with what Evolu refused (e.g. too big), or when
 * it doesn't answer
 */
export const saved = (mutate: (done: Done) => void): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The synced data did not answer')),
      WRITE_TIMEOUT_MS
    );
    const done = {
      onSuccess: () => {
        clearTimeout(timer);
        resolve();
      },
      onError: (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    };
    try {
      mutate(done);
    } catch (error) {
      done.onError(error);
    }
  });
