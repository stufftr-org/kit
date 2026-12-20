/**
 * @stufftr/cdn - dashboard: pages of components as data (#696): <str-dashboard>,
 * <str-dashboard-composer>, <str-render>. A page is a manifest whose body is a json-render spec.
 * The components of web and the domains are stubs here: in the split build each loads when placed.
 */

import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
import '@stufftr/wiki/components';
import '@stufftr/web/components';
import '@stufftr/web/render';
import '@stufftr/web/dashboard-composer';

// Publishing and reading pages (kind 30078, labelled `dashboard`)
export { envelopeToEvent, eventToEnvelope, isPostType } from '@stufftr/manifest/envelopeNostr';
// What a page can place: the page's own elements too
export { type Component, listComponents } from '@stufftr/plugins/components';
export { fetchManifestAt, loadManifestAt, registerManifestAt } from '@stufftr/render/byAddress';
// Where a page is written and published: its spec checked too (Zod loads with the check; Q24)
export { checkManifest } from '@stufftr/render/checkManifest';
// By subpath, not the main entry: drawing loads none of the checking (Q24 on #698)
export { loadForRender } from '@stufftr/render/load';
// Components changed since a page was written: warnings and migrations in an editor (Q32 on #698)
export {
  canMigrateComponent,
  migrateComponent,
  type OutdatedComponent,
  outdatedComponents,
  unchangedOutdated,
} from '@stufftr/render/outdatedComponents';
// Keeping a page's state between visits (`persist`, #713)
export { keepState, mergePersist, persistKey } from '@stufftr/render/persist';
export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from '@stufftr/web/render';
