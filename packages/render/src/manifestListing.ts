/**
 * @stufftr/render/manifestListing - How a list shows published manifests (Q40.5 on #560): a post
 * type for their kind-30078 events that draws each compactly, its name, description and version
 * from the manifest's JSON (the author is the card's). A feed shows them with it
 * (`manifestRef: MANIFEST_LISTING_ID`, `MANIFEST_LIST_FILTER`); registered on the page by
 * `registerManifestListing`, so no app has to.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { registerManifestAt } from '@stufftr/manifest/lookup';
import { NIP78_KIND, TYPE_LABEL_NAMESPACE } from '@stufftr/manifest/nip78';

/** The listing's id, as a feed's `manifestRef` names it */
export const MANIFEST_LISTING_ID = 'stufftr-manifest-listing';

/** A field of the listing: text read from the manifest's JSON at `path` */
const shown = (label: string, path: string) => ({
  type: 'StrText',
  props: {
    label,
    schema: { type: 'string' },
    mapTo: [{ kind: NIP78_KIND, target: 'content', path }],
  },
  children: [],
});

/** The listing: a manifest's name, description and version */
export const MANIFEST_LISTING: Envelope = {
  id: MANIFEST_LISTING_ID,
  version: '0.1.0',
  metadata: {
    name: 'Post type or page',
    description: 'A published manifest as a list shows it: its name, description and version',
  },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: { output: { events: [{ kind: NIP78_KIND }] } },
            children: ['name', 'description', 'version'],
          },
          name: shown('Name', 'metadata.name'),
          description: shown('Description', 'metadata.description'),
          version: shown('Version', 'version'),
        },
      },
    },
  ],
} as unknown as Envelope;

/** Published post types and pages (their type labels, `typeLabelTags`): a feed's `tagFilters` */
export const MANIFEST_LIST_FILTER: Record<string, string[]> = {
  '#L': [TYPE_LABEL_NAMESPACE],
  '#l': ['manifest', 'dashboard'],
};

/** Registers the listing on the page under `MANIFEST_LISTING_ID`; returns how to remove it */
export const registerManifestListing = (): (() => void) =>
  registerManifestAt(MANIFEST_LISTING_ID, MANIFEST_LISTING);
