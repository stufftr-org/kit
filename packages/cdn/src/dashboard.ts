/**
 * @stufftr/cdn - dashboard: pages of components as data (#696): <str-dashboard>, <str-render>. A
 * page is a manifest whose body is a json-render spec. The components of web and the domains are
 * stubs here: in the split build each loads when placed. Writing pages (`editManifest`,
 * <str-spec-editor>, checking) is `dashboard-editor`'s, so a page that only shows them doesn't
 * load the editor.
 */

import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
import '@stufftr/map/components';
import '@stufftr/plugin-payment/components';
import '@stufftr/place-review/components';
import '@stufftr/plugin-profile/components';
import '@stufftr/plugin-venue/components';
import '@stufftr/wiki/components';
import '@stufftr/web/components';
import '@stufftr/web/render';
import '@stufftr/web/app-nav';
import './chatComponents';

// Keeping a page's state between visits (`persist`, #713)
export { keepState, persistKey } from '@stufftr/local';
export { registerAddressKeeper } from '@stufftr/local/browser';
// Publishing and reading pages (kind 30078, labelled `dashboard`)
export { envelopeToEvent, eventToEnvelope, isPostType } from '@stufftr/manifest/envelopeNostr';
export { fetchManifestAt, registerManifestAt } from '@stufftr/manifest/lookup';
// What a page can place: the page's own elements too
export { type Component, listComponents } from '@stufftr/plugins/components';
// An app's menu made from its pages (<str-app-nav>, #718): components' own entries, searches
export {
  type MenuEntries,
  type MenuEntry,
  type MenuSearch,
  registerMenuEntries,
  registerMenuSearch,
} from '@stufftr/plugins/menu';
export {
  followManifestDrafts,
  manifestDrafts,
  manifestLink,
  readManifestLink,
  registerManifestOpener,
  saveManifestDraft,
} from '@stufftr/posts/browser';
export { loadEventPostType, loadManifestAt } from '@stufftr/render/byAddress';
// By subpath, not the main entry: drawing loads none of the checking (Q24 on #698)
export { loadForRender } from '@stufftr/render/load';
export { manifestMenuSearch, ownPostTypeSearch } from '@stufftr/render/manifestSearch';
export { mergePersist } from '@stufftr/render/persist';
export { type AppNavMessages, type NavPage, type NavTarget, navKey } from '@stufftr/web/app-nav';
export { DEFAULT_MANIFEST_MESSAGES, type ManifestMessages } from '@stufftr/web/manifest-messages';
export { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from '@stufftr/web/render';
