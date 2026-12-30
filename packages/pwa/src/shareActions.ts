/**
 * Registry of actions that can handle a share from another app (#563).
 * Framework-free: `/web`'s `<str-share-chooser>` auto-runs when 1 matches, or asks the user
 * when several match (with the last-used choice first).
 */

import type { BoxSearch, SearchResult } from '@stufftr/ui';
import { isEmptyShare, type SharedPayload } from './share';

export interface ShareAction {
  id: string;
  label: string;
  description?: string;
  /** Whether this action can handle `payload` (default: any non-empty share) */
  accepts?: (payload: SharedPayload) => boolean;
  /**
   * It goes to one of several, e.g. a chat: the chooser has one search field for all such actions,
   * and `run` gets what the user picked in it
   */
  search?: Omit<BoxSearch, 'id'>;
  run: (payload: SharedPayload, found?: SearchResult) => void | Promise<void>;
}

const registry = new Map<string, ShareAction>();

/** Registers a share action; returns a function that removes it */
export function registerShareAction(action: ShareAction): () => void {
  registry.set(action.id, action);
  return () => {
    if (registry.get(action.id) === action) registry.delete(action.id);
  };
}

/** Matching share actions for `payload`, with `lastUsedId` first when present */
export function shareActionsFor(payload: SharedPayload, lastUsedId?: string): ShareAction[] {
  if (isEmptyShare(payload)) return [];
  const matches = [...registry.values()].filter((action) =>
    action.accepts ? action.accepts(payload) : true
  );
  if (!lastUsedId) return matches;
  return matches.sort((a, b) => Number(b.id === lastUsedId) - Number(a.id === lastUsedId));
}

/** Clears registered share actions (for tests) */
export function clearShareActions(): void {
  registry.clear();
}
