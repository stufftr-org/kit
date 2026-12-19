/**
 * User-facing text of <str-completing-textarea> (suggestions while typing, e.g. `@` mentions),
 * with English defaults. A field's `completionMessages` override it.
 */

export interface CompletionMessages {
  /** While a plugin looks for what was typed */
  completionSearching: string;
  /** Nothing found for what was typed */
  completionNone: (query: string) => string;
  /** The caret is at a mention picked before: whom it names (the start of their key follows) */
  mentionOf: (name: string, key: string) => string;
}

export const DEFAULT_COMPLETION_MESSAGES: CompletionMessages = {
  completionSearching: 'Searching…',
  completionNone: (query) => `Nothing found for “${query}”`,
  mentionOf: (name, key) => `${name} is mentioned (${key})`,
};
