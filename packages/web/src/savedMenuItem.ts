/** "Save for me" in posts' "⋯" menus, while the page has the user's own space (#943) */

import { onSpacesChange, ownSpace } from '@stufftr/local/private';
import { registerAction } from '@stufftr/plugins/actions';

// Module state: how to take the item off the menus again
let unregister: (() => void) | undefined;

const follow = (): void => {
  if (!ownSpace()) {
    unregister?.();
    unregister = undefined;
    return;
  }
  unregister ??= registerAction({
    place: 'event-menu',
    id: 'saved',
    label: 'Save for me…',
    tagName: 'str-saved-post',
    load: () => import('@stufftr/local/web/saved-post'),
    needsEvent: true,
  });
};

onSpacesChange(follow);
follow();
