import { describe, expect, it } from 'vitest';
import { compareText, newestFirst } from './compare';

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
    expect(newestFirst(events[0] ?? events[1], events[0] ?? events[1])).toBe(0);
  });
});
