import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import { outputRefusal, postValues, standardsWarnings, valuesFromEvents } from './postPublish';

const post = loadEnvelope(JSON.parse(JSON.stringify(reviewManifest))).post as NostrPostManifest;
const venue = `30818:${'b'.repeat(64)}:the-garage`;

describe('a post’s values', () => {
  it('leaves out unset fields', () => {
    expect(postValues({ post: { venue: null, rating: 4, text: '' }, other: 1 })).toEqual({
      rating: 4,
      text: '',
    });
    expect(postValues({})).toEqual({});
  });

  it('reads them back from the events published with them (view, edit)', () => {
    const values = { venue: [venue], rating: 4, text: 'Good sound.' };
    const result = coordinateEvents(post, values, {
      pubkey: 'a'.repeat(64),
      createdAt: 1,
      dTag: 'one',
    });
    if (!result.success) throw new Error('not coordinated');
    const events = result.data.events.map((event, i) => ({ ...event, id: String(i), sig: '' }));
    expect(valuesFromEvents(post, events as never)).toEqual(values);
  });

  it('gives null for fields an event doesn’t have', () => {
    const event = {
      kind: 30078,
      content: '{"rating":5}',
      tags: [],
      created_at: 1,
      pubkey: 'a',
      id: '1',
      sig: '',
    };
    expect(valuesFromEvents(post, [event] as never)).toEqual({
      venue: null,
      rating: 5,
      text: null,
    });
  });
});

describe('the post’s output', () => {
  const bundle = {
    events: [
      {
        kind: 30078,
        tags: [
          ['d', 'x'],
          ['a', venue],
        ],
        content: '',
        created_at: 1,
        pubkey: 'a',
      },
    ],
  };

  it('lets through events it allows', () => {
    expect(
      outputRefusal(bundle as never, { events: [{ kind: 30078, requiredTags: ['d', 'a'] }] })
    ).toBeUndefined();
    expect(outputRefusal(bundle as never, undefined)).toBeUndefined();
  });

  it('refuses a kind or a missing tag', () => {
    expect(outputRefusal(bundle as never, { events: [{ kind: 1 }] })?.message).toContain('30078');
    expect(
      outputRefusal(bundle as never, { events: [{ kind: 30078, requiredTags: ['t'] }] })
    ).toBeDefined();
  });
});

describe('standardsWarnings', () => {
  const post = {
    id: 'note',
    version: '1.0.0',
    fields: [
      { id: 'text', type: 'string', uiPlugin: 'markdown', mapTo: [{ kind: 1, target: 'content' }] },
      {
        id: 'venue',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'venue' }],
      },
    ],
  } as unknown as NostrPostManifest;

  it('says what the values would publish that the NIPs don’t define', () => {
    const warnings = standardsWarnings(post, { text: '## Heading', venue: 'Pub' });
    expect(warnings.map((w) => [w.code, w.at, w.nip])).toEqual([
      ['standard-content', 'content', 'NIP-10'],
      ['standard-tag', 'venue', 'NIP-10'],
    ]);
    expect(standardsWarnings(post, { text: 'Plain', venue: '' })).toEqual([]);
  });
});
