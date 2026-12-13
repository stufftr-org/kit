/**
 * @stufftr/plugin-stars - Core
 *
 * Star rating plugin: validation, serialization, config.
 * No DOM dependencies — safe for SSR/Node.
 */

import { starsInput } from './input';
import type { FieldPlugin, PostField, Result, ValidationError } from '@stufftr/plugins/types';

export interface StarsPluginConfig {
  min?: number;
  max?: number;
  step?: number;
  showNumber?: boolean;
}

export const starsPlugin: FieldPlugin = {
  input: starsInput,
  id: 'stars',
  type: 'number',

  validate: (value: unknown, field: PostField): Result<void, ValidationError> => {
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

    const config = (field.metadata as StarsPluginConfig) || {};
    const min = config.min ?? 1;
    const max = config.max ?? 5;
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
  },

  jsonSchema: (field: PostField) => {
    const config = (field.metadata as StarsPluginConfig) || {};
    return { type: 'number', description: `From ${config.min ?? 1} to ${config.max ?? 5}` };
  },

  formatValue: (value: unknown): string => {
    if (typeof value !== 'number') return '0';
    const max = 5;
    return '★'.repeat(value) + '☆'.repeat(Math.max(0, max - value));
  },

  serializeValue: (value: unknown, field?: PostField): string => {
    const num = typeof value === 'number' ? value : 0;
    const config = (field?.metadata as StarsPluginConfig) || {};
    const max = config.max ?? 5;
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
