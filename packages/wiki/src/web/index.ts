// Entity manifests for plugins (the list field finding a venue type's lists)
// The standard wiki manifest's content field, loaded on demand
import '@stufftr/plugin-markdown/stub';
import { WIKI_KIND } from '../nip54';
import './wikiView';
// What a dashboard can place
import '../components';
import { registerView } from '@stufftr/plugins/views';

// A post linking a wiki page (`nostr:naddr…`) shows the page
registerView({ id: 'str-wiki-view', target: { kinds: [WIKI_KIND] }, tagName: 'str-wiki-view' });

export { NostrWikiView } from './wikiView';
export { StrEntityList } from './entityList';
export { NostrWikiComposer } from './wikiComposer';
export {
  DEFAULT_WIKI_COMPOSER_MESSAGES,
  type WikiComposerMessages,
} from './wikiComposerMessages';
export {
  DEFAULT_WIKI_VIEW_MESSAGES,
  type WikiViewMessages,
} from './wikiViewMessages';
