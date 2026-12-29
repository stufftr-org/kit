/**
 * @stufftr/posts/browser - What posts keep in the browser, without a UI: the device's advanced mode
 * (`advancedMode`) and drafts (`openDraft`, and as posts: `draftsFor`), and what to draw a file from (`shownUrl`)
 */

export {
  ADVANCED_MODE_EVENT,
  advancedMode,
  onAdvancedModeChange,
  setAdvancedMode,
} from './advancedMode';
export {
  type DraftPost,
  draftOfEvent,
  draftPostFor,
  draftsFor,
  followDraftPosts,
  hasHiddenDrafts,
} from './draftPosts';
export { draftsInFeed, type FeedOfDrafts, type ListedDrafts } from './draftsInFeed';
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
export {
  type LinkedManifest,
  manifestLink,
  manifestOpener,
  readManifestLink,
  registerManifestOpener,
} from './manifestLink';
export { openDraft } from './openDraft';
export { loadShownUrl, shownUrl } from './shownFile';
