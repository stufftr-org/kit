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
import '@stufftr/render/components';
import '@stufftr/render/web';
import '@stufftr/render/web/dashboard-composer';

// Publishing and reading pages (kind 30078, labelled `dashboard`)
export { envelopeToEvent, eventToEnvelope, isPostType } from '@stufftr/manifest/envelopeNostr';
// What a page can place: the page's own elements too
export { type Component, listComponents } from '@stufftr/plugins/components';
export {
  fetchManifestAt,
  loadForRender,
  loadManifestAt,
  registerManifestAt,
} from '@stufftr/render';
export {
  type DashboardComposerMessages,
  type DashboardMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
  DEFAULT_DASHBOARD_MESSAGES,
} from '@stufftr/render/web';
