/**
 * @stufftr/wiki - The article field's registration as the stub and the full field share it
 * (#698): `StrWikiArticle`, a page's text, meant for wiki pages and long-form articles, its view
 * without the field's label.
 */

export const WIKI_ARTICLE_FIELD = {
  id: 'wiki-article',
  type: 'string',
  fits: { kinds: [30818, 30023] },
  viewWithoutLabel: true,
} as const;
