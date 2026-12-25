/**
 * Which step sync's connect waits on, so "Connecting…" can say it (#517): a request to the
 * user's signer (each may wait for the user to approve it there), else evolustr's own step
 * (`onProgress`: relays, the database).
 */

import type { CapableSigner, ProgressStep } from '@evolustr/client';
import type { Signer } from '@evolustr/core';

/** A request to the signer, or one of evolustr's steps */
export type ConnectStep =
  'publicKey' | 'signerInfo' | 'signerKey' | 'signature' | 'encryption' | 'passkey' | ProgressStep;

export interface StepTracker {
  /** The step connect waits on now: the latest signer request still open, else evolustr's step */
  current: () => ConnectStep | undefined;
  /** Calls `listener` each time the step changes */
  subscribe: (listener: (step: ConnectStep | undefined) => void) => () => void;
  /** Marks `step` as waiting until `promise` settles */
  track: <T>(step: ConnectStep, promise: Promise<T>) => Promise<T>;
  /** evolustr's `onProgress` */
  onProgress: (step: ProgressStep) => void;
}

export function stepTracker(): StepTracker {
  const open: ConnectStep[] = [];
  let progress: ProgressStep | undefined;
  const listeners = new Set<(step: ConnectStep | undefined) => void>();
  const current = () => open.at(-1) ?? progress;
  const changed = () => {
    for (const listener of listeners) listener(current());
  };
  return {
    current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    track: (step, promise) => {
      open.push(step);
      changed();
      const done = () => {
        const at = open.lastIndexOf(step);
        if (at >= 0) open.splice(at, 1);
        changed();
      };
      promise.then(done, done);
      return promise;
    },
    onProgress: (step) => {
      progress = step;
      changed();
    },
  };
}

const SIGNER_STEPS: Record<keyof Signer, ConnectStep> = {
  getPublicKey: 'publicKey',
  signEvent: 'signature',
  nip44Encrypt: 'encryption',
  nip44Decrypt: 'encryption',
};

const CAPABLE_STEPS: Record<keyof CapableSigner, ConnectStep> = {
  capabilities: 'signerInfo',
  getWrapKey: 'signerKey',
  getPreviousWrapKey: 'signerKey',
  enrollPasskey: 'passkey',
};

/** `target` whose methods named in `steps` report their request to `tracker` while open */
function tracked<T extends object>(
  target: T,
  steps: Partial<Record<PropertyKey, ConnectStep>>,
  tracker: StepTracker
): T {
  return new Proxy(target, {
    get(on, key) {
      const value = (on as Record<PropertyKey, unknown>)[key];
      if (typeof value !== 'function') return value;
      const step = steps[key];
      if (!step) return value.bind(on);
      return (...args: unknown[]) => tracker.track(step, Promise.resolve(value.apply(on, args)));
    },
  });
}

export const trackedSigner = (signer: Signer, tracker: StepTracker): Signer =>
  tracked(signer, SIGNER_STEPS, tracker);

export const trackedCapable = <T extends CapableSigner>(
  capable: T | undefined,
  tracker: StepTracker
): T | undefined => (capable ? tracked(capable, CAPABLE_STEPS, tracker) : undefined);
