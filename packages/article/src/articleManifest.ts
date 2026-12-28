/**
 * @stufftr/article - NIP-23 article manifest (kind 30023)
 *
 * A long-form article as other long-form clients read it: `title`, `summary`, `image`,
 * `published_at` (the first publishing, kept by edits), `t` topics and the Markdown text as the
 * content. The d-tag is generated once and kept, so edits replace the article. The header image
 * comes under the title, then the summary and the text; topics and the date after them.
 * `ARTICLE_ENVELOPE` is the manifest; `ARTICLE_MANIFEST` its post, as headless code reads it.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';
import { builtInPost } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';

/** NIP-23 long-form content */
export const ARTICLE_KIND = 30023;

export const ARTICLE_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'article-v1',
  version: '1.0.0',
  metadata: {
    name: 'Article',
    description:
      'A long-form article (NIP-23, kind 30023): interviews, reports, essays, in Markdown, readable in other long-form clients',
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
              preview: ['image', 'title', 'summary', 'published'],
              alt: {
                pattern:
                  // biome-ignore lint/suspicious/noTemplateCurlyInString: the manifest's template syntax, as data
                  'Article: ${title}; Summary: ${summary}; Text: ${body}; Topics: ${tags}; Published: ${published}',
                mode: 'text',
              },
              publishFormats: [
                {
                  id: 'article',
                  label: 'Article',
                  description: 'A long-form article (NIP-23, kind 30023)',
                  kinds: [30023],
                  default: true,
                },
              ],
            },
            children: [
              'imageDisclosure',
              'summary',
              'body',
              'title',
              'tags',
              'publishedDisclosure',
            ],
          },
          title: {
            type: 'StrText',
            props: {
              label: 'Title',
              description: "The article's title",
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 30023,
                  target: 'tag',
                  tagName: 'title',
                },
              ],
            },
            children: [],
          },
          summary: {
            type: 'StrTextarea',
            props: {
              label: 'Summary',
              description: 'A few sentences about the article, shown in lists and link previews',
              type: 'string',
              mapTo: [
                {
                  kind: 30023,
                  target: 'tag',
                  tagName: 'summary',
                },
              ],
            },
            children: [],
          },
          image: {
            type: 'StrMedia',
            props: {
              label: 'Image',
              description: 'A header image',
              type: 'string[]',
              schema: {
                maxItems: 1,
              },
              mapTo: [
                {
                  kind: 30023,
                  target: 'tag',
                  tagName: 'image',
                },
              ],
              accept: ['image/*'],
            },
            children: [],
          },
          imageDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Image' },
            children: ['image'],
          },
          body: {
            type: 'StrMarkdown',
            props: {
              label: 'Text',
              description: 'The article, in Markdown: headings, lists, links, images, quotes',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 30023,
                  target: 'content',
                },
              ],
              minHeight: 320,
            },
            children: [],
          },
          tags: {
            type: 'StrHashtag',
            props: {
              label: 'Topics',
              description: 'Topics, so readers find the article',
              type: 'string[]',
              mapTo: [
                {
                  kind: 30023,
                  target: 'tag',
                  tagName: 't',
                },
              ],
              attachTo: 'body',
            },
            children: [],
          },
          published: {
            type: 'StrDate',
            props: {
              label: 'Published',
              description: 'When it was first published; empty: when you publish it. Edits keep it',
              type: 'date',
              mapTo: [
                {
                  kind: 30023,
                  target: 'tag',
                  tagName: 'published_at',
                },
              ],
              precision: 'time',
              defaultNow: true,
            },
            children: [],
          },
          publishedDisclosure: {
            type: 'StrDisclosure',
            props: { label: 'Published' },
            children: ['published'],
          },
        },
      },
    },
  ],
};

export const ARTICLE_MANIFEST: NostrPostManifest = builtInPost(ARTICLE_ENVELOPE);
