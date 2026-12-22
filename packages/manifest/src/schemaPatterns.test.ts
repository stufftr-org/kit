import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { describe, expect, it } from 'vitest';
import { loadManifest } from './loader';
import {
  hasNestedQuantifier,
  MAX_PATTERN_LENGTH,
  patternProblem,
  unsafePatterns,
} from './schemaPatterns';
import { validateValue } from './schemaValidation';

describe('patterns from untrusted manifests (#651)', () => {
  it.each([
    '^(a+)+$',
    '(a*)*',
    '(a{1,})*',
    '(a{1,3})+',
    '((a)+)+',
    '((a+))+',
    '(?:\\d+)*x',
    '(?<n>[a-z]+)+',
    '^([a-z]+\\.)+[a-z]{2,}$',
  ])('finds a repeated group that repeats inside: %s', (pattern) => {
    expect(hasNestedQuantifier(pattern)).toBe(true);
    expect(patternProblem(pattern)).toBe('nested-quantifier');
  });

  it.each([
    '^[a-z0-9-]+$',
    '^\\d{4}-\\d{2}-\\d{2}$',
    '^(\\d{2})+$',
    '^(ab|cd)+$',
    '^https?://',
    '[(+)]+',
    '\\(a+\\)+',
    '^(?:[A-Z]{2})?$',
    '^#[0-9a-f]{6}$',
  ])('lets a common pattern run: %s', (pattern) => {
    expect(patternProblem(pattern)).toBeUndefined();
  });

  it('refuses patterns that are too long or that the validator would throw on', () => {
    expect(patternProblem('a'.repeat(MAX_PATTERN_LENGTH + 1))).toBe('too-long');
    expect(patternProblem('[')).toBe('invalid');
    // Fine without the `u` flag, a SyntaxError with it
    expect(patternProblem('\\:')).toBe('invalid');
  });

  it('finds them anywhere in a schema, also as patternProperties keys, not in data', () => {
    const schema = {
      type: 'object',
      properties: { code: { type: 'string', pattern: '(a+)+' } },
      patternProperties: { '^x-(a*)*$': {}, '^ok$': {} },
      items: [{ pattern: '[' }],
      const: { pattern: '(a+)+' },
      examples: [{ pattern: '(a+)+' }],
    };
    expect(unsafePatterns(schema)).toEqual([
      { path: '/patternProperties/^x-(a*)*$', problem: 'nested-quantifier' },
      { path: '/properties/code/pattern', problem: 'nested-quantifier' },
      { path: '/items/0/pattern', problem: 'invalid' },
    ]);
  });

  it('never runs one: the value fails with a pattern issue instead', () => {
    const started = Date.now();
    const result = validateValue(`${'a'.repeat(40)}b`, {
      type: 'string',
      pattern: '^(a+)+$',
    } as JsonSchema);
    expect(result).toEqual({ success: false, error: [{ keyword: 'pattern', location: '' }] });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(
      validateValue('abc', { type: 'string', pattern: '^[a-c]+$' } as JsonSchema).success
    ).toBe(true);
  });

  it('are an event issue at the field when the manifest loads', () => {
    const { issues } = loadManifest({
      id: 'm',
      version: '1',
      fields: [
        {
          id: 'code',
          uiPlugin: 'text',
          input: { value: { schema: { type: 'string', pattern: '^(a+)+$' } } },
          mapTo: [{ kind: 1, target: 'content' }],
        },
      ],
    });
    expect(issues).toContainEqual({
      severity: 'event',
      code: 'schema-pattern',
      path: '/fields/0/input/value/schema/pattern',
      detail: 'nested-quantifier',
    });
  });
});

describe('more forms of slow patterns (#705)', () => {
  it('refuses a repeated group whose alternatives could match the same input', () => {
    for (const pattern of ['^(a|a)+$', '^(a|ab)+$', '^(\\d|x)*$', '^(?:.|a)+$', '^(a|)+$'])
      expect(patternProblem(pattern), pattern).toBe('nested-quantifier');
  });

  it('refuses three overlapping variable repeats in a row', () => {
    for (const pattern of ['^.*.*.*.*b$', '^.*.*.*b$', '^\\w+\\d*\\w+!$', '^a+a*a+$'])
      expect(patternProblem(pattern), pattern).toBe('nested-quantifier');
  });

  it('lets alternatives starting differently and repeats that don’t overlap run', () => {
    for (const pattern of [
      '^(ab|cd)+$',
      '^(?:jpg|png|gif)$',
      '^(a|b)?$',
      '^\\d+\\s*\\w+$',
      '^[a-z]+-[a-z]+-[a-z]+$',
      '^.*@.*\\..*$',
    ])
      expect(patternProblem(pattern), pattern).toBeUndefined();
  });

  it('counts ? as varying, and an optional first atom as not deciding the alternative (#705 review)', () => {
    expect(patternProblem('^(a?a?a)+$')).toBe('nested-quantifier');
    expect(patternProblem('^(a?b|b)+$')).toBe('nested-quantifier');
    expect(patternProblem('^(a{0,2}b|b)+$')).toBe('nested-quantifier');
    expect(patternProblem('^-?\\d+(\\.\\d+)?$')).toBeUndefined();
    expect(patternProblem('^(ab|cd)+$')).toBeUndefined();
  });
});
