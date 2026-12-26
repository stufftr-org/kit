import { describe, expect, it } from 'vitest';
import { compareText, newestBy, newestFirst, newestOf, newestPerAddress } from './compare';

describe('compare (#705)', () => {
  it('orders text, 0 only for equal text', () => {
    expect(compareText('a', 'b')).toBe(-1);
    expect(compareText('b', 'a')).toBe(1);
    expect(compareText('a', 'a')).toBe(0);
  });

  it('puts the newest first, then the lower id', () => {
    const events = [
      { created_at: 1, id: 'a' },
      { created_at: 2, id: 'c' },
      { created_at: 2, id: 'b' },
    ];
    expect([...events].sort(newestFirst).map((e) => e.id)).toEqual(['b', 'c', 'a']);
    const same = { created_at: 1, id: 'a' };
    expect(newestFirst(same, { ...same })).toBe(0);
  });

  it('picks the same version whatever the order: the newest, then the lower id (#762)', () => {
    const a = { created_at: 2, id: 'a' };
    const b = { created_at: 2, id: 'b' };
    const old = { created_at: 1, id: '0' };
    expect(newestOf([b, old, a])).toBe(a);
    expect(newestOf([a, old, b])).toBe(a);
    expect(newestOf([])).toBeUndefined();
    // Without ids (not signed yet) the first one
    const [x, y] = [{ created_at: 1 }, { created_at: 1 }];
    expect(newestOf([x, y])).toBe(x);
  });

  it('keeps the newest version of each address, and other events once', () => {
    const event = (id: string, kind: number, created_at: number, d?: string) => ({
      id,
      kind,
      created_at,
      pubkey: 'pk',
      tags: d === undefined ? [] : [['d', d]],
    });
    const note = event('n', 1, 1);
    const events = [
      event('b', 30023, 2, 'x'),
      note,
      event('a', 30023, 2, 'x'),
      event('c', 30023, 1, 'y'),
      event('p1', 0, 1),
      event('p2', 0, 2),
      note,
    ];
    expect(newestPerAddress(events).map((e) => e.id)).toEqual(['a', 'n', 'c', 'p2']);
    expect(newestBy(events, (e) => `${e.kind}`).map((e) => e.id)).toEqual(['a', 'n', 'p2']);
  });
});
