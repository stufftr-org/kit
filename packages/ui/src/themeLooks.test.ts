import { describe, expect, it } from 'vitest';
import { contrastRatio } from './palette';
import { addLook, hasLook, isHardToRead, parseLooks } from './themeLooks';

const zine = { label: 'Zine', theme: { font: 'Courier', roundness: 0 } };

describe('looks', () => {
  it('reads what is valid of data anyone may have written', () => {
    const theme = { font: 'Courier', parts: { '*': { card: { background: 'url(//x)' } } } };
    expect(
      parseLooks([null, 'x', { theme }, { label: ' ', theme }, { label: 'a'.repeat(50), theme }])
    ).toEqual([{ label: 'a'.repeat(40), theme: { font: 'Courier' } }]);
    expect(parseLooks({})).toEqual([]);
  });

  it('adds a copy once, under a name not in use', () => {
    const one = addLook([], zine);
    expect(one).toEqual([zine]);
    expect(one[0]?.theme).not.toBe(zine.theme);
    expect(addLook(one, { ...zine, label: 'Other' })).toEqual(one);
    const other = { label: 'Zine', theme: { font: 'Arial' } };
    expect(addLook(one, other).map((look) => look.label)).toEqual(['Zine', 'Zine 2']);
    expect(addLook(one, other, ['Zine 2']).at(-1)?.label).toBe('Zine 3');
    expect(hasLook(one, { roundness: 0, font: 'Courier' })).toBe(true);
    expect(hasLook(one, other.theme)).toBe(false);
  });

  it('says which text is hard to read, in the light or dark the theme sets', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21);
    expect(contrastRatio('#fff', '#ffffff')).toBe(1);
    for (const scheme of ['light', 'dark', 'auto', undefined] as const)
      expect(isHardToRead({ scheme })).toBe(false);
    expect(isHardToRead({ scheme: 'light', seeds: { surface: '#333333' } })).toBe(true);
    // Its dark colors are fine, and the only ones it uses
    const light = { seeds: { primary: '#ffff99' } };
    expect(isHardToRead(light)).toBe(true);
    expect(isHardToRead({ ...light, scheme: 'dark' })).toBe(false);
  });
});
