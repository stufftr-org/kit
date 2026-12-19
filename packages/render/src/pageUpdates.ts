/**
 * @stufftr/render/pageUpdates - A post's page with its update comments applied (#698), apart from
 * the page loader so a card can apply them without loading json-render
 */

import { applyUpdateCommentsToEvent } from '@stufftr/manifest/eventUpdates';
import type { SignedEvent } from '@stufftr/signer';
import { postView } from './postAt';
import type { PostPage } from './postPage';

/** Who the update comments are from and which suggestions the viewer applies */
export interface PageUpdates {
  /** Replies of the event, its update comments among them */
  interactionEvents?: readonly SignedEvent[];
  /** Editors besides the author and the people the event names as organizers */
  trustedEditors?: readonly string[];
  /** Others' suggested changes shown applied (update comment ids) */
  accepted?: ReadonlySet<string>;
}

/**
 * A post's page with its update comments applied (#698): its editors', and the suggestions the
 * viewer accepted; the shown event and its values as changed. A page whose values weren't read
 * from the event (given, a reader's) keeps them.
 */
export function withUpdateComments(page: PostPage, updates: PageUpdates): PostPage {
  if (!updates.interactionEvents?.length || !page.post) return page;
  const shown = applyUpdateCommentsToEvent(
    page.shown,
    page.post,
    updates.interactionEvents as SignedEvent[],
    updates.trustedEditors,
    updates.accepted
  ) as SignedEvent;
  if (shown === page.shown) return page;
  const view = page.read ? postView(page.events, page.post, { shown }) : undefined;
  return { ...page, shown, view: view ?? page.view };
}
