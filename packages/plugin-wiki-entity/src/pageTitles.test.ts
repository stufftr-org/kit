import { describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => ({
  fetchEvents: vi.fn(async () => [
    {
      kind: 30818,
      created_at: 1,
      tags: [
        ['d', 'doom-(musician)'],
        ['title', 'Doom (old)'],
      ],
    },
    {
      kind: 30818,
      created_at: 2,
      tags: [
        ['d', 'doom-(musician)'],
        ['title', 'Doom (musician)'],
      ],
    },
  ]),
}));

const { entityRows, linkedEntities, pageTitles } = await import('./pageTitles');
const { entityFromPageForm, plannedEntities, withEntity } = await import('./pageDraft');

const page = (dTag: string) => ({ dTag, resolvedPubkey: 'pk', externalIds: [] });
const unlinked = { dTag: '', resolvedPubkey: '', externalIds: ['x'], unlinked: true as const };

describe('linkedEntities', () => {
  it('lists the entities with a page, once each', () => {
    expect(linkedEntities([page('a'), unlinked, page('a'), page('b')])).toEqual([
      page('a'),
      page('b'),
    ]);
    expect(linkedEntities(undefined)).toEqual([]);
  });
});

describe('pageTitles', () => {
  it("gives each page's newest title", async () => {
    const titles = await pageTitles([page('doom-(musician)')], []);
    expect(titles.get('doom-(musician)')).toBe('Doom (musician)');
  });
});

describe('entityRows', () => {
  it('lists pages, and names with their links', () => {
    const value = [
      page('doom'),
      {
        ...unlinked,
        displayName: 'Not Proven',
        externalIds: ['isrc:x'],
        links: ['https://np.example'],
      },
      // The ids of picked pages, kept for editing
      { ...unlinked, externalIds: ['https://doom.example'] },
    ];
    expect(entityRows(value)).toEqual({
      linked: [expect.objectContaining({ dTag: 'doom' })],
      named: [{ name: 'Not Proven', links: ['https://np.example'] }],
    });
  });
});

describe('entityRows with pages created later', () => {
  const later = (dTag: string, tag: 'i' | 'r', value: string, created_at = 5) =>
    ({
      kind: 30818,
      pubkey: 'pk2',
      created_at,
      content: '',
      tags: [
        ['d', dTag],
        [tag, value],
      ],
    }) as never;
  const musician = { prefix: '', suffix: '-musician' };

  it('shows an entity without a page as the page of its type with one of its ids or links', () => {
    const value = [
      { ...unlinked, displayName: 'Not Proven', externalIds: [], links: ['https://np.example'] },
      { ...unlinked, displayName: 'Doom', externalIds: ['isni:1'] },
      { ...unlinked, displayName: 'Nobody', externalIds: ['isni:2'] },
    ];
    const pages = [
      later('not-proven-musician', 'r', 'https://np.example'),
      later('doom-musician', 'i', 'isni:1'),
      later('str-venue', 'r', 'https://np.example', 9),
    ];
    const rows = entityRows(value, pages, musician);
    expect(rows.linked).toEqual([
      {
        dTag: 'not-proven-musician',
        resolvedPubkey: 'pk2',
        externalIds: [],
        displayName: 'Not Proven',
      },
      {
        dTag: 'doom-musician',
        resolvedPubkey: 'pk2',
        externalIds: ['isni:1'],
        displayName: 'Doom',
      },
    ]);
    expect(rows.named).toEqual([{ name: 'Nobody', links: [] }]);
  });
});

describe('entityFromPageForm', () => {
  const manifest = {
    id: 'm',
    version: '1',
    titleTemplate: { pattern: '{title} (musician)', mode: 'raw' as const },
    fields: [],
  };

  it('is an unlinked entity named by its name field, to create with the post', () => {
    const entity = entityFromPageForm(
      manifest,
      {
        event: {
          tags: [
            ['title', 'Doom (musician)'],
            ['i', 'isni:1'],
            ['r', 'https://doom.bandcamp.com'],
          ],
        },
        formData: { title: 'Doom' },
      },
      {
        ...unlinked,
        displayName: 'Doom',
        externalIds: ['isni:2'],
        links: ['https://www.instagram.com/doom'],
      }
    );
    expect(entity).toEqual({
      dTag: '',
      resolvedPubkey: '',
      externalIds: ['isni:1', 'isni:2'],
      links: ['https://doom.bandcamp.com', 'https://www.instagram.com/doom'],
      displayName: 'Doom',
      unlinked: true,
      prefill: { title: 'Doom' },
      createPage: true,
      filled: true,
    });
  });

  it('takes the place of the entity it replaces, else is added', () => {
    const a = page('a');
    const b = page('b');
    expect(withEntity([a, unlinked], b, unlinked)).toEqual([a, b]);
    expect(withEntity([a], b)).toEqual([a, b]);
  });

  it('replaces a page to create with the same name instead of adding it again (#668)', () => {
    const draft = { ...unlinked, displayName: 'U Fleku', createPage: true as const };
    const again = { ...draft, externalIds: ['y'], displayName: 'u fleku ' };
    expect(withEntity([page('a'), draft], again)).toEqual([page('a'), again]);
    // An unlinked entity read from a post isn't one to create: kept
    const read = { ...unlinked, displayName: 'U Fleku' };
    expect(withEntity([read], again)).toEqual([read, again]);
  });
});

describe('plannedEntities (#668)', () => {
  const picker = (id: string, entityManifest = 'brewery') => ({
    id,
    type: 'ref[]' as const,
    uiPlugin: 'entity',
    input: { entityManifest },
    mapTo: [],
  });
  const manifest = {
    id: 'beer',
    version: '1',
    fields: [picker('breweries'), picker('brewed_at'), picker('styles', 'style')],
  };
  const filled = {
    ...unlinked,
    displayName: 'U Fleku',
    createPage: true as const,
    filled: true as const,
  };

  it('offers pages filled in in other pickers of the type, by name', () => {
    const formData = { breweries: [filled], styles: [{ ...filled, displayName: 'Lager' }] };
    const at = picker('brewed_at');
    expect(plannedEntities(manifest, formData, at, 'fle')).toEqual([filled]);
    expect(plannedEntities(manifest, formData, at, 'lag')).toEqual([]);
    // Not again where it is picked, nor where it was filled in
    expect(plannedEntities(manifest, { ...formData, brewed_at: [filled] }, at, 'fle')).toEqual([]);
    expect(plannedEntities(manifest, formData, picker('breweries'), 'fle')).toEqual([]);
    // Only pages filled in, not names read from a post
    const read = { breweries: [{ ...unlinked, displayName: 'U Fleku' }] };
    expect(plannedEntities(manifest, read, at, 'fle')).toEqual([]);
  });

  it('marks the page filled in in the dialog', () => {
    const form = { event: { tags: [['title', 'U Fleku']] }, formData: { name: 'U Fleku' } };
    expect(entityFromPageForm({ id: 'm', version: '1', fields: [] }, form).filled).toBe(true);
  });
});
