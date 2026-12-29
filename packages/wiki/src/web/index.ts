// Entity manifests for plugins (the list field finding a venue type's lists)
// The standard wiki manifest's content field, loaded on demand
import '@stufftr/plugin-markdown/stub';
import { WIKI_KIND } from '../nip54';
// The parts of a wiki page's spec (#698)
import './wikiArticle';
import './wikiEnhance';
import './wikiHeader';
import './wikiInfobox';
import './wikiLinks';
import './wikiPage';
import './wikiSlug';
import './wikiVersions';
// What a dashboard can place
import '../components';
import { getFieldTargets } from '@stufftr/manifest/manifestMappings';
import { registerAction } from '@stufftr/plugins/actions';
import { registerView } from '@stufftr/plugins/views';

// A post linking a wiki page (`nostr:naddr…`) shows the page
registerView({ id: 'str-wiki-page', target: { kinds: [WIKI_KIND] }, tagName: 'str-wiki-page' });

// Shown where the app has AI fill (`@stufftr/ai/web`)
registerAction({
  id: 'wiki-enhance',
  place: 'event-header',
  tagName: 'str-wiki-enhance',
  matches: (manifest) =>
    manifest.fields.some((f) => getFieldTargets(f).some((t) => t.kind === WIKI_KIND)),
});

export { StrEntityList } from './entityList';
export { StrWikiArticle } from './wikiArticle';
export { StrWikiEnhance } from './wikiEnhance';
export { StrWikiHeader } from './wikiHeader';
export { StrWikiInfobox } from './wikiInfobox';
export { StrWikiLinks } from './wikiLinks';
export { StrWikiPage } from './wikiPage';
export { DEFAULT_WIKI_PAGE_MESSAGES, type WikiPageMessages } from './wikiPageMessages';
export { StrWikiSlug } from './wikiSlug';
export { DEFAULT_WIKI_SLUG_MESSAGES, type WikiSlugMessages } from './wikiSlugMessages';
export { StrWikiVersions } from './wikiVersions';
