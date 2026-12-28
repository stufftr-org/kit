/** What a post names without a page works for a field type nothing here knows about (ADR-0032) */
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { registerField } from '@stufftr/plugins/fields';
import { describe, expect, it } from 'vitest';
import { buildPostEvents, extractPrefillFromEvent } from './index';

describe('a field type that only says its ids', () => {
  registerField({
    id: 'test-book',
    type: 'object',
    ids: {
      schemes: ['isbn'],
      all: (value) => {
        const { isbn } = value as { isbn?: string };
        return isbn ? [{ id: `isbn:${isbn}`, url: `https://books.example/${isbn}` }] : [];
      },
      from: ({ name, ids }) => ({ name, isbn: ids[0]?.id.slice('isbn:'.length) }),
    },
  });
  const book = (id: string, inText: boolean): PostField => ({
    id,
    type: 'object',
    uiPlugin: 'test-book',
    metadata: { label: id },
    mapTo: [
      { kind: 1, target: 'tag', tagName: 'a' },
      ...(inText ? [{ kind: 1, target: 'content' as const }] : []),
    ],
  });
  const post: NostrPostManifest = {
    id: 'books',
    version: '1',
    fields: [
      { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
      book('Read', false),
      book('Next', true),
    ],
    publishFormats: [{ id: 'note', label: 'Note', kinds: [1], default: true }],
  };

  const publish = (values: Record<string, unknown>) => {
    const built = buildPostEvents(post as never, values, {
      pubkey: 'a'.repeat(64),
      selectedFormatId: 'note',
    });
    const event = 'bundle' in built ? built.bundle.events[0] : undefined;
    if (!event) throw new Error(JSON.stringify(built));
    return { ...event, id: '1'.repeat(64), sig: '' };
  };

  it('is written and read like the others', () => {
    const values = {
      text: 'Hi',
      Read: { name: 'Dune', isbn: '1' },
      Next: { name: 'Emma', isbn: '2' },
    };
    const event = publish(values);
    expect(event.content.split('\n').slice(1).sort()).toEqual([
      'Next: Emma (https://books.example/2)',
      'Read: Dune (https://books.example/1)',
    ]);
    expect(event.tags.filter(([name]) => name === 'i')).toEqual([
      ['i', 'isbn:1', 'https://books.example/1'],
      ['i', 'isbn:2', 'https://books.example/2'],
    ]);
    expect(extractPrefillFromEvent(event, post)).toEqual(values);
  });

  it.each([
    ['tag', 'content'],
    ['content', 'tag'],
  ] as const)('is read from the JSON, not its tags, in data-only posts (%s, %s)', (...order) => {
    const targets = {
      tag: { kind: 30078, target: 'tag' as const, tagName: 'a' },
      content: { kind: 30078, target: 'content' as const, path: 'Read' },
    };
    const field = { ...book('Read', false), mapTo: order.map((target) => targets[target]) };
    const event = {
      kind: 30078,
      content: JSON.stringify({ Read: { name: 'Dune', isbn: '1' } }),
      tags: [['i', 'isbn:9'] as [string, string]],
      id: '1'.repeat(64),
      pubkey: 'a'.repeat(64),
      created_at: 1,
      sig: '',
    };
    expect(extractPrefillFromEvent(event, { ...post, fields: [field] })).toEqual({
      Read: { name: 'Dune', isbn: '1' },
    });
  });
});
