/**
 * The general review (`review-v1`, #1137): stars, a text and photos about anything, as the review
 * other apps read (kind 34259). A review of one sort of thing `extends` it, and adds its mark (`m`),
 * its fields and, for a thing with an address or an id, its own `dTagTemplate`.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from '@stufftr/manifest/envelope';

export const REVIEW_ENVELOPE: Envelope = {
  $schema: ENVELOPE_SCHEMA_ID,
  id: 'review-v1',
  version: '1.0.0',
  metadata: {
    name: 'Review',
    description:
      'Stars, a text and photos about anything. A review of one sort of thing extends it',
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
              title: 'Review',
              preview: ['photos', 'title', 'rating', 'review'],
              dTagTemplate: {
                pattern: '${title}-(review)',
                mode: 'raw',
              },
              alt: {
                pattern: 'Review: ${title}, ${rating}',
                mode: 'text',
              },
            },
            children: ['title', 'rating', 'review', 'photos'],
          },
          title: {
            type: 'StrText',
            props: {
              label: 'What you review',
              type: 'string',
              required: true,
              mapTo: [
                {
                  kind: 34259,
                  target: 'tag',
                  tagName: 'title',
                },
              ],
            },
            children: [],
          },
          rating: {
            type: 'StrStars',
            props: {
              label: 'Rating',
              type: 'number',
              schema: {
                minimum: 1,
                maximum: 5,
              },
              required: true,
              mapTo: [
                {
                  kind: 34259,
                  target: 'tag',
                  tagName: 's',
                  scale: 'stars',
                },
                {
                  kind: 34259,
                  target: 'tag',
                  tagName: 'rating',
                  scale: 'fraction',
                },
              ],
            },
            children: [],
          },
          review: {
            type: 'StrMarkdown',
            props: {
              label: 'Review',
              schema: {
                type: 'string',
                maxLength: 5000,
              },
              mapTo: [
                {
                  kind: 34259,
                  target: 'content',
                },
              ],
            },
            children: [],
          },
          photos: {
            type: 'StrMedia',
            props: {
              label: 'Photos',
              type: 'string[]',
              schema: {
                maxItems: 6,
              },
              accept: ['image/*'],
              mapTo: [
                {
                  kind: 34259,
                  target: 'tag',
                  tagName: 'imeta',
                },
              ],
              attachTo: 'review',
            },
            children: [],
          },
        },
      },
    },
  ],
};
