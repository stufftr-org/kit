import { describe, expect, it } from 'vitest';
import { canCompose, loadManifest, loadManifestJson, registerManifestPart } from './loader';

const review = (extra: Record<string, unknown> = {}, field: Record<string, unknown> = {}) => ({
  format: 2,
  id: 'review',
  version: '1.0.0',
  fields: [
    {
      id: 'rating',
      uiPlugin: 'stars',
      input: { value: { schema: { type: 'number', minimum: 1, maximum: 5 } }, showNumber: true },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'rating' }],
      ...field,
    },
  ],
  ...extra,
});

describe('loadManifest', () => {
  it('reads format 2 only', () => {
    expect(loadManifest({ ...review(), format: undefined }).issues).toEqual([
      { severity: 'fatal', code: 'format', path: '/format' },
    ]);
    expect(loadManifestJson('not json').manifest).toBeUndefined();
    const loaded = loadManifest(review());
    expect(loaded.issues).toEqual([]);
    expect(canCompose(loaded)).toBe(true);
  });

  it('fills a field type in from its schema', () => {
    expect(loadManifest(review()).manifest?.fields[0]?.type).toBe('number');
    const geo = review(
      {},
      { input: { value: { schema: { $ref: 'https://stufftr.org/format/2/defs#/$defs/geo' } } } }
    );
    expect(loadManifest(geo).manifest?.fields[0]?.type).toBe('geo');
  });

  it('warns when a field has a type and a schema of its own', () => {
    expect(loadManifest(review({}, { type: 'number' })).issues).toEqual([
      { severity: 'warning', code: 'type-and-schema', path: '/fields/0' },
    ]);
  });

  it('refuses composing when what changes the events is wrong, not for labels', () => {
    const noList = loadManifest(review({}, { mapTo: { kind: 1, target: 'content' } }));
    expect(noList.issues.some((i) => i.path === '/fields/0/mapTo' && i.severity === 'event')).toBe(
      true
    );
    expect(canCompose(noList)).toBe(false);
    const badLabel = loadManifest(review({}, { metadata: { label: 3 } }));
    expect(badLabel.issues.map((i) => i.severity)).toEqual(['presentation']);
    expect(canCompose(badLabel)).toBe(true);
  });

  it("collects fields' rules, marked with their field, and checks them", () => {
    const rule = { id: 'top', check: { '<=': [{ var: 'rating' }, { var: 'constants.max' }] } };
    const loaded = loadManifest(review({ constants: { max: 4 } }, { rules: [rule] }));
    expect(loaded.manifest?.rules).toEqual([{ ...rule, field: 'rating' }]);
    const bad = loadManifest(review({ rules: [{ id: 'x', check: { map: [] } }] }));
    expect(bad.issues).toEqual([
      { severity: 'event', code: 'rule', path: '/rules/0/check', detail: 'map' },
    ]);
  });

  it('finds duplicate ids, also aggregation names across sections', () => {
    const view = {
      sections: [
        { id: 'a', label: 'A', aggregate: [{ op: 'count', as: 'n' }] },
        { id: 'b', label: 'B', aggregate: [{ op: 'count', as: 'n' }] },
      ],
    };
    expect(loadManifest(review({ view })).issues).toEqual([
      { severity: 'presentation', code: 'duplicate-id', path: '/view/sections', detail: 'n' },
    ]);
  });

  it("checks a plugin's type and static input against its contract", () => {
    const plugin = () => ({
      type: 'number' as const,
      input: { type: 'object', properties: { showNumber: { type: 'boolean' } } },
    });
    expect(
      loadManifest(
        review({}, { input: { showNumber: 'yes', value: { schema: { type: 'number' } } } }),
        { plugin }
      ).issues
    ).toEqual([
      {
        severity: 'presentation',
        code: 'plugin-input',
        path: '/fields/0/input/showNumber',
        keyword: 'type',
        limit: 'boolean',
      },
    ]);
    const text = () => ({ type: 'string' as const });
    expect(loadManifest(review(), { plugin: text }).issues).toEqual([
      { severity: 'event', code: 'plugin-type', path: '/fields/0/uiPlugin' },
    ]);
  });

  it("checks packages' keys, keeps unknown ones", () => {
    const stop = registerManifestPart({
      id: 'list',
      keys: { listType: { type: 'string' } },
      severity: 'presentation',
    });
    const loaded = loadManifest(review({ listType: 3, somethingNew: { a: 1 } }));
    expect(loaded.issues.map((i) => [i.code, i.path, i.detail])).toEqual([
      ['part', '/listType', 'list'],
    ]);
    expect(loaded.manifest).toHaveProperty('somethingNew', { a: 1 });
    stop();
  });
});
