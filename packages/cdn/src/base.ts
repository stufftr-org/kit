/**
 * @stufftr/cdn - base: the components and logic every page needs
 *
 * `StrPost` (<str-post>), <str-post-feed>, <str-post-address>, the outbox
 * and the design system, for kind-1 notes and NIP-78 manifest posts. Field plugins load when a
 * manifest uses one (their own files in the split build). Re-exports core, signer, posts, web,
 * ui and outbox for programmatic use.
 */

import '@stufftr/web';
// Every built-in field as a stub: its input and view load when a manifest uses it
import '@stufftr/list/stub';
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-geo/stub';
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-spec/stub';
import '@stufftr/plugin-hashtag/stub';
import '@stufftr/plugin-identifier/stub';
import '@stufftr/plugin-links/stub';
import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-payment/stub';
import '@stufftr/plugin-profile/stub';
import '@stufftr/plugin-qr/stub';
import '@stufftr/plugin-reference/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-venue/stub';
import '@stufftr/plugin-wiki-entity/stub';
import '@stufftr/embed/web';
import '@stufftr/local/web';
import '@stufftr/local/web/relay-health';
import '@stufftr/local/web/storage';
// Shared components pages use directly: a button opening its content in a dialog, a ⋯ menu,
// a confirmation, a one-value dialog, a copy button, a row of options, a panel beside its
// button, a search's results under a text field, a theme editor
import '@stufftr/ui/web/confirm-dialog';
import '@stufftr/ui/web/copy';
import '@stufftr/ui/web/dialog-button';
import '@stufftr/ui/web/menu-button';
import '@stufftr/ui/web/reorder';
import '@stufftr/ui/web/split-button';
import '@stufftr/ui/web/popover-panel';
import '@stufftr/ui/web/prompt-dialog';
import '@stufftr/ui/web/search-list';
import '@stufftr/ui/web/segmented';
import '@stufftr/ui/web/theme-editor';
import '@stufftr/ui/web/keep-prompt';
import '@stufftr/ui/web/kept-data';
// Keeping wired to the elements: the prompt, <str-kept-settings>, the theme editor's `keep`
import '@stufftr/local/web/keep';
// Layout and controls; the library behind them loads when one is on the page (#645)
import '@stufftr/ui/web/combo';
import '@stufftr/ui/web/date-picker';
import '@stufftr/ui/web/drawer';
import '@stufftr/ui/web/grid';
import '@stufftr/ui/web/split';
import '@stufftr/ui/web/tabs';
import '@stufftr/ui/web/section-menu';

// Where an event comes from (NIP-48 proxy tags): imported and bridged events
export {
  PROXY_PROTOCOLS,
  type ProxyProtocol,
  type ProxySource,
  proxyOf,
  proxyTag,
  siteOf,
  sourceUrl,
} from '@stufftr/core/helpers/proxy';
// NIP-19 addresses (`kind:pubkey:d-tag` ↔ `naddr1…`), e.g. for links to an event; LNURLs (LUD-01)
export {
  decodeLnurl,
  decodeNaddr,
  decodeProfile,
  encodeLnurl,
  encodeNaddr,
  encodeNevent,
  encodeNpub,
} from '@stufftr/core/nostr/nip19';
// A component as a snippet or a page to put online (<str-post-embed>, "Embed / Share")
export { buildEmbed, buildPage, EMBED_COMPONENTS, embedForEvent } from '@stufftr/embed';
export { loadEmbed } from '@stufftr/embed/web';
// Event stores and posts published later: drafts, timed posts, upload later (@stufftr/local)
// Keeping values where the app says, with the user's say (@stufftr/local, #713)
export {
  applyBudget,
  budgetFromQuota,
  CANCELLED,
  cacheStore,
  captureEvents,
  combineStorage,
  communityTarget,
  createOutbox,
  draftItem,
  type EventStore,
  type HealthReport,
  healthCheckDue,
  INTERRUPTED_AFTER_SECONDS,
  isInterrupted,
  isLate,
  itemActions,
  type KeepChoice,
  type Keeper,
  type KeepPlan,
  type KeepQuestion,
  type KeptPlace,
  keepChoices,
  keeperOf,
  keepPlace,
  keepPlaces,
  keptFallback,
  keptPlaces,
  localStorageSettings,
  memoryStorage,
  memoryStore,
  nextStep,
  type Outbox,
  type OutboxAction,
  type OutboxChange,
  type OutboxDraft,
  type OutboxFileStore,
  type OutboxItem,
  type OutboxItemStore,
  type OutboxJobs,
  type OutboxState,
  type OutboxStorage,
  type OutboxUpload,
  pendingBytes,
  planReupload,
  precacheOwnEvents,
  publishTo,
  type RunConditions,
  readKept,
  readKeptTheme,
  readKeptValue,
  readThrough,
  registerKeeper,
  registerSharedSetting,
  registerThemeSettings,
  relayStore,
  removeKept,
  reupload,
  runRelayHealth,
  type StorageBudget,
  type StoreCapabilities,
  setKeepChoice,
  setKeepPrompt,
  sharedSettings,
  shareKept,
  shareKeptTheme,
  signedItem,
  themeSettings,
  waitingFor,
  withState,
  writeKept,
  writeKeptAll,
  writeKeptValue,
} from '@stufftr/local';
export {
  browserOutbox,
  connectionConditions,
  ensureCommunityKeepers,
  ensureOutboxRunner,
  indexedDbStorage,
  manifestRelaysMode,
  onManifestRelaysChange,
  registerCommunityKeeper,
  registerNostrKeeper,
  registerOutboxJobs,
  registerSettingsKeeper,
  relayAnswers,
  requestPersistentStorage,
  setBrowserOutboxItems,
  setManifestRelaysMode,
  setRelayAnswer,
  setRelayAnswers,
  startOutboxRunner,
} from '@stufftr/local/browser';
// The offline cache in IndexedDB: every read goes through it once started
export {
  indexedDbCache,
  type OfflineCache,
  type OfflineCacheOptions,
  startOfflineCache,
} from '@stufftr/local/idb';
// Private spaces: places to publish to that only a group reads
export {
  addSpace,
  makePublic,
  publishToSpace,
  type Space,
  spaceOf,
  spaces,
} from '@stufftr/local/private';
export { DEFAULT_OUTBOX_MESSAGES, type OutboxMessages } from '@stufftr/local/web';
export { ensureKeepPrompt } from '@stufftr/local/web/keep';
export { aggregate } from '@stufftr/manifest/aggregate';
export { coordinateEvents, validateFormData } from '@stufftr/manifest/coordinator';
export {
  fieldOptionLabel,
  groupFieldOptions,
  matchFieldOption,
} from '@stufftr/manifest/enumOptions';
// Manifests as envelopes (#691): loading, merging, publishing
export {
  builtInPost,
  type LoadedEnvelope,
  loadEnvelope,
  loadEnvelopeJson,
  resolveEnvelope,
} from '@stufftr/manifest/envelopeLoader';
export { envelopeToEvent, eventToEnvelope, isPostType } from '@stufftr/manifest/envelopeNostr';
export { findJsonObject, PUBLISH_FORMAT_KEY } from '@stufftr/manifest/formJson';
export {
  composable,
  type LoadedManifest,
  loadManifest,
  type ManifestIssue,
  registerManifestPart,
} from '@stufftr/manifest/loader';
export {
  clearManifestCache,
  type EventManifest,
  fetchManifestByATag,
  fetchManifestForEvent,
  fetchManifestsByATags,
  getCachedManifest,
  type ManifestSource,
} from '@stufftr/manifest/lookup';
// Core manifest & coordination
export {
  fieldDescription,
  fieldLabel,
  findFieldById,
  getFieldsByKind,
  getRequiredFields,
  getUsedKinds,
  validateManifest,
} from '@stufftr/manifest/manifest';
export { evaluateRule } from '@stufftr/manifest/rules';
export {
  STANDARD_KIND1_POST_ENVELOPE,
  STANDARD_KIND1_POST_MANIFEST,
} from '@stufftr/manifest/standardPost';
export { deploySite } from '@stufftr/nsite';
// Plugins: fields, views, actions, components, registered by id (later wins), loaded on demand
export {
  type Action,
  actionsAt,
  actionsFor,
  getAction,
  loadAction,
  registerAction,
} from '@stufftr/plugins/actions';
// Background work (uploads, relay sends) shown by <str-activity> in a corner of the page
export {
  type Activity,
  type ActivityHandle,
  type ActivityOptions,
  dismissActivity,
  getActivities,
  publishBlockers,
  startActivity,
  subscribeActivities,
  waitForPublishBlockers,
} from '@stufftr/plugins/activity';
export { getComponent, loadComponent, registerComponent } from '@stufftr/plugins/components';
// What the user agrees to: which manifests the app trusts, the settings' texts (#598)
export { setConsentMessages, setConsentPolicy } from '@stufftr/plugins/consent';
export {
  getField,
  listFields,
  loadField,
  loadFieldsFor,
  registerField,
} from '@stufftr/plugins/fields';
// A manifest's form data as JSON (e.g. an AI's structured output); the plugins' versions
export { formJsonSchema, parseFormJson } from '@stufftr/plugins/formJson';
export { addSort, registerAll } from '@stufftr/plugins/registerAll';
// Asking the app to sign the user in (uploads, publishing)
export { onSignInNeeded, requestSignIn, type SignInReason } from '@stufftr/plugins/signIn';
// How events of a kind, and links, show: register your own element
export {
  registerView,
  type View,
  viewForKind,
  viewForLink,
} from '@stufftr/plugins/views';
// Publishing and reading posts without the components (@stufftr/posts)
// Post presets (#427): a manifest, values and settings the user picks; kept as settings (on the
// device, or synced with split/sync.js and presetSyncPart)
export {
  appliedUpdates,
  buildFeedFilters,
  buildReactionEvent,
  buildReply,
  buildReplyTarget,
  buildThreads,
  DEFAULT_ADVANCED_MODE_MESSAGES,
  DEFAULT_PUBLISH_MESSAGES,
  draftForComposer,
  draftTitle,
  duplicatePreset,
  eventTitle,
  extractPrefillFromEvent,
  type FeedThread,
  fetchFeedEvents,
  fetchReferences,
  formatPrefillAsUpdateComment,
  getDefaultRelays,
  getUserRelays,
  // An entity page's `/host/event`, and what posts linking it link (#698)
  hostEventOf,
  hostLinks,
  interactionFilters,
  loadPageNames,
  type NostrPostSubmitDetail,
  newestItems,
  newPreset,
  type PostPreset,
  type PresetStore,
  type PublishMessages,
  presetFormData,
  presetFromForm,
  // A preset that hides a required field without a value (Q22 on #698)
  presetHiddenRequired,
  presetSyncPart,
  publishReaction,
  publishWithHooks,
  queuePost,
  type RawEventData,
  type ReplyTarget,
  rawEventData,
  referenceFilters,
  saveDraftItem,
  // The publish format chosen by the files picked (a format's `select`)
  selectedFormatFor,
  settingsPresetStore,
  sharedFormData,
  signAndPublishBundle,
  signQueuedPost,
  validateAndCoordinate,
  validatePreset,
  withTags,
} from '@stufftr/posts';
// The device's advanced mode: manifests may publish any kind (#598)
export { advancedMode, onAdvancedModeChange, setAdvancedMode } from '@stufftr/posts/browser';
// Signing & relay utilities
export {
  addReadSource,
  cachedEvents,
  clearDryRunEntries,
  clearEventCache,
  DRY_RUN_CHANGE_EVENT,
  type DryRunChangeDetail,
  type DryRunEntry,
  type DryRunPublishResult,
  dryRunBundle,
  dryRunEvents,
  fetchBlossomServers,
  fetchEvents,
  fetchEventsFromRelay,
  fetchProfile,
  fetchProfiles,
  fetchUserRelays,
  getCachedProfile,
  getDryRunEntries,
  getPublicKey,
  getPublishRelays,
  getRelaysPending,
  hasNostrSigner,
  INDEXER_RELAYS,
  isDryRun,
  isSignerTimeout,
  KNOWN_PUBKEY_EVENT,
  knownPublicKey,
  type NostrProfile,
  newerOnRelays,
  onKnownPublicKeyChange,
  type PeopleSource,
  type ProfileOptions,
  PUBKEY_TIMEOUT_MS,
  publishDryRunEntries,
  publishSignedEvents,
  publishToRelay,
  publishToRelays,
  RELAYS_PENDING_EVENT,
  type ReadSource,
  type RelaysPendingDetail,
  relaysSeenOn,
  removeDryRunEntries,
  resolvePeople,
  SIGNING_EVENT,
  type SignedEntry,
  type SignedPublishResult,
  type SigningDetail,
  setDryRun,
  setKnownPublicKey,
  setPublishCapture,
  signAndPublish,
  signEvent,
  sourcesFoundIn,
  toPubkey,
} from '@stufftr/signer';
// Design system (@stufftr/ui): tokens, primitives, themes, the app's locale and style overrides
export {
  clearStyles,
  designSystems,
  getLocale,
  iconSvg,
  NP_ICON_VIEW_BOX,
  parseTheme,
  parseThemeJson,
  primitivesCss,
  registerStyles,
  resolveTokens,
  type StrTheme,
  setLocale,
  strClass,
  strIcons,
  strPart,
  themeCss,
  themeJson,
  tokensCss,
  uiCss,
  unstyled,
} from '@stufftr/ui';
export { installTokens } from '@stufftr/ui/web';
export { applyPageTheme, applyTheme } from '@stufftr/ui/web/theme';
// Publishing a submitted post yourself (composer without auto-publish): plugin hooks
// Composer text (submit button, steps, errors) for overriding via its `messages` property
// Drafts and queued posts in the browser outbox (the composer's `drafts`, `schedule`,
// `upload-later`)
// Publishing a test-mode post for real (<str-dry-run-publish>, the "⋯" menu's item)
// Files into a composer's media field from outside it (shared from another app, a page's drop zone)
export {
  type ActivityMessages,
  addFilesToComposer,
  applyPreset,
  type ComposerOutboxDefaults,
  composerDefaults,
  DEFAULT_ACTIVITY_MESSAGES,
  DEFAULT_DRY_RUN_PUBLISH_MESSAGES,
  DEFAULT_EDIT_MESSAGES,
  DEFAULT_FEED_MESSAGES,
  DEFAULT_SUGGESTION_MESSAGES,
  type DryRunPublishMessages,
  type EditMessages,
  type FeedMessages,
  NOT_PRESET_OPTIONS,
  openDraft,
  POST_OPTION_LABELS,
  PRESET_PARTS,
  postOptionsForm,
  postOptionsFromForm,
  postOptionsManifest,
  postOptionsSchema,
  postOptionsToForm,
  presetOptions,
  presetPost,
  publishOrQueue,
  removeDraft,
  runAfterPublish,
  runBeforePublish,
  type SuggestionMessages,
  saveDraft,
  setActivityMessages,
  setComposerDefaults,
} from '@stufftr/web';
