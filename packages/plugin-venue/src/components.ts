/**
 * @stufftr/plugin-venue/components - `StrPlaceDetail` for dashboards and maps, registered as a
 * stub: its element (`/web`) loads when one is placed. Also how place reviews of other apps (kind
 * 30360) are shown wherever posts are.
 */

import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { text, texts } from '@stufftr/plugins/contractSchemas';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
import { registerKindReader } from '@stufftr/plugins/kindReaders';
import { PLACE_REVIEW_ENVELOPE, placeReviewPublisher, placeReviewReader } from './placeReviewType';

registerKindPostType(PLACE_REVIEW_ENVELOPE);
registerKindReader(placeReviewReader);
registerKindPublisher(placeReviewPublisher);

registerComponent({
  id: 'str-place-detail',
  tagName: 'str-place-detail',
  load: () => import('./web/placeDetail'),
  input: strictInput(
    {
      ids: {
        ...texts,
        description: "The place's ids (osm:node:1, gplace:…), e.g. a map's `links` output",
      },
      address: { ...text, description: 'Its wiki page, when known' },
      postType: {
        ...text,
        description: "The entity type of a place without a page: its manifest's id or address",
      },
      relays: { ...texts, description: 'Relay URLs it reads the page and posts from' },
    },
    { description: "A place's card: its wiki page, or what is known of it, and the posts about it" }
  ),
  viewOnly: true,
});
