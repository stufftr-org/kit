import { describe, expect, it } from 'vitest';
import { composeIssues, loadManifest, registerManifestPart } from './loader';
import type { NostrPostManifest, PostField } from './types';

const parent = {
  id: 'review',
  version: '1',
  fields: [
    { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'rating',
      type: 'number',
      uiPlugin: 'stars',
      input: { value: { schema: { minimum: 1, maximum: 5 } }, showNumber: true },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
      metadata: { label: 'Rating' },
    },
    {
      id: 'tags',
      type: 'string[]',
      uiPlugin: 'hashtag',
      attachTo: 'text',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
    },
  ],
};

/** A field of a copy of `parent`, by its position; throws when it has none there */
const fieldAt = (m: { fields: PostField[] }, index: number): PostField => {
  const field = m.fields[index];
  if (!field) throw new Error(`No field ${index}`);
  return field;
};

const loaded = (raw: unknown) => loadManifest(JSON.parse(JSON.stringify(raw)));

describe('one validator: the structure checks in loadManifest (#651)', () => {
  const issueOf = (change: (m: { fields: PostField[] }) => unknown) => {
    const copy = JSON.parse(JSON.stringify(parent));
    change(copy);
    return loaded(copy).issues.map((i) => i.detail ?? i.code);
  };

  it('reports attachTo naming a missing field or itself', () => {
    expect(issueOf((m) => (fieldAt(m, 2).attachTo = 'nope'))).toContain('UNKNOWN_ATTACH_TARGET');
    expect(issueOf((m) => (fieldAt(m, 2).attachTo = 'tags'))).toContain('INVALID_ATTACH_TARGET');
  });

  it('reports a tag target without tagName, a table off 30818, a kind above 65535', () => {
    expect(
      issueOf((m) => delete (fieldAt(m, 1).mapTo[0] as { tagName?: string }).tagName)
    ).toContain('MISSING_TAG_NAME');
    expect(
      issueOf((m) => (fieldAt(m, 1).mapTo[0] = { kind: 1, target: 'table' } as never))
    ).toContain('INVALID_TARGET');
    expect(issueOf((m) => (fieldAt(m, 0).mapTo[0] = { kind: 70000, target: 'content' }))).toContain(
      'INVALID_KIND'
    );
  });

  it('reports two default formats and a format kind no field maps to', () => {
    const formats = [
      { id: 'a', label: 'A', kinds: [1], default: true },
      { id: 'b', label: 'B', kinds: [1, 30023], default: true },
    ];
    const found = issueOf((m) => Object.assign(m, { publishFormats: formats }));
    expect(found).toContain('MULTIPLE_DEFAULT_PUBLISH_FORMATS');
    expect(found).toContain('UNUSED_PUBLISH_FORMAT_KIND');
  });

  it('checks a manifest written in code when composing', () => {
    const code = JSON.parse(JSON.stringify(parent)) as NostrPostManifest;
    const [, , tags] = code.fields;
    if (tags) tags.attachTo = 'nope';
    expect(composeIssues(code).map((i) => i.detail)).toContain('UNKNOWN_ATTACH_TARGET');
  });

  it('forbids "constants" as a field id: rules read the constants by that name', () => {
    expect(
      issueOf((m) => (fieldAt(m, 0).id = 'constants')).filter((c) => c === 'schema').length
    ).toBeGreaterThan(0);
  });
});

describe('a package registering its part late (#651)', () => {
  it('loads manifests again', () => {
    const raw = { ...JSON.parse(JSON.stringify(parent)), lateKey: 'x' };
    expect(loadManifest(raw).issues).toEqual([]);
    const remove = registerManifestPart({ id: 'late', keys: { lateKey: { type: 'number' } } });
    expect(loadManifest(raw).issues.map((i) => i.code)).toEqual(['part']);
    remove();
    expect(loadManifest(raw).issues).toEqual([]);
  });
});

describe('references by bare id (#651)', () => {
  const address = '30078:abc:stufftr:venue';

  it('warns at each reference that is not pinned to an author', () => {
    const raw = JSON.parse(JSON.stringify(parent));
    raw.fields[0].input = { wikiEntity: 'venue', entityManifest: address };
    const warnings = loaded(raw).issues.filter((i) => i.code === 'bare-ref');
    expect(warnings.map((i) => [i.severity, i.path, i.detail])).toEqual([
      ['warning', '/fields/0/input/wikiEntity', 'venue'],
    ]);
  });

  it('still lets the manifest compose: it is a warning', () => {
    const raw = JSON.parse(JSON.stringify(parent));
    raw.fields[0].input = { wikiEntity: 'venue' };
    expect(loaded(raw).issues.every((i) => i.severity === 'warning')).toBe(true);
  });
});

describe('rules comparing an object-valued field as a whole (#651)', () => {
  const gig = (check: unknown, own?: unknown) => ({
    id: 'gig',
    version: '1',
    rules: [{ id: 'order', check }],
    fields: [
      {
        id: 'when',
        type: 'date',
        uiPlugin: 'date',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'start' }],
        ...(own ? { rules: [{ id: 'own', check: own }] } : {}),
      },
      {
        id: 'ends',
        type: 'date',
        uiPlugin: 'date',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'end' }],
      },
      {
        id: 'price',
        type: 'number',
        uiPlugin: 'number',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'p' }],
      },
    ],
  });
  const warnings = (raw: unknown) =>
    loaded(raw)
      .issues.filter((i) => i.code === 'rule-object')
      .map((i) => [i.severity, i.path, i.detail]);

  it('warns, at the rule, for each such field', () => {
    expect(warnings(gig({ '<=': [{ var: 'when' }, { var: ['ends', null] }] }))).toEqual([
      ['warning', '/rules/0/check', 'when'],
      ['warning', '/rules/0/check', 'ends'],
    ]);
    expect(warnings(gig(true, { '==': [{ var: 'when' }, 1] }))).toEqual([
      ['warning', '/fields/0/rules/0/check', 'when'],
    ]);
  });

  it('finds them nested, not when comparing a part or a number field', () => {
    expect(warnings(gig({ and: [{ '!': [{ '>': [{ var: 'when' }, 0] }] }] }))).toHaveLength(1);
    expect(warnings(gig({ '<=': [{ var: 'when.start' }, { var: 'ends.start' }] }))).toEqual([]);
    expect(warnings(gig({ '<': [{ var: 'price' }, 10] }))).toEqual([]);
    expect(warnings(gig({ '!!': [{ var: 'when' }] }))).toEqual([]);
  });
});

describe("a field's type against its plugin's (#651, #650)", () => {
  const media = { type: 'string[]' as const, input: { type: 'object' } };
  const manifest = (type: string) => ({
    id: 'm',
    version: '1',
    fields: [
      { id: 'photos', type, uiPlugin: 'media', mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }] },
    ],
  });
  const codes = (type: string) =>
    loadManifest(manifest(type), {
      plugin: (id) => (id === 'media' ? media : undefined),
    }).issues.map((i) => [i.code, i.path]);

  it('reports one value where the plugin holds a list, at load', () => {
    expect(codes('string')).toEqual([['plugin-type', '/fields/0/uiPlugin']]);
    expect(codes('string[]')).toEqual([]);
  });

  it('takes list types with maxItems', () => {
    const one = manifest('ref[]');
    (one.fields[0] as Record<string, unknown>).input = { value: { schema: { maxItems: 1 } } };
    expect(loaded(one).issues).toEqual([]);
    expect(loaded(manifest('nope[]')).issues.map((i) => i.code)).toContain('schema');
  });
});
