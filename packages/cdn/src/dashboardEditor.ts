/**
 * @stufftr/cdn - dashboard-editor: writing pages of components (#696, #697):
 * <str-dashboard-composer> and <str-spec-editor>, checking a page before publishing, and warnings
 * about components changed since it was written. It loads `dashboard`'s elements (the composer
 * previews with <str-dashboard>); their names are exported by `dashboard`. A page that only shows
 * pages loads `dashboard` alone.
 */

import './dashboard';
import '@stufftr/web/dashboard-composer';
import '@stufftr/web/spec-editor';

// Where a page is written and published: its spec checked too (Zod loads with the check; Q24)
export { checkManifest } from '@stufftr/render/checkManifest';
// Components changed since a page was written: warnings and migrations in an editor (Q32 on #698)
export {
  canMigrateComponent,
  migrateComponent,
  type OutdatedComponent,
  outdatedComponents,
  unchangedOutdated,
} from '@stufftr/render/outdatedComponents';
export {
  type DashboardComposerMessages,
  DEFAULT_DASHBOARD_COMPOSER_MESSAGES,
} from '@stufftr/web/dashboard-composer';
export { DEFAULT_SPEC_EDITOR_MESSAGES, type SpecEditorMessages } from '@stufftr/web/spec-editor';
