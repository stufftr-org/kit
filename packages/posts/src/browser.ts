/**
 * @stufftr/posts/browser - What posts keep in the browser, without a UI: the device's advanced mode
 * (`advancedMode`) and drafts (`openDraft`), and what to draw a file from (`shownUrl`)
 */

export {
  ADVANCED_MODE_EVENT,
  advancedMode,
  onAdvancedModeChange,
  setAdvancedMode,
} from './advancedMode';
export {
  followManifestDrafts,
  isManifestDraft,
  knowOwnDraft,
  MANIFEST_DRAFT,
  type ManifestDraft,
  manifestDraftOf,
  manifestDrafts,
  saveManifestDraft,
} from './manifestDrafts';
export { type LinkedManifest, manifestLink, readManifestLink } from './manifestLink';
export { openDraft } from './openDraft';
export { loadShownUrl, shownUrl } from './shownFile';
