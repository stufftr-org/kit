export { WIKI_CONFIG_SCHEMA } from './wikiPart';
export { WIKI_ARTICLE_FIELD, wikiArticleInput } from './wikiArticleField';
export { normalizeDTag } from './normalizeDTag';
export { pageLinkValue } from './pageLink';
export {
  type EntityListRule,
  entityListFilters,
  entityListMatches,
  linkedPageTags,
} from './entityList';
export {
  type CreatedEntity,
  entityCreatorFor,
} from './creators';
// Event actions live in @stufftr/plugins, where plugins register them
export { type Action, actionsFor, registerAction } from '@stufftr/plugins/actions';
export { type ExternalIdLink, entityLinks, externalIdLink } from './externalIds';
export { linkFromTemplate, manifestLinks } from './links';

export { interpolateTemplate, templateFieldIds, templateText } from '@stufftr/manifest/template';
export { validateWikiForm } from './validate';
export type { WikiConfig, WikiLinkTemplate, WikiManifest } from './types';

export {
  type WikiEvent,
  type WikiResolverFunction,
  defaultResolver,
  collectEntityATags,
  groupByDTag,
  countContributors,
  selectNewestEntity,
} from './resolver';

export {
  checkEntityDTag,
  checkEntitySlug,
  type DTagAvailability,
  fetchEntityVersions,
} from './fetch';
// The check before publishing a wiki page: a new page's d not taken (Q23 on #698)
export {
  DEFAULT_WIKI_CHECK_MESSAGES,
  type WikiCheckMessages,
  wikiPageCheck,
} from './wikiPageCheck';
export {
  type EntityTypeAffixes,
  entityTypeAffixes,
  distinguishingFieldLabels,
  distinguishingSuggestions,
  entityDTagFor,
  entityTitleFor,
  nameFieldId,
} from './disambiguation';

export { addToFormData } from './formMerge';

export {
  WIKI_KIND,
  DEFAULT_WIKI_RELAYS,
  STANDARD_WIKI_ENVELOPE,
  STANDARD_WIKI_MANIFEST,
  manifestToWikiEvent,
  wikiEventToManifestData,
  unmappedTableRows,
  buildWikiATag,
  extractExternalIds,
  type WikiEventConfig,
} from './nip54';
export { publishWikiPage, type WikiPublishInput, type WikiPublishResult } from './publishPage';
export {
  forgetWikiPages,
  registerWikiDraft,
  type WikiPage,
  wikiDTagOf,
  wikiPageAt,
  wikiPageOf,
} from './wikiPageAt';
