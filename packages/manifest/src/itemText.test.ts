import { describe, expect, it } from 'vitest';
import { itemOfText, textOfItem } from './itemText';

describe('one item as text (ADR-0030)', () => {
  const osm = 'https://www.openstreetmap.org/way/7';

  it.each([
    ['Fuga, Bratislava', [osm, 'geo:u2s1']],
    ['Earth, Wind & Fire', []],
    ['', ['nostr:naddr1abc', 'https://x.example']],
    ['Foo (live)', []],
    ['Foo: Bar', ['geo:u2']],
  ])('reads back what it writes: %s %s', (name, ids) => {
    expect(itemOfText(textOfItem({ name, ids }))).toEqual({ name, ids });
  });

  it("keeps a list's separator and lines out of names, and ids it can't write out", () => {
    const ids = ['geo:u2', 'https://x.example/(a)', 'no id'];
    expect(textOfItem({ name: ' A;\nB ', ids })).toBe('A, B (geo:u2)');
    expect(itemOfText('Doors: 20:00')).toEqual({ name: 'Doors: 20:00', ids: [] });
  });
});
