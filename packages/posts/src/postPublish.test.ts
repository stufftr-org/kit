import { isAiDraft } from '@stufftr/core/nostr/aiDraft';
import { coordinateEvents } from '@stufftr/manifest/coordinator';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import {
  buildPostEvents,
  outputRefusal,
  postValues,
  standardsWarnings,
  valuesFromEvents,
  viewValuesFromEvent,
} from './postPublish';

const post = loadEnvelope(JSON.parse(JSON.stringify(reviewManifest))).post as NostrPostManifest;
const venue = `30818:${'b'.repeat(64)}:the-garage`;

describe('a post an AI filled in parts of (#509)', () => {
  it('is published with the label, any other without', () => {
    const labelled = (aiDraft?: boolean) => {
      const values = { venue: [venue], rating: 4, text: 'Good sound.' };
      const built = buildPostEvents(post, values, {
        pubkey: 'a'.repeat(64),
        selectedFormatId: '',
        ...(aiDraft ? { aiDraft } : {}),
      });
      if (!('bundle' in built)) throw new Error('not built');
      return built.bundle.events.map(isAiDraft);
    };
    expect(labelled(true)).toEqual([true]);
    expect(labelled()).toEqual([false]);
  });
});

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

  it('reads a checkbox and a number back as such, so conditions and the form find them (#909)', () => {
    const read = (type: 'boolean' | 'number', value: string) => {
      const field = {
        id: 'it',
        type,
        uiPlugin: '',
        mapTo: [{ kind: 1, target: 'tag' as const, tagName: 'it' }],
      };
      const cafe: NostrPostManifest = { id: 'cafe', version: '1.0.0', fields: [field] };
      return valuesFromEvents(cafe, [{ kind: 1, content: '', tags: [['it', value]] }] as never).it;
    };
    // A text that is neither stays as another app wrote it
    expect(['true', 'false', 'yes', 'maybe'].map((v) => read('boolean', v))).toEqual([
      true,
      false,
      true,
      'maybe',
    ]);
    expect(['5', '4.5', 'cheap'].map((v) => read('number', v))).toEqual([5, 4.5, 'cheap']);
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

describe('a post’s card (#691, round 7)', () => {
  it('leaves out tag values its text already shows: photos, links, hashtags', () => {
    const tagged = (id: string, tagName: string, type = 'string') => ({
      id,
      type,
      label: id,
      mapTo: [{ kind: 1, target: 'tag', tagName }],
    });
    const review = {
      id: 'old-review',
      version: '1',
      fields: [
        { id: 'text', type: 'string', label: 'Text', mapTo: [{ kind: 1, target: 'content' }] },
        tagged('photos', 'r', 'string[]'),
        tagged('hashtags', 't', 'string[]'),
        tagged('rating', 'rating'),
      ],
    } as unknown as NostrPostManifest;
    const photo = 'https://blossom.example/a.jpg';
    const other = 'https://blossom.example/b.jpg';
    const event = {
      kind: 1,
      content: `Great pub ${photo} #Beer`,
      tags: [
        ['r', photo],
        ['r', other],
        ['t', 'beer'],
        ['t', 'prague'],
        ['rating', '5/5'],
      ],
      created_at: 1,
      pubkey: 'a',
      id: '1',
      sig: '',
    };
    const shown = viewValuesFromEvent(review, event as never);
    expect(shown.photos).toEqual([other]);
    expect(shown.hashtags).toEqual(['prague']);
    expect(shown.rating).toBe('5/5');
    // Editing keeps them all: they're published again
    expect(valuesFromEvents(review, [event] as never).photos).toEqual([photo, other]);
  });

  it('keeps every tag when the post type doesn’t show the content as text (review 6471350205)', () => {
    const json = {
      id: 'json-review',
      version: '1',
      fields: [
        {
          id: 'note',
          type: 'string',
          label: 'Note',
          mapTo: [{ kind: 30078, target: 'content', path: 'note' }],
        },
        {
          id: 'photos',
          type: 'string[]',
          label: 'Photos',
          mapTo: [{ kind: 30078, target: 'tag', tagName: 'r' }],
        },
      ],
    } as unknown as NostrPostManifest;
    const photo = 'https://blossom.example/a.jpg';
    const event = {
      kind: 30078,
      content: JSON.stringify({ note: `see ${photo}` }),
      tags: [['r', photo]],
      created_at: 1,
      pubkey: 'a',
      id: '1',
      sig: '',
    };
    expect(viewValuesFromEvent(json, event as never).photos).toEqual([photo]);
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
