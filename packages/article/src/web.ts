/**
 * @stufftr/article/web
 *
 * Importing this module defines <str-article> (one article by address) and makes it the kind
 * view of 30023 (`registerView`, `@stufftr/plugins/views`): a post linking an article shows it.
 */

// The article manifest's fields, loaded on demand
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-markdown/stub';
import { ARTICLE_KIND } from './articleManifest';

import './web/article';
// What a dashboard can place
import './components';
import { registerView } from '@stufftr/plugins/views';

registerView({ id: 'str-article', target: { kinds: [ARTICLE_KIND] }, tagName: 'str-article' });

export { NostrArticle } from './web/article';
