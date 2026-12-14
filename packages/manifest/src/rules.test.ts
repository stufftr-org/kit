import { describe, expect, it } from 'vitest';
import shared from './jsonLogicTests.json';
import { checkRule, evaluateRule, RULE_OPERATORS } from './rules';

// [rule, data, expected]; the first entry says where they come from
const cases = (shared as unknown[]).filter((entry): entry is unknown[] => Array.isArray(entry));

describe("JSON Logic's shared tests for the subset", () => {
  it('cover every operator', () => {
    const used = new Set(JSON.stringify(cases.map(([rule]) => rule)).match(/"[^"]+":/g));
    for (const operator of RULE_OPERATORS) expect(used).toContain(`${JSON.stringify(operator)}:`);
  });

  it.each(cases.map(([rule, data, expected]) => [JSON.stringify(rule), rule, data, expected]))(
    '%s',
    (_name, rule, data, expected) => {
      expect(evaluateRule(rule, data)).toEqual({ success: true, data: expected });
    }
  );
});

describe('rules', () => {
  it('read field values and constants', () => {
    const rule = { '<=': [{ var: 'min' }, { var: 'max' }] };
    expect(evaluateRule(rule, { min: 1, max: 5 })).toEqual({ success: true, data: true });
    expect(
      evaluateRule({ '*': [{ var: 'constants.weight' }, 4] }, { constants: { weight: 0.5 } })
    ).toEqual({ success: true, data: 2 });
  });

  it("read own values only, not the prototype's (#651)", () => {
    for (const path of [
      'constructor',
      'toString',
      'a.constructor',
      'a.__proto__',
      'a.hasOwnProperty',
    ]) {
      expect(evaluateRule({ var: [path, 'none'] }, { a: { b: 1 } })).toEqual({
        success: true,
        data: 'none',
      });
    }
    expect(evaluateRule({ var: 'a.b' }, { a: { b: 1 } })).toEqual({ success: true, data: 1 });
    expect(evaluateRule({ var: 'list.1' }, { list: ['x', 'y'] })).toEqual({
      success: true,
      data: 'y',
    });
    expect(evaluateRule({ var: 'list.length' }, { list: ['x', 'y'] })).toEqual({
      success: true,
      data: 2,
    });
  });

  it('refuse operators outside the subset, also nested, without evaluating', () => {
    const error = { code: 'unknown-operator', operator: 'map' };
    expect(evaluateRule({ map: [[1, 2], { var: '' }] })).toEqual({ success: false, error });
    expect(checkRule({ if: [true, { substr: ['abc', 1] }] })).toEqual({
      success: false,
      error: { code: 'unknown-operator', operator: 'substr' },
    });
    expect(checkRule({ constructor: [] }).success).toBe(false);
  });

  it('keep JSON that is not an operation as it is', () => {
    expect(evaluateRule({ a: 1, b: 2 })).toEqual({ success: true, data: { a: 1, b: 2 } });
    expect(evaluateRule([1, { '+': [1, 1] }])).toEqual({ success: true, data: [1, 2] });
  });
});
