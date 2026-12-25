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
import '@stufftr/plugin-venue/components';
import '@stufftr/wiki/components';
import '@stufftr/web/components';
import '@stufftr/web/render';

// Publishing and reading pages (kind 30078, labelled `dashboard`)
export { envelopeToEvent, eventToEnvelope, isPostType } from '@stufftr/manifest/envelopeNostr';
export { fetchManifestAt, registerManifestAt } from '@stufftr/manifest/lookup';
// What a page can place: the page's own elements too
export { type Component, listComponents } from '@stufftr/plugins/components';
export { loadEventPostType, loadManifestAt } from '@stufftr/render/byAddress';
// By subpath, not the main entry: drawing loads none of the checking (Q24 on #698)
export { loadForRender } from '@stufftr/render/load';
// Keeping a page's state between visits (`persist`, #713)
export { keepState, mergePersist, persistKey } from '@stufftr/render/persist';
export { type DashboardMessages, DEFAULT_DASHBOARD_MESSAGES } from '@stufftr/web/render';
