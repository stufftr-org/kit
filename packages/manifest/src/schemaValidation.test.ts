import { describe, expect, it } from 'vitest';
import { schemaIssueText } from './schemaMessages';
import { registerSchemaDocument, validateValue } from './schemaValidation';

describe('validateValue', () => {
  it('passes a valid value', () => {
    expect(validateValue(3, { type: 'number', minimum: 1, maximum: 5 })).toEqual({
      success: true,
      data: undefined,
    });
  });

  it('gives each failing keyword with its location and limit, not the wrappers', () => {
    const result = validateValue(
      { rating: 0 },
      {
        type: 'object',
        properties: { rating: { type: 'number', minimum: 1 } },
        required: ['rating', 'venue'],
      }
    );
    expect(result).toEqual({
      success: false,
      error: [
        { keyword: 'required', location: '', limit: ['rating', 'venue'] },
        { keyword: 'minimum', location: '/rating', limit: 1 },
      ],
    });
  });

  it('resolves $ref to a registered document, without fetching', () => {
    const stop = registerSchemaDocument({
      $id: 'urn:test:defs',
      $defs: { geohash: { type: 'string', pattern: '^[0-9b-hjkmnp-z]{1,12}$' } },
    });
    const schema = { $ref: 'urn:test:defs#/$defs/geohash' };
    expect(validateValue('u2fkbc', schema).success).toBe(true);
    expect(validateValue('ABC', schema)).toEqual({
      success: false,
      error: [{ keyword: 'pattern', location: '', limit: '^[0-9b-hjkmnp-z]{1,12}$' }],
    });
    stop();
  });

  it('resolves $ref inside the schema itself', () => {
    const schema = {
      $defs: { small: { type: 'number', maximum: 3 } },
      properties: { n: { $ref: '#/$defs/small' } },
    };
    expect(validateValue({ n: 4 }, schema)).toEqual({
      success: false,
      error: [{ keyword: 'maximum', location: '/n', limit: 3 }],
    });
  });
});

describe('schemaIssueText', () => {
  it('words an issue from messages apps can translate', () => {
    expect(schemaIssueText({ keyword: 'minimum', location: '', limit: 1 })).toBe(
      'Must be at least 1'
    );
    expect(schemaIssueText({ keyword: 'required', location: '', limit: ['a', 'b'] })).toBe(
      'Required: a, b'
    );
    expect(
      schemaIssueText(
        { keyword: 'minimum', location: '', limit: 1 },
        { minimum: 'Mindestens {limit}' }
      )
    ).toBe('Mindestens 1');
    expect(schemaIssueText({ keyword: 'dependentRequired', location: '' })).toBe("Isn't valid");
  });
});

describe('a property name with % (#705)', () => {
  it('validates without throwing', () => {
    const result = validateValue({ '100%': 5 }, {
      type: 'object',
      properties: { '100%': { type: 'number', maximum: 1 } },
    } as never);
    expect(result.success).toBe(false);
  });
});
