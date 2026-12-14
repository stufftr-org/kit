import { describe, expect, it } from 'vitest';
import { validateFormData } from './coordinator';
import { manifestRules, ruleErrors } from './manifestRules';
import type { NostrPostManifest } from './types';

const manifest: NostrPostManifest = {
  id: 'gig',
  version: '1',
  constants: { maxPrice: 100 },
  rules: [
    {
      id: 'endAfterStart',
      check: { '<=': [{ var: 'start' }, { var: 'end' }] },
      metadata: { message: 'The end comes after the start' },
    },
  ],
  fields: [
    {
      id: 'start',
      type: 'number',
      uiPlugin: 'number',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'start' }],
    },
    {
      id: 'end',
      type: 'number',
      uiPlugin: 'number',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'end' }],
    },
    {
      id: 'price',
      type: 'number',
      uiPlugin: 'number',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'price' }],
      rules: [
        {
          id: 'underMax',
          check: { '<=': [{ var: 'price' }, { var: 'constants.maxPrice' }] },
          metadata: { message: 'At most 100' },
        },
      ],
    },
  ],
};

describe('manifest rules', () => {
  it("collects the fields' own rules once, marked with their field", () => {
    expect(manifestRules(manifest).map((r) => [r.id, r.field])).toEqual([
      ['endAfterStart', undefined],
      ['underMax', 'price'],
    ]);
    const loaded = { ...manifest, rules: manifestRules(manifest) };
    expect(manifestRules(loaded)).toHaveLength(2);
  });

  it('reports the rules a post breaks, at their field, with their message', () => {
    expect(ruleErrors(manifest, { start: 1, end: 2, price: 50 })).toEqual([]);
    expect(ruleErrors(manifest, { start: 3, end: 2, price: 150 })).toEqual([
      { field: '', message: 'The end comes after the start', code: 'RULE' },
      { field: 'price', message: 'At most 100', code: 'RULE' },
    ]);
  });

  it("skips a field's own rules while the field is empty, not the manifest's (#651)", () => {
    for (const price of [undefined, null, '', []]) {
      expect(ruleErrors(manifest, { start: 1, end: 2, price })).toEqual([]);
    }
    expect(ruleErrors(manifest, { start: 3, end: 2 }).map((e) => e.field)).toEqual(['']);
    expect(ruleErrors(manifest, { start: 1, end: 2, price: 0 })).toEqual([]);
  });

  it('fails a rule it cannot evaluate', () => {
    const broken = { ...manifest, rules: [{ id: 'x', check: { nope: [] } }] };
    expect(ruleErrors(broken, { price: 1 })).toContainEqual(
      expect.objectContaining({ code: 'RULE_INVALID' })
    );
  });

  it('runs in validateFormData after the values', () => {
    const result = validateFormData(manifest, { start: 3, end: 2 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.map((e) => e.code)).toEqual(['RULE']);
  });
});
