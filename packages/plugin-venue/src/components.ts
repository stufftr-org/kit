/**
 * @stufftr/plugin-venue/components - `StrPlaceDetail` for dashboards and maps, registered as a
 * stub: its element (`/web`) loads when one is placed.
 */

import { registerComponent, strictInput } from '@stufftr/plugins/components';
import { text, texts } from '@stufftr/plugins/contractSchemas';

registerComponent({
  id: 'str-place-detail',
  tagName: 'str-place-detail',
  load: () => import('./web/placeDetail'),
  input: strictInput({
    ids: {
      ...texts,
      description: "The place's ids (osm:node:1, gplace:…), e.g. a map's `links` output",
    },
    address: { ...text, description: 'Its wiki page, when known' },
    postType: {
      ...text,
      description: "The entity type of a place without a page: its manifest's id or address",
    },
    relays: texts,
  }),
  viewOnly: true,
});
