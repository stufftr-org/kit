import { describe, expect, it } from 'vitest';
import { coordinateEvents } from './coordinator';
import type { NostrPostManifest } from './types';

describe('tags from standard NIPs in built events', () => {
  it("writes a target's fixed tag elements after the value (tagExtra)", () => {
    const manifest: NostrPostManifest = {
      id: 'm',
      version: '1',
      publishFormats: [{ id: 'note', label: 'Note', kinds: [1], default: true }],
      fields: [
        {
          id: 'source',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [
            { kind: 1, target: 'tag', tagName: 'proxy', tagExtra: ['web'] },
            { kind: 1, target: 'tag', tagName: 'r' },
          ],
        },
      ],
    };
    const result = coordinateEvents(manifest, { source: 'https://example.com/e' }, { pubkey: 'p' });
    if (!result.success) throw new Error('not coordinated');
    expect(result.data.events[0]?.tags).toEqual(
      expect.arrayContaining([
        ['proxy', 'https://example.com/e', 'web'],
        ['r', 'https://example.com/e'],
      ])
    );
  });
});

describe('events built from a manifest', () => {
  it('get the `k` tag of their `i` tags', () => {
    const result = coordinateEvents(
      {
        id: 'book-review',
        version: '1',
        fields: [
          {
            id: 'text',
            type: 'string',
            uiPlugin: 'textarea',
            mapTo: [{ kind: 1, target: 'content' }],
          },
          {
            id: 'isbn',
            type: 'string',
            uiPlugin: 'identifier',
            mapTo: [{ kind: 1, target: 'tag', tagName: 'i' }],
          },
        ],
      },
      { text: 'Great book', isbn: 'isbn:9780765382030' }
    );
    expect(result.success && result.data.events[0]?.tags).toEqual(
      expect.arrayContaining([
        ['i', 'isbn:9780765382030'],
        ['k', 'isbn'],
      ])
    );
  });
});
