/**
 * @stufftr/cdn - dashboard-editor: writing pages and post types (#696, #697, Q40.2 on #560). A
 * manifest is written as a post of the manifest form: `editManifest(post, manifest?)` makes a
 * `<str-post>` its editor (a `<str-post mode="edit">` given a manifest's own event does
 * it by itself); its body is the spec field (<str-spec-editor>, checks, "Migrate", publishing
 * post types placed inline). It loads `dashboard`'s elements (preview a page with
 * <str-dashboard>); their names are exported by `dashboard`. A page that only shows pages loads
 * `dashboard` alone.
 */

import './dashboard';
import '@stufftr/web/built-in-fields';
import '@stufftr/plugin-spec/web';
import '@stufftr/plugin-spec/spec-editor';

export { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
export {
  DEFAULT_SPEC_EDITOR_MESSAGES,
  type SpecEditorMessages,
} from '@stufftr/plugin-spec/spec-editor';
// Where a page is written and published: its spec checked too (Zod loads with the check; Q24)
export { checkManifest } from '@stufftr/render/checkManifest';
export {
  type JsonCodec,
  manifestForm,
  manifestFormEnvelope,
  manifestFormJson,
  manifestOf,
} from '@stufftr/render/manifestForm';
// Components changed since a page was written: warnings and migrations in an editor (Q32 on #698)
export {
  canMigrateComponent,
  migrateComponent,
  type OutdatedComponent,
  outdatedComponents,
  unchangedOutdated,
} from '@stufftr/render/outdatedComponents';
export { manifestPublisher } from '@stufftr/render/publishManifest';
export {
  type EditManifestOptions,
  editManifest,
} from '@stufftr/web/manifest-editor';
export { DEFAULT_MANIFEST_MESSAGES, type ManifestMessages } from '@stufftr/web/manifest-messages';
