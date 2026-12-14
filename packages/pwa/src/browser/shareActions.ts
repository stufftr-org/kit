/**
 * Browser-side share action routing (#563): remembers the last-used action in `localStorage`,
 * listens for incoming shares (`onShare`), auto-runs when one matches, or calls `onChoose`
 * when several match. No Lit or DOM: `/web`'s `<str-share-chooser>` and React apps build on it.
 */

import type { SharedPayload } from '../share';
import { type ShareAction, shareActionsFor } from '../shareActions';
import { onShare } from './shares';

const LAST_ACTION_KEY = 'stufftr:last-share-action';

export const lastShareActionId = (): string | undefined => {
  try {
    return localStorage.getItem(LAST_ACTION_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

export const rememberShareAction = (id: string): void => {
  try {
    localStorage.setItem(LAST_ACTION_KEY, id);
  } catch {
    // Storage may be unavailable in private browsing
  }
};

/** Runs `action` with `payload` and remembers it as the last-used share action */
export function runShareAction(action: ShareAction, payload: SharedPayload): void | Promise<void> {
  rememberShareAction(action.id);
  return action.run(payload);
}

/**
 * Listens for incoming shares: auto-runs when 1 registered action matches; calls `onChoose`
 * when several match (ordered with the last-used choice first). Returns the stop function.
 */
export function followShareActions(
  onChoose: (payload: SharedPayload, actions: readonly ShareAction[]) => void
): () => void {
  return onShare((payload) => {
    const matches = shareActionsFor(payload, lastShareActionId());
    if (matches.length === 0) return;
    if (matches.length === 1) {
      const only = matches[0];
      if (only) void runShareAction(only, payload);
      return;
    }
    onChoose(payload, matches);
  });
}
