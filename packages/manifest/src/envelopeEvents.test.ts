import { describe, expect, it } from 'vitest';
import { coordinateEvents } from './coordinator';
import { loadEnvelope } from './envelopeLoader';
import { gigManifest, reviewManifest } from './formatExamples';
import { loadManifest } from './loader';
import type { FormData, NostrPostManifest } from './types';

/**
 * #695: a post type in the new format publishes the same events as the same post type in format 2
 * did. Each example of #691 is written once more in format 2, by hand, and both go through the
 * same coordinator with the same values.
 */

const review2 = {
  format: 2,
  id: 'venue-review',
  version: '0.1.0',
  metadata: { name: 'Venue review', description: 'A review of a venue: rating and text.' },
  fields: [
    {
      id: 'venue',
      uiPlugin: 'venue',
      required: true,
      metadata: { label: 'Venue' },
      input: { value: { schema: { type: 'array', maxItems: 1 } } },
      mapTo: [{ kind: 30078, target: 'tag', tagName: 'a' }],
    },
    {
      id: 'rating',
      uiPlugin: 'stars',
      required: true,
      metadata: { label: 'Rating' },
      input: { value: { schema: { type: 'number', minimum: 1, maximum: 5 } } },
      mapTo: [{ kind: 30078, target: 'content', path: 'rating' }],
    },
    {
      id: 'text',
      uiPlugin: 'markdown',
      metadata: { label: 'Review' },
      input: { value: { schema: { type: 'string', maxLength: 2000 } } },
      mapTo: [{ kind: 30078, target: 'content', path: 'text' }],
      rules: [
        {
          id: 'lowRatingNeedsText',
          check: { or: [{ '>': [{ var: 'rating' }, 2] }, { '!!': { var: 'text' } }] },
          metadata: { message: 'Say why, for a low rating' },
        },
      ],
    },
  ],
};

const gig2 = {
  format: 2,
  id: 'gig',
  version: '0.1.0',
  metadata: { name: 'Gig', description: 'A concert: line-up and price.' },
  fields: [
    {
      id: 'lineup',
      type: 'object[]',
      uiPlugin: 'group',
      metadata: { label: 'Line-up' },
      input: {
        value: { schema: { type: 'array', maxItems: 30 } },
        fields: [
          {
            id: 'band',
            uiPlugin: 'entity',
            metadata: { label: 'Band' },
            input: { value: { schema: { type: 'array', maxItems: 1 } } },
            mapTo: [{ kind: 31923, target: 'tag', tagName: 'a' }],
          },
          {
            id: 'time',
            uiPlugin: 'text',
            metadata: { label: 'Time' },
            input: { value: { schema: { type: 'string', pattern: '^\\d{2}:\\d{2}$' } } },
          },
        ],
      },
      mapTo: [{ kind: 31923, target: 'table' }],
    },
    {
      id: 'price',
      type: 'number',
      uiPlugin: 'number',
      metadata: { label: 'Price' },
      input: { value: { schema: { minimum: 0 } } },
      mapTo: [{ kind: 31923, target: 'tag', tagName: 'price' }],
    },
    {
      id: 'currency',
      type: 'enum',
      uiPlugin: 'select',
      metadata: { label: 'Currency' },
      input: {
        options: [
          { value: 'CZK', label: 'CZK' },
          { value: 'EUR', label: 'EUR' },
          { value: 'sats', label: 'sats' },
        ],
      },
      mapTo: [{ kind: 31923, target: 'tag', tagName: 'currency' }],
    },
  ],
};

const config = { pubkey: 'a'.repeat(64), createdAt: 1_766_000_000, dTag: 'one' };
const venue = `30818:${'b'.repeat(64)}:the-garage`;
const band = `30818:${'c'.repeat(64)}:the-band`;

function eventsOf(manifest: NostrPostManifest | undefined, values: FormData) {
  if (!manifest) throw new Error('not loaded');
  const result = coordinateEvents(manifest, values, config);
  if (!result.success) throw new Error(result.error.map((e) => e.message).join(', '));
  expect(result.data.events.length).toBeGreaterThan(0);
  expect(result.data.events[0]?.tags.length).toBeGreaterThan(1);
  return result.data.events;
}

const fromFormat2 = (raw: object) => loadManifest(JSON.parse(JSON.stringify(raw))).manifest;
const fromEnvelope = (raw: object) => loadEnvelope(JSON.parse(JSON.stringify(raw))).post;

describe('the same events as format 2', () => {
  it.each([
    ['a full review', { venue: [venue], rating: 4, text: 'Good sound, cheap beer.' }],
    ['a review without text', { venue: [venue], rating: 5 }],
  ])('review: %s', (_name, values) => {
    expect(eventsOf(fromEnvelope(reviewManifest), values)).toEqual(
      eventsOf(fromFormat2(review2), values)
    );
  });

  it.each([
    [
      'two bands and a price',
      {
        lineup: [
          { band: [band], time: '20:00' },
          { band: [`30818:${'d'.repeat(64)}:other`], time: '21:30' },
        ],
        price: 250,
        currency: 'CZK',
      },
    ],
    ['no price', { lineup: [{ band: [band], time: '20:00' }] }],
  ])('gig: %s', (_name, values) => {
    expect(eventsOf(fromEnvelope(gigManifest), values)).toEqual(
      eventsOf(fromFormat2(gig2), values)
    );
  });

  it('has the same rules, post-wide (#694: also when the field showing one is empty)', () => {
    const post = fromEnvelope(reviewManifest);
    const old = fromFormat2(review2);
    expect(post?.rules?.map(({ id, check }) => ({ id, check }))).toEqual(
      old?.rules?.map(({ id, check }) => ({ id, check }))
    );
    expect(post?.rules?.every((rule) => rule.field === undefined)).toBe(true);
  });
});
