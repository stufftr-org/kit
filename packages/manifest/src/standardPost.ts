/**
 * @stufftr/manifest/standardPost - The standard kind 1 post type: text, media attachments,
 * @mentions and hashtags, as regular notes and comments are written. Apps and components fall
 * back to it when no post type is given. `STANDARD_KIND1_POST_ENVELOPE` is the manifest;
 * `STANDARD_KIND1_POST_MANIFEST` its post, as headless code reads it.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from './envelope';
import { builtInPost } from './envelopeLoader';
import type { NostrPostManifest } from './types';

export const STANDARD_KIND1_POST_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'kind1-standard-post',
  version: '1.0.0',
  metadata: {
    name: 'Standard Kind 1 Post',
    description:
      'Standard kind 1 post/comment with text, media attachments, @mentions and hashtags.',
    tags: ['kind1', 'standard', 'comment', 'reply'],
  },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: {
            type: 'StrPost',
            props: {
              publishFormats: [
                {
                  id: 'kind1',
                  label: 'Kind 1',
                  kinds: [1],
                  default: true,
                  userSelectable: true,
                },
              ],
              linkManifest: false,
            },
            children: ['content', 'media', 'refsDisclosure', 'mentions', 'tagsDisclosure'],
          },
          content: {
            type: 'StrTextarea',
            props: {
              label: 'Post',
              placeholder: 'Write something...',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 1,
                  target: 'content',
                },
              ],
            },
            children: [],
          },
          media: {
            type: 'StrMedia',
            props: {
              label: 'Media',
              type: 'string[]',
              schema: {
                maxItems: 4,
              },
              mapTo: [
                {
                  kind: 1,
                  target: 'tag',
                  tagName: 'r',
                },
              ],
              attachTo: 'content',
              accept: ['image/*', 'video/*'],
            },
            children: [],
          },
          refs: {
            type: 'StrReference',
            props: {
              label: 'Links',
              type: 'string[]',
              mapTo: [
                {
                  kind: 1,
                  target: 'tag',
                  tagName: 'r',
                },
              ],
              attachTo: 'content',
            },
            children: [],
            visible: {
              $state: '/host/mode',
              neq: 'view',
            },
          },
          refsDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Links' },
            children: ['refs'],
            visible: {
              $state: '/host/mode',
              neq: 'view',
            },
          },
          mentions: {
            type: 'StrProfile',
            props: {
              label: 'Mentions',
              type: 'profile[]',
              mapTo: [
                {
                  kind: 1,
                  target: 'tag',
                  tagName: 'p',
                },
              ],
              attachTo: 'content',
            },
            children: [],
            visible: {
              $state: '/host/mode',
              neq: 'view',
            },
          },
          tags: {
            type: 'StrHashtag',
            props: {
              label: 'Tags',
              type: 'string[]',
              mapTo: [
                {
                  kind: 1,
                  target: 'tag',
                  tagName: 't',
                },
              ],
              attachTo: 'content',
            },
            children: [],
          },
          tagsDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Tags' },
            children: ['tags'],
          },
        },
      },
    },
  ],
};

export const STANDARD_KIND1_POST_MANIFEST: NostrPostManifest = builtInPost(
  STANDARD_KIND1_POST_ENVELOPE
);
