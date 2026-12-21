/**
 * @stufftr/plugin-media - The photos and videos post type (`media-post-v1`): a NIP-68 picture
 * (kind 20) or a NIP-71 video (kind 21, or 22 for a short portrait one), its format chosen by the
 * files picked. Post types of photos and videos of something `extends` it and add their link (an
 * event's `a` tag, a venue) and their own wording.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';

export const MEDIA_POST_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'media-post-v1',
  version: '1.0.0',
  metadata: {
    name: 'Photos and videos',
    description:
      'Photos (NIP-68, kind 20) or a video (NIP-71, kind 21, or 22 for a short portrait one), its kind chosen by the files picked',
    tags: ['photo', 'video', 'nip68', 'nip71'],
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
              alt: {
                // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
                pattern: 'Photos and videos: ${title}; Caption: ${caption}; Tags: ${tags}',
                mode: 'text',
              },
              publishFormats: [
                {
                  id: 'picture',
                  label: 'Photos',
                  description: 'A photo post (NIP-68, kind 20), shown by Nostr photo apps',
                  kinds: [20],
                  default: true,
                  userSelectable: true,
                  select: {
                    field: 'media',
                    media: 'image',
                  },
                },
                {
                  id: 'video',
                  label: 'Video',
                  description: 'A video post (NIP-71, kind 21), shown by Nostr video apps',
                  kinds: [21],
                  userSelectable: true,
                  select: {
                    field: 'media',
                    media: 'video',
                  },
                },
                {
                  id: 'short-video',
                  label: 'Short video',
                  description: 'A short portrait video (NIP-71, kind 22), like a story or reel',
                  kinds: [22],
                  userSelectable: true,
                  select: {
                    field: 'media',
                    media: 'video',
                    portrait: true,
                  },
                },
              ],
            },
            children: ['media', 'title', 'caption', 'tags'],
          },
          media: {
            type: 'StrMedia',
            props: {
              label: 'Photos or video',
              description: 'Photos, or a video',
              type: 'string[]',
              schema: {
                maxItems: 10,
              },
              required: true,
              mapTo: [
                {
                  kind: 20,
                  target: 'tag',
                  tagName: 'imeta',
                },
                {
                  kind: 21,
                  target: 'tag',
                  tagName: 'imeta',
                },
                {
                  kind: 22,
                  target: 'tag',
                  tagName: 'imeta',
                },
              ],
              accept: ['image/*', 'video/*'],
              maxSize: 104857600,
              alt: true,
              allowUrl: false,
            },
            children: [],
          },

          title: {
            type: 'StrText',
            props: {
              label: 'Title',
              type: 'string',
              mapTo: [
                {
                  kind: 20,
                  target: 'tag',
                  tagName: 'title',
                },
                {
                  kind: 21,
                  target: 'tag',
                  tagName: 'title',
                },
                {
                  kind: 22,
                  target: 'tag',
                  tagName: 'title',
                },
              ],
            },
            children: [],
          },

          caption: {
            type: 'StrTextarea',
            props: {
              label: 'Caption',
              type: 'string',
              mapTo: [
                {
                  kind: 20,
                  target: 'content',
                },
                {
                  kind: 21,
                  target: 'content',
                },
                {
                  kind: 22,
                  target: 'content',
                },
              ],
            },
            children: [],
          },

          tags: {
            type: 'StrHashtag',
            props: {
              label: 'Tags',
              type: 'string[]',
              mapTo: [
                {
                  kind: 20,
                  target: 'tag',
                  tagName: 't',
                },
                {
                  kind: 21,
                  target: 'tag',
                  tagName: 't',
                },
                {
                  kind: 22,
                  target: 'tag',
                  tagName: 't',
                },
              ],
            },
            children: [],
          },
        },
      },
    },
  ],
};
