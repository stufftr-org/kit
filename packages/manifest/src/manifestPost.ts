/**
 * @stufftr/manifest/manifestPost - The manifest of manifests: the post type a manifest's own event
 * is shown with, in a feed, a preview or a chat, by its name and description. Writing one has a
 * form of its own (`@stufftr/render/manifestForm`), made from the envelope's schema.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from './envelope';
import { registerEnvelope } from './envelopeRegistry';
import { NIP78_KIND } from './nip78';

const from = (path: string) => [{ kind: NIP78_KIND, target: 'content', path }];

export const MANIFEST_POST: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'manifest-of-manifests',
  version: '1.0.0',
  metadata: { name: 'Manifest', description: 'A manifest by its name and description' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: { preview: ['name', 'description', 'tags'], linkManifest: false },
            children: ['name', 'description', 'tags'],
          },
          name: {
            type: 'StrText',
            props: { label: 'Name', type: 'string', mapTo: from('metadata.name') },
            children: [],
          },
          description: {
            type: 'StrTextarea',
            props: { label: 'Description', type: 'string', mapTo: from('metadata.description') },
            children: [],
          },
          tags: {
            type: 'StrHashtag',
            props: { label: 'Topics', type: 'string[]', mapTo: from('metadata.tags') },
            children: [],
          },
        },
      },
    },
  ],
};

registerEnvelope(MANIFEST_POST);
