/**
 * @stufftr/wiki - The article field's registration as the stub and the full field share it
 * (#698): `StrWikiArticle`, a page's text, its view without the field's label.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';

/** The Markdown field's input as the article's: the same props, with what the field is */
export const wikiArticleInput = (markdown: JsonSchema | undefined): JsonSchema | undefined =>
  typeof markdown === 'object'
    ? { ...markdown, description: "A wiki page's or article's text, its view without a label" }
    : markdown;

export const WIKI_ARTICLE_FIELD = {
  id: 'wiki-article',
  type: 'string',
  viewWithoutLabel: true,
} as const;
