import { checked } from '@stufftr/plugins/checks';
import { identifierInput } from './input';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';

export interface IdentifierPluginConfig {
  prefix?: string;
}

const getPrefix = (field?: PostField): string | undefined => {
  const input = (field?.input as IdentifierPluginConfig | undefined) ?? {};
  const prefix = input.prefix?.trim().toLowerCase();
  return prefix || undefined;
};

const splitIdentifier = (value: string): { prefix?: string; body: string } => {
  const separatorIndex = value.indexOf(':');
  if (separatorIndex === -1) {
    return { body: value.trim() };
  }

  return {
    prefix: value.slice(0, separatorIndex).trim().toLowerCase(),
    body: value.slice(separatorIndex + 1).trim(),
  };
};

const normalizeIdentifier = (value: unknown, field?: PostField): string => {
  if (typeof value !== 'string') return '';

  const trimmed = value.trim();
  if (!trimmed) return '';

  const expectedPrefix = getPrefix(field);
  if (!expectedPrefix) return trimmed;

  const parts = splitIdentifier(trimmed);
  if (!parts.body) return '';
  return `${expectedPrefix}:${parts.body}`;
};

export const identifierPlugin: FieldPlugin = {
  input: identifierInput,
  id: 'identifier',
  type: 'string',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    if (typeof value !== 'string') {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Identifier must be a string',
          code: 'INVALID_TYPE',
        },
      };
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return { success: true, data: undefined };
    }

    const expectedPrefix = getPrefix(field);
    if (!expectedPrefix) {
      return { success: true, data: undefined };
    }

    const parts = splitIdentifier(trimmed);
    if (parts.prefix && parts.prefix !== expectedPrefix) {
      return {
        success: false,
        error: {
          field: field.id,
          message: `Identifier must use prefix ${expectedPrefix}:`,
          code: 'INVALID_PREFIX',
        },
      };
    }

    if (!parts.body) {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Identifier value cannot be empty',
          code: 'EMPTY_IDENTIFIER',
        },
      };
    }

    return { success: true, data: undefined };
  }),

  serializeValue: (value: unknown, field?: PostField): string => normalizeIdentifier(value, field),

  deserializeValue: (raw: string): unknown => raw,

  /** With a prefix, the tag that has it: a product's `gtin:…` and `ean:…` are all `i` tags (#752) */
  resolveFromTags: (tags: string[][], field: PostField): unknown => {
    const prefix = getPrefix(field);
    if (!prefix) return undefined;
    const names = field.mapTo.flatMap((t) => (t.target === 'tag' && t.tagName ? [t.tagName] : []));
    const own = tags.find(
      ([name = '', value = '']) => names.includes(name) && splitIdentifier(value).prefix === prefix
    );
    return own?.[1] ?? null;
  },

  jsonSchema: (field: PostField) => {
    const prefix = getPrefix(field);
    return prefix ? { type: 'string', description: `As ${prefix}:<id>` } : { type: 'string' };
  },

  formatValue: (value: unknown): string => (typeof value === 'string' ? value : ''),
};
