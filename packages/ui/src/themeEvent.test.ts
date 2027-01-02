import { describe, expect, it } from 'vitest';
import type { StrTheme } from './theme';
import { themeEventTags, themeFromTags } from './themeEvent';

const zine: StrTheme = {
  design: 'bootstrap',
  scheme: 'light',
  seeds: { primary: '#C1121F', surface: '#f4efe4', gray: '#777777' },
  font: 'Courier Prime, monospace',
  roundness: 0,
  elevation: 0,
};

const ditto = (background: string, primary = '#ff0000') => [
  ['d', 'mk'],
  ['c', background, 'background'],
  ['c', '#00ff00', 'text'],
  ['c', primary, 'primary'],
  ['f', 'Inter', 'https://fonts.example/inter.woff2', 'body'],
  ['bg', 'url https://img.example/x.jpg', 'mode cover', 'm image/jpeg'],
  ['title', 'MK'],
];

describe('a theme as an event (kind 36767, #714)', () => {
  it('has the three standard colors, and the rest in our tag', () => {
    const tags = themeEventTags(zine, 'zine', 'Zine');
    expect(tags.slice(0, 4)).toEqual([
      ['d', 'zine'],
      ['title', 'Zine'],
      ['alt', 'Custom theme: Zine'],
      ['c', '#f4efe4', 'background'],
    ]);
    expect(tags[4]).toEqual(['c', expect.stringMatching(/^#[0-9a-f]{6}$/), 'text']);
    expect(tags[5]).toEqual(['c', '#c1121f', 'primary']);
    expect(JSON.parse(tags[6]?.[1] ?? '')).toEqual({ ...zine, seeds: { gray: '#777777' } });
    expect(tags).toHaveLength(7);
  });

  it('comes back as it was, a dark one too', () => {
    const lower = { ...zine, seeds: { ...zine.seeds, primary: '#c1121f' } };
    expect(themeFromTags(themeEventTags(zine, 'zine', 'Zine'))).toEqual({
      label: 'Zine',
      theme: lower,
    });
    const dark: StrTheme = {
      scheme: 'dark',
      seeds: { primary: '#112233' },
      darkSeeds: { primary: '#ff8800', surface: '#101010' },
    };
    expect(themeFromTags(themeEventTags(dark, 'd', 'D'))?.theme).toEqual(dark);
  });

  it('of another app is light or dark by its background; its files are left out', () => {
    expect(themeFromTags(ditto('#ffffff'))).toEqual({
      label: 'MK',
      theme: { scheme: 'light', seeds: { primary: '#ff0000', surface: '#ffffff' } },
    });
    expect(themeFromTags(ditto('#101020'))?.theme).toEqual({
      scheme: 'dark',
      darkSeeds: { primary: '#ff0000', surface: '#101020' },
    });
  });

  it('is nothing without valid colors; an unreadable tag of ours is left out', () => {
    expect(themeFromTags(ditto('url(https://x.example)'))).toBeUndefined();
    expect(themeFromTags([['d', 'x']])).toBeUndefined();
    const broken = [...ditto('#ffffff'), ['stufftr-theme', '{']];
    expect(themeFromTags(broken)?.theme.scheme).toBe('light');
    const css = JSON.stringify({ font: 'x;} body { display: none', roundness: 9 });
    expect(themeFromTags([...ditto('#ffffff'), ['stufftr-theme', css]])?.theme).toEqual({
      roundness: 1,
      seeds: { primary: '#ff0000', surface: '#ffffff' },
    });
  });
});
