import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('HTMLElement', class {});
vi.stubGlobal('customElements', { define: () => undefined, get: () => undefined });
const { comboOptions, comboValues } = await import('./combo');
const { libraryTexts } = await import('./ignite/texts');

describe('<str-combo> helpers', () => {
  it('takes texts and options', () => {
    expect(comboOptions(['Jazz', { value: 'p', label: 'Punk' }, { value: 'x' }])).toEqual([
      { value: 'Jazz', label: 'Jazz' },
      { value: 'p', label: 'Punk' },
      { value: 'x', label: 'x' },
    ]);
  });

  it('reads one value or several', () => {
    expect(comboValues('a')).toEqual(['a']);
    expect(comboValues(['a', 'b'])).toEqual(['a', 'b']);
    expect(comboValues('')).toEqual([]);
  });
});

describe('libraryTexts', () => {
  it('passes on only what the app set', () => {
    const keys = { search: 'lib_search', empty: 'lib_empty' };
    expect(libraryTexts(keys, { search: 'Hledat' })).toEqual({ lib_search: 'Hledat' });
    expect(libraryTexts(keys, undefined)).toEqual({});
  });
});
