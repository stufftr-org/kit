/**
 * @stufftr/plugin-markdown - Core
 *
 * Markdown editor plugin: validation, serialization.
 * No DOM dependencies — safe for SSR/Node.
 */

import { checked } from '@stufftr/plugins/checks';
import { schemaNumber } from '@stufftr/manifest/valueSchema';
import { markdownInput } from './input';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';

export interface MarkdownPluginConfig {
  /** Editor min height in px (default: 200) */
  minHeight?: number;
  /** The editor it starts in: 'wysiwyg' (formatted, default) or 'raw' (Markdown) */
  defaultMode?: 'raw' | 'wysiwyg';
}

export const markdownPlugin: FieldPlugin = {
  input: markdownInput,
  id: 'markdown',
  type: 'string',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    if (typeof value !== 'string') {
      if (field.required) {
        return {
          success: false,
          error: {
            field: field.id,
            message: 'Content is required',
            code: 'REQUIRED',
          },
        };
      }
      return { success: true, data: undefined };
    }

    const min = schemaNumber(field, 'minLength') ?? 0;
    const max = schemaNumber(field, 'maxLength');

    if (value.length < min) {
      return {
        success: false,
        error: {
          field: field.id,
          message: `Content must be at least ${min} characters`,
          code: 'TOO_SHORT',
        },
      };
    }

    if (max && value.length > max) {
      return {
        success: false,
        error: {
          field: field.id,
          message: `Content must be at most ${max} characters`,
          code: 'TOO_LONG',
        },
      };
    }

    return { success: true, data: undefined };
  }),

  jsonSchema: () => ({ type: 'string', description: 'Markdown' }),

  formatValue: (value: unknown): string => {
    return typeof value === 'string' ? value : '';
  },

  serializeValue: (value: unknown): string => {
    return typeof value === 'string' ? value : '';
  },

  deserializeValue: (raw: string): unknown => {
    return raw;
  },
};
