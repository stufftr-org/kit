/**
 * @stufftr/render - `extends` in a composer (#697): where each element comes from
 * (`elementOrigins`). The child written as only its changes over its parents (`ownChanges`) and
 * the warnings for its id lists (`inheritWarnings`) are `@stufftr/manifest/envelopeMerge`'s, next
 * to the merge whose rules they follow; they are exported here too.
 */

import { sameValue } from '@stufftr/core/helpers/json';
import type { Spec } from '@stufftr/manifest/envelope';

export { sameValue } from '@stufftr/core/helpers/json';
export {
  type InheritWarning,
  inheritWarnings,
  ownChanges,
} from '@stufftr/manifest/envelopeMerge';

export interface ElementOrigin {
  /** From the parents, unchanged */
  inherited: Set<string>;
  /** From the parents, changed by the child */
  changed: Set<string>;
  /** The child's own */
  added: Set<string>;
}

/** Where each element of the edited spec comes from */
export function elementOrigins(parent: Spec | undefined, edited: Spec): ElementOrigin {
  const origin: ElementOrigin = { inherited: new Set(), changed: new Set(), added: new Set() };
  for (const [id, element] of Object.entries(edited.elements)) {
    const before = parent?.elements[id];
    if (!before) origin.added.add(id);
    else if (sameValue(before, element)) origin.inherited.add(id);
    else origin.changed.add(id);
  }
  return origin;
}
