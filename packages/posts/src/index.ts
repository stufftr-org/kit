/**
 * @stufftr/posts - Publishing and reading posts without a UI
 *
 * What any UI (the web components in @stufftr/web, React, an app's own) needs to publish
 * posts made with manifests and to read them with their comments, reactions and updates.
 * No Lit, no React, no DOM.
 */

// Threads: comments and reactions under their post (NIP-10, NIP-22, NIP-25)
export {
  addressOf,
  buildReactionEvent,
  buildReplyTarget,
  buildThreads,
  isReplyEvent,
  DEFAULT_COMMENT_MANIFEST,
  DEFAULT_REACTION_OPTIONS,
  type FeedThread,
  mergeUniqueEvents,
  summarizeReactions,
} from './threads';

export {
  type TrustContext,
  type TrustDecision,
  type TrustGraph,
  type TrustReason,
  trustOf,
} from './trust';

// Replies: their kind and tags
export {
  applyReplyTargetToBundle,
  buildReply,
  buildReplyTags,
  hasReplyTarget,
  type ReplyTarget,
  updateReplyTargetValue,
} from './replies';

// Reactions: publishing one, counts with their authors
export {
  publishReaction,
  type ReactionSummaryWithAuthors,
  summarizeReactionsWithAuthors,
} from './reactions';
// Deleting one's own post (NIP-09; Q40.4 on #560)
export { deletePost, deletionRequest, isOwnPost } from './deletePost';

// Feeds: relay filters for posts and their interactions
export {
  asksForSomething,
  buildInteractionLoadKey,
  type FeedQuery,
  feedFilters,
  interactionFilters,
  manifestPostsFilter,
  mergeUniqueEventsById,
  parseFilterTags,
  type ResolvedFeed,
  resolveFeed,
} from './feedFilters';

// Feeds: loading events from the right relays
export {
  type FeedFetchOptions,
  type FeedInteractionsOptions,
  fetchFeedEvents,
  fetchFeedInteractions,
  MAX_AUTHOR_RELAY_LOOKUPS,
} from './feedFetch';

// Author names
export {
  authorDisplayName,
  displayNameForPubkey,
  loadProfilesForEvents,
  truncatePubkey,
} from './profiles';

// The signed-in user's relays
export {
  getDefaultRelays,
  getUserRelays,
} from './relays';

// A composer's form data
export {
  buildInitialFormData,
  hiddenFieldErrorEntries,
  isExcludedButPrefilled,
  isFieldExcluded,
  isFieldReadonly,
  parseExtraTags,
} from './formData';

// Publishing a post made with a manifest
export {
  buildGeneratedDTag,
  bundleSigningOrder,
  type FieldValidationErrors,
  invalidFieldLabels,
  isAddressableKind,
  linkToPrimary,
  type ManifestValidationError,
  type NostrPostSubmitDetail,
  PUBLISH_HOOKS_TIMEOUT_MS,
  publishWithHooks,
  type PublishWithHooksInput,
  type PublishWithHooksResult,
  resolveAddressableDTag,
  signAndPublishBundle,
  signedInPubkey,
  validateAndCoordinate,
  validateWithPlugins,
  type ValidationResult,
  waitForUploads,
  withTags,
  withTimeout,
} from './publish';

// Publishing a post of a manifest's body (`StrPost`, #695): its values, reading them from its
// events, what it would publish that the NIPs don't define
export {
  buildPostEvents,
  checkPostEvents,
  outputRefusal,
  type PublishOutcome,
  type PublishRefusal,
  type PublishRequest,
  publishPost,
  postValues,
  standardsWarnings,
  valuesFromEvents,
  viewValuesFromEvent,
  withoutShownTags,
} from './postPublish';
// A post's title and d-tag templates, filled when it is published (Q20 on #698)
export { templateDTag, templateTitle, withTemplateTitle } from './postTemplates';

// What publishing says
export {
  DEFAULT_PUBLISH_MESSAGES,
  type PublishMessages,
} from './publishMessages';

// The publish format chosen by the files picked (`select` of a format)
export { selectedFormatFor } from './formatSelect';

// The names of the pages a new post can link (`composeLinked`, #698)
export { loadPageNames } from './pageNames';

// Reading a field's value from an event's tags
export { readFieldTags } from './fieldTags';

// Editing a post with update comments
export {
  appliedUpdates,
  extractPrefillFromEvent,
  fieldsNotInUpdates,
  type FieldUpdate,
  fieldUpdates,
  withUpdates,
  manifestForEvents,
  formatPrefillAsUpdateComment,
} from './updates';
export { loadUpdateNames } from './updateNames';
export { publishUpdateComment, type UpdateCommentInput } from './updatePublish';
export { fetchLinkedEvents } from './linkedEvents';
export { eventTitle, type RawEventData, rawEventData } from './rawEvent';
export {
  fetchReferences,
  isAddress,
  REFERENCES_LIMIT,
  referenceFilters,
  targetFilters,
} from './references';
export { type HostLinks, hostEventOf, hostLinks, newestItems } from './hostEvent';

// Posts that wait in an outbox (@stufftr/local): queued, signed later, drafts
export {
  type CoordinateOptions,
  type QueuePostResult,
  queuePost,
  type SignLaterContext,
  type SignQueuedPostOptions,
  signQueuedPost,
} from './queue';
export {
  draftForComposer,
  draftPublish,
  draftTitle,
  type OpenedDraft,
  type SaveDraftOptions,
  saveDraftItem,
} from './drafts';

// Post presets (#427): a manifest, values and settings the user picks, kept or synced as settings
export {
  duplicatePreset,
  LAST_PRESET_SETTING,
  PRESET_STORES,
  newPreset,
  PRESET_PREFIX,
  type PostPreset,
  type PresetManifest,
  type PresetStore,
  presetFormData,
  presetFromForm,
  type SharedContent,
  settingsPresetStore,
  sharedFormData,
  validatePreset,
} from './presets';
// Hidden fields: a required one hidden with no value is the setup's mistake (Q22 on #698)
export { presetHiddenRequired } from './hiddenFields';
// The text of an advanced mode switch, its warning included (#671)
export {
  type AdvancedModeMessages,
  DEFAULT_ADVANCED_MODE_MESSAGES,
} from './advancedModeMessages';
export { filterSpam, registerSpamFilter } from './spamFilter';
export { unencryptedFilesIn, withoutFile } from './unencryptedFiles';
