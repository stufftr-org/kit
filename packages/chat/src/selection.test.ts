import { describe, expect, it } from 'vitest';
import { joinSelectedText, toggleSelected } from './selection';
import type { TimelineEntry } from './timeline';

const entry = (id: string, pubkey: string, text: string, deleted = false): TimelineEntry => ({
  message: {
    id,
    pubkey,
    created_at: 1000,
    kind: 14,
    tags: [],
    content: text,
    conversation: 'c1',
  },
  text,
  edited: false,
  deleted,
  reactions: [],
  replies: 0,
});

describe('multi-message selection (#549)', () => {
  it('toggles message IDs in and out of the selection set', () => {
    const s1 = toggleSelected(new Set(), 'm1');
    expect([...s1]).toEqual(['m1']);
    const s2 = toggleSelected(s1, 'm2');
    expect([...s2]).toEqual(['m1', 'm2']);
    const s3 = toggleSelected(s2, 'm1');
    expect([...s3]).toEqual(['m2']);
  });

  it('joins selected messages in timeline order using nicknames', () => {
    const a = 'a'.repeat(64);
    const b = 'b'.repeat(64);
    const map = new Map([
      ['m1', entry('m1', a, 'First')],
      ['m2', entry('m2', b, 'Deleted', true)],
      ['m3', entry('m3', b, 'Second')],
    ]);
    expect(joinSelectedText(map, new Set(['m3']))).toBe('Second');
    expect(joinSelectedText(map, new Set(['m3', 'm1', 'm2']), { [a]: 'Alice', [b]: 'Bob' })).toBe(
      'Alice: First\nBob: Second'
    );
  });
});
