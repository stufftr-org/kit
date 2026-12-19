import { describe, expect, it } from 'vitest';
import { interpolateTemplate, templateFieldIds, templateText } from './template';
import type { PostField } from './types';

const brewery = {
  dTag: 'russian-river-brewing-brewery',
  resolvedPubkey: 'pk',
  externalIds: [],
  displayName: 'Russian River Brewing (Brewery)',
};

describe('templateText', () => {
  it('uses a referenced entity name without its type', () => {
    expect(templateText(brewery)).toBe('Russian River Brewing');
  });

  it('falls back to the d-tag of a reference without a name', () => {
    expect(templateText({ dTag: 'moonshine-brewery' })).toBe('moonshine-brewery');
  });

  it('joins lists and keeps primitives', () => {
    expect(templateText(['IPA', 'Hazy'])).toBe('IPA, Hazy');
    expect(templateText(6.5)).toBe('6.5');
    expect(templateText(undefined)).toBe('');
  });
});

describe('interpolateTemplate with references', () => {
  it('drops an empty optional part in parentheses', () => {
    expect(interpolateTemplate('{name} ({city})', { name: 'Café' })).toBe('Café');
    expect(interpolateTemplate('{name} ({city})', { name: 'Café', city: 'Prague' })).toBe(
      'Café (Prague)'
    );
  });

  it('fills a reference field with its name, not [object Object]', () => {
    expect(interpolateTemplate('{title} by {brewery}', { title: 'Pliny', brewery })).toBe(
      'Pliny by Russian River Brewing'
    );
  });
});

describe('dotted placeholders (#698)', () => {
  const style = {
    id: 'style',
    type: 'enum',
    uiPlugin: 'enum',
    mapTo: [],
    input: { options: [{ value: 'IPA', label: 'IPA', code: '21A', category: 'ipa' }] },
  } as unknown as PostField;

  it('read a key of the selected option, or of an object value', () => {
    expect(interpolateTemplate('{style.category}/{style.code}', { style: 'IPA' }, [style])).toBe(
      'ipa/21A'
    );
    expect(interpolateTemplate('{place.name}', { place: { name: 'Café' } })).toBe('Café');
    expect(templateFieldIds('{style.code}-{name}')).toEqual(['style', 'name']);
  });
});
