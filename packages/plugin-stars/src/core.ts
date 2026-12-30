/**
 * @stufftr/plugin-stars - Core
 *
 * Star rating plugin: validation, serialization, config.
 * No DOM dependencies — safe for SSR/Node.
 */

import { checked } from '@stufftr/plugins/checks';
import { schemaNumber } from '@stufftr/manifest/valueSchema';
import { starsInput } from './input';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';

export interface StarsPluginConfig {
  step?: number;
  showNumber?: boolean;
}

/** A rating's range: its schema's `minimum` and `maximum`, default 1 to 5 */
export const starsRange = (field?: PostField | null): { min: number; max: number } => ({
  min: (field && schemaNumber(field, 'minimum')) ?? 1,
  max: (field && schemaNumber(field, 'maximum')) ?? 5,
});

export const starsPlugin: FieldPlugin = {
  input: starsInput,
  id: 'stars',
  type: 'number',

  check: checked((value: unknown, field: PostField): Result<void, ValidationError> => {
    if (typeof value !== 'number') {
      return {
        success: false,
        error: {
          field: field.id,
          message: 'Rating must be a number',
          code: 'INVALID_TYPE',
        },
      };
    }

    const config = (field.input as StarsPluginConfig) || {};
    const { min, max } = starsRange(field);
    const step = config.step && config.step > 0 ? config.step : undefined;

    if (value < min || value > max) {
      return {
        success: false,
        error: {
          field: field.id,
          message: `Rating must be between ${min} and ${max}`,
          code: 'OUT_OF_RANGE',
        },
      };
    }

    if (step) {
      const snapped = min + Math.round((value - min) / step) * step;
      if (Math.abs(snapped - value) > 1e-8) {
        return {
          success: false,
          error: {
            field: field.id,
            message: `Rating must use step ${step}`,
            code: 'INVALID_VALUE',
          },
        };
      }
    }

    return { success: true, data: undefined };
  }),

  jsonSchema: (field: PostField) => {
    const { min, max } = starsRange(field);
    return {
      type: 'number',
      description: `From ${min} to ${max}, only as the author rates it: never a judgement of your own`,
    };
  },

  formatValue: (value: unknown, field?: PostField): string => {
    if (typeof value !== 'number') return '0';
    const { max } = starsRange(field);
    if (max > 5) return `${value}/${max}`;
    const full = Math.round(value);
    return '★'.repeat(full) + '☆'.repeat(Math.max(0, max - full));
  },

  serializeValue: (value: unknown, field?: PostField): string => {
    const num = typeof value === 'number' ? value : 0;
    const { max } = starsRange(field);
    return `${num.toString()}/${max}`;
  },

  deserializeValue: (raw: string): unknown => {
    // Parse "3/5" or plain "3"
    if (raw.includes('/')) {
      return Number(raw.split('/')[0]);
    }
    return Number(raw);
  },
};
