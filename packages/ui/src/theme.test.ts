import { describe, expect, it } from 'vitest';
import { shadeCss } from './palette';
import { parseTheme, themeCss, themeSeeds } from './theme';

describe('parseTheme', () => {
  it('keeps valid knobs and brings numbers into their range', () => {
    expect(
      parseTheme({
        design: 'fluent',
        scheme: 'auto',
        seeds: { primary: '#c00', error: '#000' },
        font: '"Courier Prime", monospace',
        roundness: 7,
        elevation: -1,
        size: 'large',
        spacing: 0.1,
      })
    ).toEqual({
      design: 'fluent',
      scheme: 'auto',
      seeds: { primary: '#c00' },
      font: '"Courier Prime", monospace',
      roundness: 1,
      elevation: 0,
      size: 'large',
      spacing: 0.5,
    });
  });

  it('leaves out what could bring in rules or files', () => {
    expect(
      parseTheme({
        design: 'evil',
        seeds: { primary: 'red;} body{display:none' },
        font: 'x; background: url(https://a.example)',
        roundness: Number.NaN,
        parts: {
          body: { card: { color: 'red' } },
          'str-post': {
            'card) , body::part(x': { color: 'red' },
            card: {
              background: 'url(https://a.example/x.png)',
              'background-image': 'image-set("x")',
              position: 'fixed',
              color: 'red; } body { display: none',
            },
          },
        },
      })
    ).toEqual({});
    expect(parseTheme('x')).toEqual({});
  });

  it('leaves out what could hide a part or lay it over a consent button (#705 review)', () => {
    expect(
      parseTheme({
        parts: {
          '*': {
            primary: { opacity: '0.001', transform: 'scale(500)' },
            button: { filter: 'opacity(0)', 'margin-top': '-300px', color: 'transparent' },
          },
          'str-confirm-dialog': { primary: { color: '#111' } },
          'str-keep-prompt': { primary: { color: '#111' } },
          'str-relays-ask': { card: { color: '#111' } },
          'str-tick-list': { input: { color: '#111' } },
        },
      })
    ).toEqual({});
  });

  it('keeps harmless part styles', () => {
    const parts = { 'str-post': { media: { filter: 'grayscale(1)' } } };
    expect(parseTheme({ parts })).toEqual({ parts });
  });
});

describe('themeCss', () => {
  it('sets inputs on the page and its dark seeds', () => {
    const text = themeCss({ seeds: { primary: '#aa0000' }, design: 'bootstrap', roundness: 0 });
    expect(text).toMatch(/^:root \{[^}]*--str-seed-primary: #aa0000;/);
    expect(text).toContain('--str-design: bootstrap;');
    expect(text).toContain('--str-radius-full: 0px;');
    expect(text).toMatch(/\.dark \{[^}]*--str-seed-primary: #/);
  });

  it('scopes a theme to an element, with the parts in it', () => {
    const text = themeCss({ parts: { 'str-tabs': { tab: { color: '#111' } } } }, '.spore');
    expect(text).toContain('.spore str-tabs::part(tab) {');
    expect(text).not.toContain(':root');
  });

  it('never changes the status colors', () => {
    expect(themeCss({ seeds: { primary: '#aa0000' } })).not.toContain('error');
    expect(themeCss({})).toBe('');
  });
});

describe('themeSeeds', () => {
  it('makes dark seeds lighter than the light ones, unless given', () => {
    expect(themeSeeds({ seeds: { primary: '#4f46e5' } }, 'dark').primary).not.toBe('#4f46e5');
    expect(
      themeSeeds({ seeds: { primary: '#4f46e5' }, darkSeeds: { primary: '#abcdef' } }, 'dark')
    ).toEqual({ primary: '#abcdef' });
  });

  it('keeps a light seed’s lightest shade within white', () => {
    expect(shadeCss('surface', '50')).toBe(
      'hsl(from var(--ig-surface-500) h min(100, s * 1.23) min(100, l * 1.78))'
    );
  });
});
