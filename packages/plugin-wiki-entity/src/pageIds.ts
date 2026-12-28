/**
 * @stufftr/plugin-wiki-entity - Finding an entity's page by the ids (`i` tags) and links (`r` tags)
 * it has
 */

import { isWebUrl } from '@stufftr/core/helpers/url';
import { WIKI_KIND, type WikiEvent } from '@stufftr/wiki';

/** The filters for the pages with one of `ids`; a link may be an id of the page too */
export const pageFilters = (ids: string[]) => {
  const links = ids.filter(isWebUrl);
  return [
    ...(ids.length ? [{ kinds: [WIKI_KIND], '#i': ids }] : []),
    ...(links.length ? [{ kinds: [WIKI_KIND], '#r': links }] : []),
  ];
};

/** The ids and links a page has */
export const pageIds = (page: WikiEvent): string[] =>
  page.tags.flatMap(([name, id]) => ((name === 'i' || name === 'r') && id ? [id] : []));
