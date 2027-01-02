import { describe, expect, it } from 'vitest';
import { fromScale, toScale } from './ratingScale';
import { tagMatcher } from './targetTags';
import type { NostrTarget, PostField } from './types';

const outOf = (maximum?: number) =>
  ({
    id: 'rating',
    uiPlugin: 'stars',
    type: 'number',
    ...(maximum ? { input: { value: { schema: { maximum } } } } : {}),
  }) as PostField;

describe('a rating on a scale other apps share (#1004)', () => {
  it('is a fraction of the full score, or whole stars', () => {
    expect(toScale(4, outOf(5), 'fraction')).toBe('0.800');
    expect(toScale(3, outOf(), 'fraction')).toBe('0.600');
    expect(toScale(7, outOf(10), 'fraction')).toBe('0.700');
    expect(toScale(3, outOf(), 'stars')).toBe('3');
    expect(toScale(8, outOf(10), 'stars')).toBe('4');
    // No whole stars for half ones, and no score isn't the lowest one
    expect(toScale(3.5, outOf(), 'stars')).toBeUndefined();
    expect(toScale(0, outOf(), 'fraction')).toBeUndefined();
    expect(toScale('4', outOf(), 'fraction')).toBeUndefined();
  });

  it('is read back in the field’s own scale', () => {
    for (const maximum of [5, 10, 100])
      for (const part of [0.1, 0.3, 0.7, 0.9, 1]) {
        const value = part * maximum;
        const written = toScale(value, outOf(maximum), 'fraction') ?? '';
        expect(fromScale(written, outOf(maximum), 'fraction')).toBeCloseTo(value, 5);
      }
    expect(fromScale('4', outOf(10), 'stars')).toBe(8);
    // Stars where the fraction goes
    expect(fromScale('4', outOf(10), 'fraction')).toBe(8);
  });

  it('is nothing for what isn’t on the scale', () => {
    for (const raw of ['', ' ', '0', '-1', '6', '80', 'good', 'NaN'])
      expect(fromScale(raw, outOf(), 'fraction'), raw).toBeUndefined();
    for (const raw of ['', '0', '0.8', '3.5', '6'])
      expect(fromScale(raw, outOf(), 'stars'), raw).toBeUndefined();
  });
});

describe('0 (#1045)', () => {
  const from0 = { ...outOf(), input: { value: { schema: { minimum: 0, maximum: 5 } } } };

  it('is a score for a category, and where the range starts at 0', () => {
    expect(toScale(0, outOf(10), 'fraction', true)).toBe('0.000');
    expect(fromScale('0.000', outOf(10), 'fraction', true)).toBe(0);
    expect(toScale(0, from0, 'fraction')).toBe('0.000');
    expect(fromScale('0', from0, 'fraction')).toBe(0);
  });

  it('is never whole stars, and nothing isn’t 0', () => {
    expect(toScale(0, from0, 'stars')).toBeUndefined();
    expect(fromScale('0', from0, 'stars')).toBeUndefined();
    expect(fromScale(' ', from0, 'fraction', true)).toBeUndefined();
    expect(toScale(undefined, from0, 'fraction', true)).toBeUndefined();
  });
});

describe('which tags are a target’s', () => {
  const target = (extra: Partial<NostrTarget>) =>
    ({ kind: 34259, target: 'tag', tagName: 'rating', ...extra }) as NostrTarget;
  const overall = target({ scale: 'fraction' });
  const wifi = target({ scale: 'fraction', tagExtra: ['wifi'] });

  it('tells categories from each other and from the overall one', () => {
    const all = [overall, wifi];
    expect(tagMatcher(overall, all)(['rating', '0.8'])).toBe(true);
    expect(tagMatcher(overall, all)(['rating', '0.8', 'wifi'])).toBe(false);
    // One no field here asks for
    expect(tagMatcher(overall, all)(['rating', '0.8', 'service'])).toBe(false);
    expect(tagMatcher(wifi, all)(['rating', '0.8', 'wifi'])).toBe(true);
    expect(tagMatcher(wifi, all)(['rating', '0.8'])).toBe(false);
    expect(tagMatcher(wifi, all)(['s', '4'])).toBe(false);
  });

  it('leaves a name written by one field to it, whatever follows the value', () => {
    const proxy = target({ tagName: 'proxy', tagExtra: ['web'] });
    expect(tagMatcher(proxy, [proxy])(['proxy', 'x', 'activitypub'])).toBe(true);
    const topic = target({ tagName: 't' });
    expect(tagMatcher(topic, [topic])(['t', 'x', 'more'])).toBe(true);
  });
});
