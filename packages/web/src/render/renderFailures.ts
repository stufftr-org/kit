/**
 * The actions of a drawn page that failed, one message each: an action run again starts without
 * its last failure (#705). A failure its own post already says (`toldByPost`) isn't said twice.
 */

import type { RenderMessages } from './renderMessages';

/** The latest failure of each action (by the element that ran it) */
export type Failures = ReadonlyMap<string, string>;

const told = new WeakSet<object>();

/** Marks an error the post showed as its status; still thrown, for the action's `onError` */
export function toldByPost(error: unknown): unknown {
  if (typeof error === 'object' && error !== null) told.add(error);
  return error;
}

export const withoutFailure = (failures: Failures, key: string): Failures =>
  failures.has(key) ? new Map([...failures].filter(([other]) => other !== key)) : failures;

/** With the failure of `key`, unless its post showed it */
export const withFailure = (
  failures: Failures,
  key: string,
  error: unknown,
  action: string,
  messages: Pick<RenderMessages, 'actionFailed'>
): Failures =>
  typeof error === 'object' && error !== null && told.has(error)
    ? failures
    : new Map([
        ...withoutFailure(failures, key),
        [
          key,
          messages.actionFailed(action, error instanceof Error ? error.message : String(error)),
        ],
      ]);
