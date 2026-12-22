import { describe, expect, it } from 'vitest';
import {
  parseThemeJson,
  setThemeSeed,
  setThemeValue,
  themeControls,
  themeDefaults,
  themeJson,
} from './themeEdit';

describe('themeControls', () => {
  it("shows the theme's values, the defaults where it has none", () => {
    const values = themeControls({ design: 'fluent', seeds: { primary: '#c00' }, roundness: 0 });
    expect(values).toMatchObject({
      design: 'fluent',
      scheme: '',
      font: '',
      fontSize: 14,
      roundness: 0,
      elevation: 1,
      size: 'medium',
      spacing: 1,
    });
    // As a color input takes it
    expect(values.seeds.primary).toBe('#cc0000');
    expect(values.seeds.surface).toBe(themeDefaults.seeds.surface);
  });

  it('leaves out what a theme may not have', () => {
    expect(themeControls({ fontSize: 99, design: 'nope' } as never)).toMatchObject({
      fontSize: 24,
      design: 'material',
    });
  });
});

describe('setThemeValue and setThemeSeed', () => {
  it('set one value, and take it out when empty', () => {
    const theme = setThemeValue({ font: 'Georgia, serif' }, 'roundness', 0.25);
    expect(theme).toEqual({ font: 'Georgia, serif', roundness: 0.25 });
    expect(setThemeValue(theme, 'font', '')).toEqual({ roundness: 0.25 });
    expect(setThemeValue({ scheme: 'dark' }, 'scheme', undefined)).toEqual({});
  });

  it('keep the theme valid', () => {
    expect(setThemeValue({}, 'font', 'x; } body { color: red')).toEqual({});
    expect(setThemeValue({}, 'elevation', 9)).toEqual({ elevation: 3 });
  });

  it('set and take out a seed', () => {
    const theme = setThemeSeed({ seeds: { gray: '#777' } }, 'primary', '#000000');
    expect(theme.seeds).toEqual({ gray: '#777', primary: '#000000' });
    expect(setThemeSeed(theme, 'gray', undefined).seeds).toEqual({ primary: '#000000' });
    expect(setThemeSeed({}, 'primary', 'red')).toEqual({});
  });
});

describe('themeJson and parseThemeJson', () => {
  it('go there and back', () => {
    const theme = {
      design: 'bootstrap' as const,
      parts: { '*': { media: { filter: 'grayscale(0.5)' } } },
    };
    expect(parseThemeJson(themeJson(theme))).toEqual({ ok: true, theme });
  });

  it('say why text is no theme', () => {
    expect(parseThemeJson('{ nope')).toEqual({ ok: false, error: 'json' });
    expect(parseThemeJson('[1]')).toEqual({ ok: false, error: 'object' });
    expect(parseThemeJson('{"roundness": "round"}')).toEqual({ ok: true, theme: {} });
  });
});
