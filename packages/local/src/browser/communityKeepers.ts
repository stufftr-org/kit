/**
 * Registers the page's group spaces as keepers (#713): a value a page keeps in
 * `space:community` goes to the space the host names (`/host/space`, `space:community:<id>`), one
 * row per page and pointer that every member reads (`communityKeeper`). A space opened without
 * its keys (`Space.keys`), or that the user can only read, keeps nothing.
 */

import { registerKeeper } from '../keep';
import { communityTarget } from '../keepConsent';
import { communityKeeper, spaceKeySigner } from '../private/communityKeeper';
import type { SpaceKeyProvider } from '../private/keys';
import { onSpacesChange, type Space, spaces } from '../private/spaces';

/**
 * Keeps values of the community `space` in it, as `space:community:<space id>`, named by its
 * `name` when the user is asked; returns the function that takes it out again
 */
export const registerCommunityKeeper = (
  space: Pick<Space, 'id' | 'name' | 'store'> & { keys: SpaceKeyProvider }
): (() => void) =>
  registerKeeper(
    communityTarget(space.id),
    communityKeeper({ store: space.store, sign: spaceKeySigner(space.keys), group: space.name })
  );

// Module state: the spaces registered, while following the page's spaces
const registered = new Map<string, { space: Space; stop: () => void }>();
let following = false;

const update = (): void => {
  const writable = spaces().filter((space) => space.keys && !space.readonly);
  for (const [id, entry] of registered) {
    if (writable.includes(entry.space)) continue;
    entry.stop();
    registered.delete(id);
  }
  for (const space of writable) {
    if (registered.get(space.id)?.space === space || !space.keys) continue;
    registered.get(space.id)?.stop();
    registered.set(space.id, {
      space,
      stop: registerCommunityKeeper({ ...space, keys: space.keys }),
    });
  }
};

/**
 * Keeps community values in every group space the page opens with its keys (`addSpace`; `@stufftr/
 * chat`'s `groupSpace`), as they come and go. Once per page: later calls do nothing
 */
export function ensureCommunityKeepers(): void {
  if (following) return;
  following = true;
  onSpacesChange(update);
  update();
}
