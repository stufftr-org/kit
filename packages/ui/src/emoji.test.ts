import { describe, expect, it } from 'vitest';
import { findEmoji, typedShortcode } from './emoji';

describe('typedShortcode', () => {
  it('is what follows a colon at the end of the text', () => {
    expect(typedShortcode('Thanks :thu')).toBe('thu');
    expect(typedShortcode(':+1')).toBe('+1');
  });

  it('is no time, address, smiley or word before', () => {
    for (const text of ['at 10:30', 'https://a', 'hi :)', 'a :b', ':thumbsup: ', 'x:thu']) {
      expect(typedShortcode(text)).toBeUndefined();
    }
  });
});

describe('findEmoji', () => {
  it('finds an emoji by the start of its shortcode, the exact one first', async () => {
    expect((await findEmoji('thumbsup'))[0]?.emoji).toMatch(/^👍/u);
    expect((await findEmoji('heart'))[0]?.shortcode).toBe('heart');
    expect(await findEmoji('BEER')).toContainEqual({ emoji: '🍺', shortcode: 'beer' });
  });

  it('finds custom ones too, before others that fit as well', async () => {
    const beer = { shortcode: 'Beer', image: 'https://a.example/beer.png' };
    expect((await findEmoji('beer', 8, [beer]))[0]).toEqual({ emoji: ':Beer:', ...beer });
    expect(await findEmoji('rocket', 8, [beer])).not.toContainEqual(expect.objectContaining(beer));
  });

  it('finds nothing for text that is no shortcode, and at most `limit`', async () => {
    expect(await findEmoji('foo bar')).toEqual([]);
    expect(await findEmoji('zzzz')).toEqual([]);
    expect(await findEmoji('smile', 2)).toHaveLength(2);
  });
});
