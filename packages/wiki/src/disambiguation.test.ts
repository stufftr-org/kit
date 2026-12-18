import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import {
  distinguishingFieldLabels,
  distinguishingSuggestions,
  entityDTagFor,
  entityTitleFor,
  nameFieldId,
} from './disambiguation';
import { manifestToWikiEvent } from './nip54';

const beer = {
  id: 'beer',
  version: '1',
  wikiConfig: {
    titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
    dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
  },
  fields: [
    { id: 'title', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 30818, target: 'table' }] },
    {
      id: 'brewery',
      type: 'ref[]',
      input: { value: { schema: { maxItems: 1 } } },
      uiPlugin: 'entity',
      mapTo: [{ kind: 30818, target: 'tag', tagName: 'a' }],
    },
    {
      id: 'style',
      type: 'enum',
      uiPlugin: 'select',
      mapTo: [{ kind: 30818, target: 'tag', tagName: 't' }],
    },
    { id: 'abv', type: 'number', uiPlugin: 'number', mapTo: [{ kind: 30818, target: 'table' }] },
    {
      id: 'description',
      type: 'string',
      uiPlugin: 'textarea',
      mapTo: [{ kind: 30818, target: 'content' }],
    },
  ],
} as unknown as NostrPostManifest;

describe('disambiguation', () => {
  it('finds the name field from the template', () => {
    expect(nameFieldId(beer)).toBe('title');
  });

  it('adds the qualifier to the name in the d-tag', () => {
    expect(entityDTagFor(beer, { title: 'Bitcoin' })).toBe('bitcoin-beer');
    expect(entityDTagFor(beer, { title: 'Bitcoin' }, 'Moonshine')).toBe('bitcoin-moonshine-beer');
    expect(entityDTagFor(beer, { title: 'Bitcoin' }, '  ')).toBe('bitcoin-beer');
  });

  it('suggests short values of other fields, refs by name', () => {
    const formData = {
      title: 'Bitcoin',
      brewery: { dTag: 'moonshine-brewery', displayName: 'Moonshine (Brewery)' },
      style: 'IPA',
      abv: 6.5,
      description: 'A long description\nwith several lines',
    };
    expect(distinguishingSuggestions(beer, formData)).toEqual(['Moonshine', 'IPA', '6.5']);
  });

  it("puts fields' own qualifiers first, offers list items, skips links", () => {
    const formData = {
      title: 'Bitcoin',
      style: ['IPA', 'Sour'],
      brewery: 'https://moonshine.bandcamp.com',
    };
    const qualifiersOf = (field: { id: string }) =>
      field.id === 'brewery' ? ['moonshine'] : undefined;
    expect(distinguishingSuggestions(beer, formData, qualifiersOf)).toEqual([
      'moonshine',
      'IPA',
      'Sour',
    ]);
    expect(distinguishingSuggestions(beer, formData)).toEqual(['IPA', 'Sour']);
  });

  it('names fields usable as qualifiers, skipping the name and long text', () => {
    expect(distinguishingFieldLabels(beer)).toEqual(['brewery', 'style', 'abv']);
  });

  it('puts the qualifier into the title, Wikipedia-style', () => {
    expect(entityTitleFor(beer, { title: 'Bitcoin' })).toBe('Bitcoin (Beer)');
    expect(entityTitleFor(beer, { title: 'Bitcoin' }, 'Moonshine')).toBe(
      'Bitcoin (Moonshine Beer)'
    );
    const plain = {
      ...beer,
      wikiConfig: {
        titleTemplate: { pattern: '{title}', mode: 'raw' },
        dTagTemplate: { pattern: '{title}', mode: 'raw' },
      },
    } as unknown as NostrPostManifest;
    expect(entityTitleFor(plain, { title: 'Bitcoin' }, 'Moonshine')).toBe('Bitcoin (Moonshine)');
  });

  it('keeps title and d-tag consistent when publishing a qualified entity', () => {
    const formData = { title: 'Bitcoin' };
    const event = manifestToWikiEvent(beer, formData, {
      dTag: entityDTagFor(beer, formData, 'Moonshine'),
      title: entityTitleFor(beer, formData, 'Moonshine'),
    });
    expect(event.tags).toContainEqual(['d', 'bitcoin-moonshine-beer']);
    expect(event.tags).toContainEqual(['title', 'Bitcoin (Moonshine Beer)']);
  });
});

describe('d-tags from references', () => {
  const pickedBrewery = {
    dTag: 'russian-river-brewing-brewery',
    resolvedPubkey: 'pk',
    externalIds: [],
    displayName: 'Russian River Brewing (Brewery)',
  };

  it('builds a d-tag from a reference field', () => {
    const manifest = {
      id: 'beer',
      version: '1',
      wikiConfig: { dTagTemplate: { pattern: '{title}-{brewery}-(beer)', mode: 'raw' } },
      fields: [],
    } as unknown as NostrPostManifest;
    expect(entityDTagFor(manifest, { title: 'Pliny', brewery: pickedBrewery })).toBe(
      'pliny-russian-river-brewing-beer'
    );
  });
});
