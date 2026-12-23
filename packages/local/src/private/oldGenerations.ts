/**
 * Which events of an older generation of a group space still count (#719). Someone removed keeps
 * the old generation's secret, so what is written with it after the change must be ignored:
 * - an event signed by a member's own key counts only if its author is a current member (when the
 *   key provider knows them; else as below);
 * - a kept value (signed with the generation's shared `kept` key, so its author doesn't show), or
 *   any event when the members aren't known, counts only if dated before the generation was
 *   replaced: an offline member's write from before the change is kept;
 * - a kept value the current generation holds already: older generations' copies of it never
 *   count, whatever their date (`withoutReplacedKept`): a date is the writer's to choose
 *   (review 6472229869). One nobody has moved yet can still be forged with the old secret until a
 *   member's app moves it.
 */

import type { SignedEvent } from '@stufftr/signer';
import { versionKey } from '../memoryStore';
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

/**
 * The events of every generation that count together: a kept value the current generation holds
 * leaves out older generations' copies of it (see above)
 */
export function withoutReplacedKept(
  generations: readonly { generation: number; events: readonly SignedEvent[] }[],
  ring: KeyRing
): SignedEvent[] {
  const current = generations.filter(
    ({ generation }) => replacedAt(ring, generation) === undefined
  );
  const held = new Set(
    current.flatMap(({ events }) => events.filter(isKeptValue).map((event) => versionKey(event)))
  );
  return generations.flatMap(({ generation, events }) =>
    replacedAt(ring, generation) === undefined
      ? events
      : events.filter((event) => !(isKeptValue(event) && held.has(versionKey(event))))
  );
}
