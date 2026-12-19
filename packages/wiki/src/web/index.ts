// Entity manifests for plugins (the list field finding a venue type's lists)
// The standard wiki manifest's content field, loaded on demand
import '@stufftr/plugin-markdown/stub';
import { WIKI_KIND } from '../nip54';
import './wikiView';
// The parts of a wiki page's spec (#698)
import './wikiArticle';
import './wikiHeader';
import './wikiInfobox';
import './wikiLinks';
import './wikiSlug';
import './wikiVersions';
// What a dashboard can place
import '../components';
import { registerView } from '@stufftr/plugins/views';

// A post linking a wiki page (`nostr:naddr…`) shows the page
registerView({ id: 'str-wiki-view', target: { kinds: [WIKI_KIND] }, tagName: 'str-wiki-view' });

export { NostrWikiView } from './wikiView';
export { StrEntityList } from './entityList';
export { StrWikiArticle } from './wikiArticle';
export { StrWikiHeader } from './wikiHeader';
export { StrWikiInfobox } from './wikiInfobox';
export { StrWikiLinks } from './wikiLinks';
export { DEFAULT_WIKI_PAGE_MESSAGES, type WikiPageMessages } from './wikiPageMessages';
export { StrWikiSlug } from './wikiSlug';
export { DEFAULT_WIKI_SLUG_MESSAGES, type WikiSlugMessages } from './wikiSlugMessages';
export { StrWikiVersions } from './wikiVersions';
export { NostrWikiComposer } from './wikiComposer';
export {
  DEFAULT_WIKI_COMPOSER_MESSAGES,
  type WikiComposerMessages,
} from './wikiComposerMessages';
export {
  DEFAULT_WIKI_VIEW_MESSAGES,
  type WikiViewMessages,
} from './wikiViewMessages';
