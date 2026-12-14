import { describe, expect, it } from 'vitest';
import {
  composeIssues,
  loadIssues,
  loadManifest,
  registerManifestPart,
  resolveLoaded,
} from './loader';
import { attachedTo } from './manifestActions';
import type { NostrPostManifest } from './types';

const parent = {
  format: 2,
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

const loaded = (raw: unknown) => loadManifest(JSON.parse(JSON.stringify(raw)));

describe('extends is resolved before expansion and validation (#651)', () => {
  const child = {
    format: 2,
    id: 'review-cs',
    version: '1',
    extends: 'review',
    fields: [
      {
        id: 'rating',
        metadata: { label: 'Hodnocení' },
        input: { value: { schema: { maximum: 10 } } },
      },
      { id: 'tags', attachTo: null },
    ],
  };

  it('loads a child that overrides only a label, without asking for the rest', () => {
    const result = loaded(child);
    // Only the warning that `extends` names a bare id
    expect(result.issues.map((i) => i.code)).toEqual(['bare-ref']);
    // Nothing expanded yet: no type filled in on the partial field
    expect(result.manifest?.fields[0]).not.toHaveProperty('type');
  });

  it('merges, then checks and expands the result as one manifest', () => {
    const base = loaded(parent).manifest as NostrPostManifest;
    const merged = resolveLoaded(loaded(child).manifest as NostrPostManifest, base);
    const rating = merged.fields.find((f) => f.id === 'rating');
    expect(rating?.type).toBe('number');
    expect(rating?.uiPlugin).toBe('stars');
    expect(rating?.metadata?.label).toBe('Hodnocení');
    // The value's schema is merged per keyword
    expect(rating?.input?.value?.schema).toEqual({ minimum: 1, maximum: 10 });
    expect(rating?.input?.showNumber).toBe(true);
    // attachTo: null clears the parent's
    expect(attachedTo(merged, 'tags')).toBeUndefined();
    expect(merged.fields.find((f) => f.id === 'tags')).not.toHaveProperty('attachTo');
    // The merged manifest carries its own issues (none: `extends` is gone once merged)
    expect(loadIssues(merged)).toEqual([]);
  });

  it('checks the merged manifest, e.g. a child field without what its parent lacks', () => {
    const base = loaded(parent).manifest as NostrPostManifest;
    const extra = { ...child, fields: [{ id: 'new-field', metadata: { label: 'New' } }] };
    const merged = resolveLoaded(loaded(extra).manifest as NostrPostManifest, base);
    expect(loadIssues(merged).map((i) => [i.code, i.path])).toContainEqual(['schema', '/fields/3']);
    expect(composeIssues(merged).length).toBeGreaterThan(0);
  });

  it('loads a child whose parents were not found on its own', () => {
    const alone = resolveLoaded(loaded(child).manifest as NostrPostManifest);
    expect(alone.extends).toBeUndefined();
    expect(loadIssues(alone).some((i) => i.severity === 'event')).toBe(true);
  });
});

describe('one validator: the structure checks in loadManifest (#651)', () => {
  const issueOf = (change: (m: typeof parent) => unknown) => {
    const copy = JSON.parse(JSON.stringify(parent));
    change(copy);
    return loaded(copy).issues.map((i) => i.detail ?? i.code);
  };

  it('reports attachTo naming a missing field or itself', () => {
    expect(issueOf((m) => (m.fields[2].attachTo = 'nope'))).toContain('UNKNOWN_ATTACH_TARGET');
    expect(issueOf((m) => (m.fields[2].attachTo = 'tags'))).toContain('INVALID_ATTACH_TARGET');
  });

  it('reports a tag target without tagName, a table off 30818, a kind above 65535', () => {
    expect(issueOf((m) => delete (m.fields[1].mapTo[0] as { tagName?: string }).tagName)).toContain(
      'MISSING_TAG_NAME'
    );
    expect(
      issueOf((m) => (m.fields[1].mapTo[0] = { kind: 1, target: 'table' } as never))
    ).toContain('INVALID_TARGET');
    expect(issueOf((m) => (m.fields[0].mapTo[0] = { kind: 70000, target: 'content' }))).toContain(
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
      issueOf((m) => (m.fields[0].id = 'constants')).filter((c) => c === 'schema').length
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
    const raw = {
      ...JSON.parse(JSON.stringify(parent)),
      view: { sections: [{ id: 'reviews', add: { manifest: 'review' } }] },
    };
    raw.fields[0].input = { wikiEntity: 'venue', entityManifest: address };
    const warnings = loaded(raw).issues.filter((i) => i.code === 'bare-ref');
    expect(warnings.map((i) => [i.severity, i.path, i.detail])).toEqual([
      ['warning', '/fields/0/input/wikiEntity', 'venue'],
      ['warning', '/view/sections/0/add/manifest', 'review'],
    ]);
  });

  it('warns at a bare extends, not at a pinned one', () => {
    const child = { format: 2, id: 'c', version: '1', extends: ['review', address] };
    expect(loaded(child).issues.map((i) => [i.code, i.path])).toEqual([['bare-ref', '/extends/0']]);
  });

  it('still lets the manifest compose: it is a warning', () => {
    const raw = { ...JSON.parse(JSON.stringify(parent)), extends: undefined };
    raw.fields[0].input = { wikiEntity: 'venue' };
    expect(loaded(raw).issues.every((i) => i.severity === 'warning')).toBe(true);
  });
});

describe('rules comparing an object-valued field as a whole (#651)', () => {
  const gig = (check: unknown, own?: unknown) => ({
    format: 2,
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
    format: 2,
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
