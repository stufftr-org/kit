/** @stufftr/wiki/react - Wiki pages (NIP-54) as React components */

import { strComponent } from '@stufftr/ui/react';
import type { StrEntityList } from './web/entityList';
import type { StrWikiArticle as StrWikiArticleElement } from './web/wikiArticle';
import type { StrWikiEnhance as StrWikiEnhanceElement } from './web/wikiEnhance';
import type { StrWikiHeader as StrWikiHeaderElement } from './web/wikiHeader';
import type { StrWikiInfobox as StrWikiInfoboxElement } from './web/wikiInfobox';
import type { StrWikiLinks as StrWikiLinksElement } from './web/wikiLinks';
import type { StrWikiPage as StrWikiPageElement } from './web/wikiPage';
import type { StrWikiSlug as StrWikiSlugElement } from './web/wikiSlug';
import type { StrWikiVersions as StrWikiVersionsElement } from './web/wikiVersions';

/** A wiki page: its article, infobox, versions and what links to it */
export const StrWikiPage = /* @__PURE__ */ strComponent<StrWikiPageElement>(
  'str-wiki-page',
  () => import('./web/wikiPage')
);

/** A page’s text */
export const StrWikiArticle = /* @__PURE__ */ strComponent<StrWikiArticleElement>(
  'str-wiki-article',
  () => import('./web/wikiArticle')
);

/** A page’s title and actions */
export const StrWikiHeader = /* @__PURE__ */ strComponent<StrWikiHeaderElement>(
  'str-wiki-header',
  () => import('./web/wikiHeader')
);

/** “Enhance with AI” on a page, in apps with AI fill */
export const StrWikiEnhance = /* @__PURE__ */ strComponent<StrWikiEnhanceElement>(
  'str-wiki-enhance',
  () => import('./web/wikiEnhance')
);

/** A page’s facts */
export const StrWikiInfobox = /* @__PURE__ */ strComponent<StrWikiInfoboxElement>(
  'str-wiki-infobox',
  () => import('./web/wikiInfobox')
);

/** The pages and posts that link to a page */
export const StrWikiLinks = /* @__PURE__ */ strComponent<StrWikiLinksElement>(
  'str-wiki-links',
  () => import('./web/wikiLinks')
);

/** A new page’s address, and whether it is taken */
export const StrWikiSlug = /* @__PURE__ */ strComponent<StrWikiSlugElement>(
  'str-wiki-slug',
  () => import('./web/wikiSlug')
);

/** A page’s versions by different authors */
export const StrWikiVersions = /* @__PURE__ */ strComponent<StrWikiVersionsElement>(
  'str-wiki-versions',
  () => import('./web/wikiVersions')
);

/** The wiki pages of a type, e.g. all venues */
export const StrEntities = /* @__PURE__ */ strComponent<StrEntityList>(
  'str-entity-list',
  () => import('./web/entityList')
);
