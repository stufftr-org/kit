import { checkResult } from '@stufftr/plugins/checks';
import type { FieldPlugin, PostField } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import {
  createTarget,
  entitySnippet,
  entityTypeAffixes,
  entityTypeDTag,
  matchesEntityQuery,
  matchesEntityType,
  pickedEntities,
  type WikiEntityData,
  wikiEntityPickerPlugin,
} from './core';

const PUBKEY = 'a'.repeat(64);

// Resolve optional plugin hooks once, failing loudly if one is missing.
function hook<K extends keyof FieldPlugin>(name: K): NonNullable<FieldPlugin[K]> {
  const fn = wikiEntityPickerPlugin[name];
  if (!fn) throw new Error(`wikiEntityPickerPlugin.${String(name)} is not defined`);
  return fn as NonNullable<FieldPlugin[K]>;
}
const validate = (value: unknown, field: Parameters<typeof checkResult>[2]) =>
  checkResult(wikiEntityPickerPlugin, value, field);
const serializeValue = hook('serializeValue');
const extraTags = hook('extraTags');
const resolveFromTags = hook('resolveFromTags');

// Minimal PostField stub
const makeField = (overrides: Partial<PostField> = {}): PostField =>
  ({
    id: 'beer',
    type: 'ref[]',
    input: { value: { schema: { maxItems: 1 } } },
    uiPlugin: 'entity',
    mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }],
    required: false,
    ...overrides,
  }) as PostField;

const validEntity: WikiEntityData = {
  dTag: 'pliny-the-elder',
  resolvedPubkey: PUBKEY,
  externalIds: ['untappd:beer:4892', 'rb:beer:9'],
  displayName: 'Pliny the Elder',
};

// ── validate ────────────────────────────────────────────────────────────────

describe('wikiEntityPickerPlugin.validate', () => {
  it('returns success for a valid entity', () => {
    const result = validate(validEntity, makeField());
    expect(result.success).toBe(true);
  });

  it('returns success for undefined when field is optional', () => {
    const result = validate(undefined, makeField({ required: false }));
    expect(result.success).toBe(true);
  });

  it('returns error for undefined when field is required', () => {
    const result = validate(undefined, makeField({ required: true }));
    expect(result.success).toBe(false);
  });

  it('returns error for non-object value', () => {
    const result = validate('not-an-object', makeField());
    expect(result.success).toBe(false);
  });

  it('returns error when dTag is missing', () => {
    const result = validate({ ...validEntity, dTag: '' }, makeField());
    expect(result.success).toBe(false);
  });

  it('returns error when resolvedPubkey is missing', () => {
    const result = validate({ ...validEntity, resolvedPubkey: '' }, makeField());
    expect(result.success).toBe(false);
  });
});

// ── serializeValue ──────────────────────────────────────────────────────────

describe('wikiEntityPickerPlugin.serializeValue', () => {
  it('returns a NIP-33 a-tag address string', () => {
    const result = serializeValue(validEntity);
    expect(result).toBe(`30818:${PUBKEY}:pliny-the-elder`);
  });

  it('returns empty string for null', () => {
    expect(serializeValue(null)).toBe('');
  });

  it('returns empty string for a non-object', () => {
    expect(serializeValue('bad')).toBe('');
  });
});

// ── extraTags ───────────────────────────────────────────────────────────────

describe('an entity given as its page’s address (#1118)', () => {
  const address = `30818:${PUBKEY}:test-lager-beer`;

  it('is checked and published as that page', () => {
    expect(validate([address], makeField({ required: true })).success).toBe(true);
    expect(validate(address, makeField({ required: true })).success).toBe(true);
    expect(serializeValue(address, makeField())).toBe(address);
    expect(pickedEntities([address])).toEqual([
      { dTag: 'test-lager-beer', resolvedPubkey: PUBKEY, externalIds: [] },
    ]);
  });

  it('refuses text and the address of something else', () => {
    for (const value of ['Test Lager', `31923:${PUBKEY}:gig`])
      expect(validate([value], makeField()).success).toBe(false);
  });
});

describe('wikiEntityPickerPlugin.extraTags', () => {
  it('returns i-tags for each external ID', () => {
    const tags = extraTags(validEntity, makeField());
    expect(tags).toEqual([
      ['i', 'untappd:beer:4892'],
      ['i', 'rb:beer:9'],
    ]);
  });

  it('does NOT emit an a-tag (handled by serializeValue)', () => {
    const tags = extraTags(validEntity, makeField());
    const aTags = tags.filter((t) => t[0] === 'a');
    expect(aTags).toHaveLength(0);
  });

  it('returns empty array when externalIds is empty', () => {
    const tags = extraTags({ ...validEntity, externalIds: [] }, makeField());
    expect(tags).toEqual([]);
  });

  it('returns empty array for null value', () => {
    const tags = extraTags(null, makeField());
    expect(tags).toEqual([]);
  });
});

// ── resolveFromTags ─────────────────────────────────────────────────────────

describe('wikiEntityPickerPlugin.resolveFromTags', () => {
  const tags = [
    ['a', `30818:${PUBKEY}:pliny-the-elder`],
    ['i', 'untappd:beer:4892'],
    ['i', 'rb:beer:9'],
  ];

  // A `ref[]` field holds a list, also of one entity (#651)
  const one = (value: unknown) => (value as WikiEntityData[])[0] as WikiEntityData;

  it('restores the entity including its i-tags, as a list of it', () => {
    expect(resolveFromTags(tags, makeField())).toEqual([
      {
        dTag: 'pliny-the-elder',
        resolvedPubkey: PUBKEY,
        externalIds: ['untappd:beer:4892', 'rb:beer:9'],
      },
    ]);
    // A field written in code with the single type `ref` gets the entity itself
    expect(resolveFromTags(tags, makeField({ type: 'ref', input: {} }))).toMatchObject({
      dTag: 'pliny-the-elder',
    });
  });

  it('ignores a-tags that are not wiki addresses', () => {
    const other = [['a', `30023:${PUBKEY}:article`], ...tags];
    expect(one(resolveFromTags(other, makeField())).dTag).toBe('pliny-the-elder');
  });

  it('does not attach i-tags when emitExtraTags is false', () => {
    const field = makeField({
      input: { emitExtraTags: false, value: { schema: { maxItems: 1 } } },
    });
    expect(one(resolveFromTags(tags, field)).externalIds).toEqual([]);
  });

  it("keeps only pages of the field's entity type when some are, e.g. not the venue (#275)", () => {
    const artist = {
      id: 'musician-v1',
      version: '1',
      dTagTemplate: { pattern: '{title}-(musician)', mode: 'raw' },
      fields: [],
    };
    const performers = makeField({
      id: 'performers',
      input: { entityManifest: artist },
    });
    const gig = [
      ['a', `30818:${PUBKEY}:1981-soul-sold-bangkok-venue`],
      ['a', `30818:${PUBKEY}:fordecision-musician`],
      ['a', `30818:${PUBKEY}:monument-x-musician`],
    ];
    const read = resolveFromTags(gig, performers) as WikiEntityData[];
    expect(read.map((e) => e.dTag)).toEqual(['fordecision-musician', 'monument-x-musician']);
    // A page picked from elsewhere, without the type's d-tag, still shows when it's the only one
    const picked = resolveFromTags(
      [['a', `30818:${PUBKEY}:pliny-the-elder`]],
      performers
    ) as WikiEntityData[];
    expect(picked.map((e) => e.dTag)).toEqual(['pliny-the-elder']);
  });

  it('returns undefined when no wiki a-tag is present', () => {
    expect(resolveFromTags([['i', 'x']], makeField())).toBeUndefined();
  });

  it('takes an address with a full pubkey only (#763)', () => {
    expect(
      wikiEntityPickerPlugin.deserializeValue?.('30818:abc:pliny-the-elder', makeField())
    ).toBeUndefined();
  });

  it('round-trips with serializeValue + extraTags', () => {
    const field = makeField();
    const emitted = [['a', serializeValue(validEntity)], ...extraTags(validEntity, field)];
    const restored = one(resolveFromTags(emitted, field));
    expect(restored.externalIds).toEqual(validEntity.externalIds);
    expect(serializeValue(restored)).toBe(serializeValue(validEntity));
  });
});

// ── matchesEntityQuery ──────────────────────────────────────────────────────

describe('matchesEntityQuery', () => {
  const tags = [
    ['d', 'pliny-the-elder'],
    ['title', 'Pliny the Elder'],
  ];

  it('matches on title, case-insensitive', () => {
    expect(matchesEntityQuery(tags, 'ELDER')).toBe(true);
  });

  it('matches on d-tag via the normalized slug', () => {
    expect(matchesEntityQuery(tags, 'pliny the')).toBe(true);
    expect(matchesEntityQuery([['d', 'pliny-the-elder']], 'Pliny The')).toBe(true);
  });

  it('rejects unrelated events (relays that ignore NIP-50 search)', () => {
    expect(
      matchesEntityQuery(
        [
          ['d', 'bitcoin'],
          ['title', 'Bitcoin'],
        ],
        'pliny'
      )
    ).toBe(false);
  });

  it('rejects an empty query', () => {
    expect(matchesEntityQuery(tags, '   ')).toBe(false);
  });
});

describe('entity type scoping', () => {
  const manifest = (templates: Record<string, unknown>) =>
    ({ id: 'm', version: '1', fields: [], ...templates }) as never;

  it('derives the suffix from dTagTemplate', () => {
    const affixes = entityTypeAffixes(
      manifest({
        titleTemplate: { pattern: '{title} (Beer)', mode: 'raw' },
        dTagTemplate: { pattern: '{title}-(beer)', mode: 'raw' },
      })
    );
    expect(affixes).toEqual({ prefix: '', suffix: '-beer' });
    expect(entityTypeDTag('Bitcoin', affixes)).toBe('bitcoin-beer');
  });

  it('falls back to titleTemplate and supports prefixes', () => {
    expect(
      entityTypeAffixes(manifest({ titleTemplate: { pattern: 'Brewery: {name}', mode: 'raw' } }))
    ).toEqual({
      prefix: 'brewery-',
      suffix: '',
    });
  });

  it('uses the text after the last placeholder', () => {
    expect(
      entityTypeAffixes(
        manifest({ dTagTemplate: { pattern: '{title}-{brewery}-beer', mode: 'raw' } })
      )
    ).toEqual({
      prefix: '',
      suffix: '-beer',
    });
  });

  it('is unscoped without templates or placeholders', () => {
    expect(entityTypeAffixes(manifest({}))).toEqual({ prefix: '', suffix: '' });
    expect(
      entityTypeAffixes(manifest({ dTagTemplate: { pattern: 'fixed', mode: 'raw' } }))
    ).toEqual({
      prefix: '',
      suffix: '',
    });
  });

  it('matches only d-tags of the type with a name part', () => {
    const affixes = { prefix: '', suffix: '-beer' };
    expect(matchesEntityType('bitcoin-beer', affixes)).toBe(true);
    expect(matchesEntityType('bitcoin', affixes)).toBe(false);
    expect(matchesEntityType('bitcoin-brewery', affixes)).toBe(false);
    expect(matchesEntityType('-beer', affixes)).toBe(false);
    expect(matchesEntityType('bitcoin', { prefix: '', suffix: '' })).toBe(true);
  });
});

describe('entitySnippet', () => {
  it('prefers the summary tag', () => {
    expect(entitySnippet([['summary', 'A Czech lager']], 'Long text')).toBe('A Czech lager');
  });

  it('uses the first text line, skipping tables, rules and markup', () => {
    const content = '| abv | 8 |\n|---|---|\n\n# **Pliny** the [[Elder]]\nMore text';
    expect(entitySnippet([], content)).toBe('Pliny the Elder');
  });

  it('keeps link text and truncates long lines', () => {
    expect(entitySnippet([], 'See [the site](https://x.y) now')).toBe('See the site now');
    expect(entitySnippet([], 'a'.repeat(200), 10)).toBe(`${'a'.repeat(9)}…`);
  });

  it('is empty without text', () => {
    expect(entitySnippet([], '| a | b |\n|---|---|')).toBe('');
  });
});

describe('createTarget', () => {
  const beer = { prefix: '', suffix: '-beer' };

  it('creates a new entity when no result has its d-tag', () => {
    expect(createTarget('bitcoin pale', ['bitcoin-beer'], beer)).toEqual({
      dTag: 'bitcoin-pale-beer',
      exists: false,
    });
  });

  it('reports an existing entity with the same d-tag', () => {
    expect(createTarget('Bitcoin', ['bitcoin-beer'], beer)).toEqual({
      dTag: 'bitcoin-beer',
      exists: true,
    });
  });
});
