/**
 * The offline cache's keep plan: which events it keeps, and in which category (the storage
 * budget, #455, counts and evicts per category). Pure functions over events.
 *
 * The cache keeps what the user reads anyway (no extra download); the plan only says which of
 * those events are worth keeping, so an app tells what matters to it (`kinds`).
 */

import { dTagOf } from '@stufftr/core/nostr/tags';
import type { SignedEvent } from '@stufftr/signer';

/** Why an event is kept */
export type KeepCategory = 'own' | 'referenced' | 'followed' | 'conversation' | 'seen';

export const KEEP_CATEGORIES: readonly KeepCategory[] = [
  'own',
  'referenced',
  'followed',
  'conversation',
  'seen',
];

/** Events the user's own events point to */
export interface References {
  /** Event ids (`e`, `E`, `q` tags) */
  ids: ReadonlySet<string>;
  /** Addresses `kind:pubkey:d` (`a`, `A` tags), e.g. a calendar event the user answered */
  addresses: ReadonlySet<string>;
}

export interface KeepPlan {
  /** The user: their events are kept */
  pubkey?: string;
  /**
   * Only these kinds are kept, e.g. a calendar app's events and answers; default all. The user's
   * profile, follow list and relay list are kept anyway: the cache and relay health need them.
   */
  kinds?: readonly number[];
  /** Keep what the user's own events point to (default true): an event they answered, a post they replied to */
  references?: boolean;
  /** Authors whose events are kept (default: the user's follow list, once cached) */
  follows?: readonly string[];
  /** Root event ids of open conversations: the root and every reply are kept */
  conversations?: readonly string[];
  /** Keep every other event read too (an offline reader); default false */
  seen?: boolean;
}

/** Kinds the cache keeps of the user whatever the plan's `kinds`: profile, follows, relay list */
export const ALWAYS_KEPT_KINDS: readonly number[] = [0, 3, 10002];

/** The address other events use for `event`: `kind:pubkey:d` (replaceable: empty `d`) */
export function addressOf(event: SignedEvent): string | undefined {
  const replaceable =
    event.kind === 0 || event.kind === 3 || (event.kind >= 10000 && event.kind < 20000);
  const addressable = event.kind >= 30000 && event.kind < 40000;
  if (!replaceable && !addressable) return undefined;
  const d = addressable ? (dTagOf(event) ?? '') : '';
  return `${event.kind}:${event.pubkey}:${d}`;
}

/** What `event` points to: event ids and addresses */
export function referencesIn(event: SignedEvent): { ids: string[]; addresses: string[] } {
  const values = (names: string[]) =>
    event.tags.filter((t) => names.includes(t[0] ?? '') && t[1]).map((t) => t[1] as string);
  return { ids: values(['e', 'E', 'q']), addresses: values(['a', 'A']) };
}

const isReferenced = (event: SignedEvent, refs: References): boolean => {
  if (refs.ids.has(event.id)) return true;
  const address = addressOf(event);
  return address !== undefined && refs.addresses.has(address);
};

const inConversation = (event: SignedEvent, open: readonly string[]): boolean =>
  open.includes(event.id) || referencesIn(event).ids.some((id) => open.includes(id));

/**
 * The category to keep `event` in under `plan`, or undefined to not keep it. `refs`: what the
 * user's own events point to (the cache collects it from the own events it holds).
 */
export function keepCategory(
  event: SignedEvent,
  plan: KeepPlan,
  refs?: References
): KeepCategory | undefined {
  const own = !!plan.pubkey && event.pubkey === plan.pubkey;
  const wanted = !plan.kinds || plan.kinds.includes(event.kind);
  if (own && (wanted || ALWAYS_KEPT_KINDS.includes(event.kind))) return 'own';
  if (!wanted) return undefined;
  if (plan.references !== false && refs && isReferenced(event, refs)) return 'referenced';
  if (plan.follows?.includes(event.pubkey)) return 'followed';
  if (inConversation(event, plan.conversations ?? [])) return 'conversation';
  return plan.seen ? 'seen' : undefined;
}

/** The pubkeys a follow list (kind 3) names */
export const followsIn = (followList: SignedEvent): string[] =>
  followList.tags.filter((t) => t[0] === 'p' && t[1]).map((t) => t[1] as string);
