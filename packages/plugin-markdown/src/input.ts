/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Markdown text */
export const markdownInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      type: 'string',
    },
    minLength: {
      type: 'integer',
    },
    maxLength: {
      type: 'integer',
    },
    placeholder: {
      type: 'string',
    },
    minHeight: {
      type: 'number',
    },
    defaultMode: {
      enum: ['raw', 'wysiwyg'],
    },
  },
};
