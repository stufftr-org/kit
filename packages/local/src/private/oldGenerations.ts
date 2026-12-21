/**
 * Which events of an older generation of a group space still count (#719). Someone removed keeps
 * the old generation's secret, so what is written with it after the change must be ignored:
 * - an event signed by a member's own key counts only if its author is a current member (when the
 *   key provider knows them; else as below);
 * - a kept value (signed with the generation's shared `kept` key, so its author doesn't show), or
 *   any event when the members aren't known, counts only if dated before the generation was
 *   replaced: an offline member's write from before the change is kept.
 */

import type { SignedEvent } from '@stufftr/signer';
import type { KeyRing } from './keys';

/** Whether an event is a kept value (`["l", "kept", "stufftr.type"]`) */
const isKeptValue = (event: SignedEvent): boolean =>
  event.tags.some((tag) => tag[0] === 'l' && tag[1] === 'kept' && tag[2] === 'stufftr.type');

/** When a generation was replaced: the first secret of a newer one; undefined while current */
export function replacedAt(ring: KeyRing, generation: number): number | undefined {
  const later = ring.filter((secret) => secret.generation > generation);
  return later.length > 0 ? Math.min(...later.map((secret) => secret.createdAt)) : undefined;
}

/** Whether an event read from `generation` counts (see above) */
export function countsInGeneration(
  event: SignedEvent,
  generation: number,
  ring: KeyRing,
  members: readonly string[] | undefined
): boolean {
  const replaced = replacedAt(ring, generation);
  if (replaced === undefined) return true;
  if (!isKeptValue(event) && members) return members.includes(event.pubkey);
  return event.created_at < replaced;
}
