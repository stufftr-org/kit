import { checkResult } from '@stufftr/plugins/checks';
import type { PostField } from '@stufftr/plugins/types';
/**
 * Unit tests for hashtag plugin core
 */
import { describe, expect, it } from 'vitest';
import {
  extractFromText,
  extractHashtags,
  hashtagActions,
  hashtagPlugin,
  normalizeTag,
} from './core';

const requireMethod = <T>(method: T | undefined, methodName: string): T => {
  if (!method) {
    throw new Error(`${methodName} is not implemented`);
  }
  return method;
};

describe('normalizeTag', () => {
  it('should lowercase tags', () => {
    expect(normalizeTag('NoStr')).toBe('nostr');
  });

  it('should remove leading #', () => {
    expect(normalizeTag('#bitcoin')).toBe('bitcoin');
    expect(normalizeTag('###bitcoin')).toBe('bitcoin');
  });

  it('should remove special characters', () => {
    expect(normalizeTag('hello@world')).toBe('helloworld');
  });

  it('should preserve hyphens and unicode', () => {
    expect(normalizeTag('web-3')).toBe('web-3');
    expect(normalizeTag('café')).toBe('café');
  });

  it('should trim whitespace', () => {
    expect(normalizeTag('  nostr  ')).toBe('nostr');
  });
});

describe('extractHashtags', () => {
  it('leaves out numbers, e.g. "Volume #1"', () => {
    expect(extractHashtags('AMORE ET MORTE #1, #2026 #death-metal')).toEqual(['death-metal']);
  });

  it('should extract hashtags from text', () => {
    const tags = extractHashtags('Check out #nostr and #bitcoin!');
    expect(tags).toEqual(['nostr', 'bitcoin']);
  });

  it('should handle no hashtags', () => {
    const tags = extractHashtags('No tags here');
    expect(tags).toEqual([]);
  });

  it('should deduplicate tags', () => {
    const tags = extractHashtags('#nostr #bitcoin #NOSTR #Bitcoin');
    expect(tags).toEqual(['nostr', 'bitcoin']);
  });

  it('should handle unicode hashtags', () => {
    const tags = extractHashtags('Testing #café and #日本語');
    expect(tags.length).toBeGreaterThan(0);
  });

  it('should handle hashtags at start and end', () => {
    const tags = extractHashtags('#start middle #end');
    expect(tags).toEqual(['start', 'end']);
  });

  it('should handle multiple # symbols', () => {
    const tags = extractHashtags('###nostr');
    expect(tags).toContain('nostr');
  });
});

describe('hashtagPlugin.validate', () => {
  const validate = (value: unknown, f: Parameters<typeof checkResult>[2]) =>
    checkResult(hashtagPlugin, value, f);

  const field: PostField = {
    id: 'hashtags',
    type: 'string[]',
    uiPlugin: 'hashtag',
    mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
  };

  it('should validate array of strings', () => {
    const result = validate(['nostr', 'bitcoin'], field);
    expect(result.success).toBe(true);
  });

  it('should reject non-array values', () => {
    const result = validate('not-an-array', field);
    expect(result.success).toBe(false);
  });

  it('should reject arrays with non-string values', () => {
    const result = validate(['valid', 123, 'tags'], field);
    expect(result.success).toBe(false);
  });

  it('should reject empty string tags', () => {
    const result = validate(['valid', '', 'tags'], field);
    expect(result.success).toBe(false);
  });

  it('should enforce maxTags limit', () => {
    const fieldWithLimit: PostField = {
      ...field,
      input: { value: { schema: { maxItems: 3 } } },
    };
    const result = validate(['tag1', 'tag2', 'tag3', 'tag4'], fieldWithLimit);
    expect(result.success).toBe(false);
  });

  it('should accept up to maxTags', () => {
    const fieldWithLimit: PostField = {
      ...field,
      input: { value: { schema: { maxItems: 3 } } },
    };
    const result = validate(['tag1', 'tag2', 'tag3'], fieldWithLimit);
    expect(result.success).toBe(true);
  });

  it('should use default maxTags of 20', () => {
    const manyTags = Array.from({ length: 21 }, (_, i) => `tag${i}`);
    const result = validate(manyTags, field);
    expect(result.success).toBe(false);
  });

  it('should accept empty array', () => {
    const result = validate([], field);
    expect(result.success).toBe(true);
  });
});

describe('hashtagPlugin.serializeValue', () => {
  const serializeValue = requireMethod(
    hashtagPlugin.serializeValue,
    'hashtagPlugin.serializeValue'
  );

  it('should serialize array to comma-separated string', () => {
    const result = serializeValue(['nostr', 'bitcoin', 'web3']);
    expect(result).toBe('nostr,bitcoin,web3');
  });

  it('should handle empty array', () => {
    const result = serializeValue([]);
    expect(result).toBe('');
  });

  it('should stringify non-array values', () => {
    const result = serializeValue('single-tag');
    expect(result).toBe('single-tag');
  });
});

describe('hashtagPlugin.deserializeValue', () => {
  const deserializeValue = requireMethod(
    hashtagPlugin.deserializeValue,
    'hashtagPlugin.deserializeValue'
  );

  const field: PostField = {
    id: 'hashtags',
    type: 'string[]',
    uiPlugin: 'hashtag',
    mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
  };

  it('should deserialize comma-separated string to array', () => {
    const result = deserializeValue('nostr,bitcoin,web3', field);
    expect(result).toEqual(['nostr', 'bitcoin', 'web3']);
  });

  it('should return empty array for empty string', () => {
    const result = deserializeValue('', field);
    expect(result).toEqual([]);
  });

  it('should normalize tags during deserialization', () => {
    const result = deserializeValue('NoStr,#Bitcoin,WEB-3', field);
    expect(result).toEqual(['nostr', 'bitcoin', 'web-3']);
  });
});

describe('hashtag-extract (field action)', () => {
  const field: PostField = {
    id: 'hashtags',
    type: 'string[]',
    uiPlugin: 'hashtag',
    mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
  };

  it('does nothing when the field is attached to no text', () => {
    expect(extractFromText({ body: 'Hello #nostr' }, field)).toEqual({});
  });

  it('reads the text the field is attached to', () => {
    expect(extractFromText({ body: 'Hello #nostr #bitcoin' }, field, 'body')).toEqual({
      hashtags: ['nostr', 'bitcoin'],
    });
    expect(hashtagActions[0].run({ formData: { body: '#a' }, field, from: 'body' })).toEqual({
      hashtags: ['a'],
    });
  });
});

describe('extractFrom (#951)', () => {
  it('reads the text it names, for a field with its own input', () => {
    const field = { id: 'tags', input: { extractFrom: 'about' } } as unknown as PostField;
    expect(extractFromText({ about: 'Loud #doom', tags: ['metal'] }, field)).toEqual({
      tags: ['metal', 'doom'],
    });
  });
});
