/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Markdown text */
export const markdownInput: JsonSchema = {
  type: 'object',
  description: 'Formatted text, written in Markdown or in a formatted editor',
  additionalProperties: false,
  properties: {
    value: {
      type: 'string',
    },
    minHeight: {
      description: "The editor's least height, in pixels (default 200)",
      type: 'number',
    },
    defaultMode: {
      description: 'The editor it starts in: `wysiwyg` (formatted) or `raw` (Markdown)',
      enum: ['raw', 'wysiwyg'],
    },
  },
};
