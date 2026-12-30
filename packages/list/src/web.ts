/**
 * @stufftr/list - web components
 *
 * <str-list-save> saves something to the user's lists; <str-list-view> shows lists;
 * <str-list-input> is the list field's input (`uiPlugin: "list"`). Importing this entry
 * registers the field plugin and adds Save to events made with manifests that have `lists`
 * (`StrPost`'s card, a wiki page's header, the venue view: `registerAction` at `event-header`).
 */

// First: the field without its input, as the later registration wins
import './registerList';
import { listFieldPlugin } from './listField';
import { manifestListPresets } from './core';
import { BOOKMARK_SET_KIND, BOOKMARKS_KIND, PEOPLE_SET_KIND } from './types';
import './web/listInput';
import './web/listSave';
import './web/listView';
import './listMenuItem';
// What a dashboard can place
import './components';
import { registerField } from '@stufftr/plugins/fields';
import { registerView } from '@stufftr/plugins/views';
import { registerAction } from '@stufftr/plugins/actions';

registerField({ ...listFieldPlugin, inputTagName: 'str-list-input' });

// Save on events made with manifests that name lists (posts, wiki pages, venues)
registerAction({
  id: 'str-list-save',
  place: 'event-header',
  tagName: 'str-list-save',
  takesIds: true,
  matches: (manifest) => manifestListPresets(manifest).length > 0,
});

// A post linking a list (`nostr:naddr…`) shows the list
registerView({
  id: 'str-list-view',
  target: { kinds: [BOOKMARKS_KIND, BOOKMARK_SET_KIND, PEOPLE_SET_KIND] },
  tagName: 'str-list-view',
});

export { StrListInput } from './web/listInput';
export { StrListSave } from './web/listSave';
export { StrListView } from './web/listView';
export { DEFAULT_LIST_MESSAGES, type ListMessages } from './web/listMessages';
