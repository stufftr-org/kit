/**
 * @stufftr/local
 *
 * Events on the device beside the relays. Event stores (`EventStore`): the relays
 * (`relayStore`), the offline cache (`cacheStore`, its keep plan), a store in memory, and
 * `readThrough` to make a store answer every read.
 * The outbox: posts that aren't published at once: drafts, timed posts and upload later (signed now,
 * uploaded on wifi or on request, published after). The logic without a browser: items and
 * their states, a storage interface, capturing a publish, running items.
 */

export {
  applyBudget,
  BUDGET_SHARES,
  type BudgetFromQuotaOptions,
  budgetFromQuota,
  evict,
  evictableIn,
  evictionPlan,
  type Freed,
  isEvictable,
  MIN_COPIES,
  overBudget,
  type StorageBudget,
} from './budget';
export {
  addUsage,
  byLeastRecentUse,
  type CacheBackend,
  type CachedRecord,
  type CategoryUsage,
  emptyUsage,
  memoryCacheBackend,
  type Usage,
} from './cacheBackend';
export { type CacheStore, type CacheStoreOptions, cacheStore } from './cacheStore';
export { captureEvents } from './capture';
export {
  ALWAYS_KEPT_KINDS,
  addressOf,
  followsIn,
  KEEP_CATEGORIES,
  type KeepCategory,
  type KeepPlan,
  keepCategory,
  type References,
  referencesIn,
} from './keepPlan';
export {
  APP_DATA_KIND,
  emptySettingsDoc,
  isStandardSetting,
  isValidSetting,
  mergeSettingsDocs,
  parseSettingsDoc,
  SETTINGS_D_TAG,
  SETTINGS_NAMESPACE,
  type SettingEntry,
  type SettingsDoc,
  setSettings,
  settingsKey,
  settingValue,
} from './evolustrSettings';
export {
  KEPT_SETTING_PREFIX,
  type NostrKeeperOptions,
  newestSettingsEvent,
  nostrKeeper,
  settingsEvent,
  settingsEventFilter,
  settingsKeeper,
} from './keepers';
export {
  type Keeper,
  type KeepReach,
  type KeepResult,
  keeperOf,
  keeperTargets,
  LOCAL_KEEP_PREFIX,
  DEVICE_KEEPER,
  localKeeper,
  onKeepersChange,
  readKept,
  registerKeeper,
  writeKept,
  removeKept,
  writeKeptAll,
} from './keep';
export {
  type BackupPart,
  backupParts,
  type LoadedPart,
  loadBackup,
  onBackupPartsChange,
  registerBackupPart,
  saveBackup,
} from './backup';
export { type KeptPlace, keptFallback, keptPlaces } from './keptPlaces';

export {
  clearKeepChoices,
  KEEP_CHOICES_KEY,
  type KeepChoice,
  keepChoiceOf,
  keepChoices,
  knownKeepPlace,
  onKeepChoicesChange,
} from './keepChoices';
export { keepPlace, keepPlaces, type KeepRequest } from './keepConsent';
export {
  askKeep,
  hasKeepPrompt,
  type KeepAnswer,
  type KeepPrompt,
  type KeepQuestion,
  type KeepReply,
  type KeepValueQuestion,
  answerFor,
  setKeepPrompt,
} from './keepQuestion';
export {
  availableKeepTarget,
  COMMUNITY_KEEPER,
  communityTarget,
  isCommunityTarget,
  KEEP_FALLBACKS,
  keepReach,
} from './keepTargets';
export {
  choiceKeeping,
  type KeepStateOptions,
  type KeptEntry,
  type KeptState,
  keepState,
  PERSIST_DELAY_MS,
  type PersistKeeping,
  pageKeepTarget,
  persistKey,
  privatePersistKey,
} from './keepState';
export {
  readKeptValue,
  watchKeptValue,
  setKeepChoice,
  shareKept,
  writeKeptValue,
} from './keptValues';

export {
  isSharedSetting,
  registerSharedSetting,
  type SharedSetting,
  sharedSettingOf,
  sharedSettings,
} from './sharedSettings';

export {
  type KeptTheme,
  readKeptTheme,
  registerThemeSettings,
  SHARED_SCHEME_KEY,
  SHARED_THEME_KEY,
  shareKeptTheme,
  themeFromSettings,
  themeSettings,
} from './themeKeep';

export { DEFAULT_THEME_KEEP_MESSAGES, type ThemeKeepMessages } from './themeKeepMessages';
export {
  type KeepStorage,
  localStorageSettings,
  moveLocalSettings,
} from './storageSettings';
export {
  PRECACHE_OVERLAP_SECONDS,
  type PrecacheCoverage,
  type PrecacheOptions,
  type PrecacheResult,
  precacheOwnEvents,
} from './precache';
export {
  type DeferredUpload,
  deferredUpload,
  deferredUploadsIn,
  deferUpload,
  forgetDeferredUploads,
  markMissingUpload,
  missingUploadsIn,
} from './deferred';
export {
  capturedEntries,
  draftItem,
  filesElsewhere,
  INTERRUPTED_AFTER_SECONDS,
  isInterrupted,
  isLate,
  isSpaceOpen,
  itemActions,
  itemSpace,
  newItemId,
  nextStep,
  nowSeconds,
  type OutboxAction,
  type OutboxDraft,
  type OutboxItem,
  type OutboxState,
  type OutboxStep,
  type OutboxUpload,
  pendingBytes,
  type RunConditions,
  type SignedItemOptions,
  signedItem,
  titleOf,
  waitingFor,
  withState,
  withUploadedUrls,
} from './item';
export {
  CANCELLED,
  createOutbox,
  type Outbox,
  type OutboxChange,
  type OutboxJobs,
  type OutboxLock,
  type OutboxOptions,
} from './outbox';
export {
  combineStorage,
  memoryStorage,
  type OutboxFileStore,
  type OutboxItemStore,
  type OutboxStorage,
} from './storage';
export {
  isEphemeral,
  isNewerVersion,
  type MemoryStore,
  memoryStore,
  versionKey,
} from './memoryStore';
export {
  type CheckOptions,
  checkable,
  checkRelayHealth,
  checkWindow,
  HEALTH_INTERVAL_SECONDS,
  type HealthReport,
  healthCheckDue,
  ownWriteRelays,
  type RelayReport,
  type RunHealthOptions,
  runRelayHealth,
} from './relayHealth';
export { planReupload, type ReuploadPlan, reupload } from './reupload';
export { type RelayStoreOptions, relayStore } from './relayStore';
export {
  type EventStore,
  publishTo,
  type ReadThroughOptions,
  readThrough,
  selectEvents,
  type StoreCapabilities,
  type StorePublished,
  type StorePublishOptions,
  type StoreQueryOptions,
} from './store';
export {
  publishedEnough,
  publishSpaced,
  type SpacedOptions,
  type SpacedResult,
  type SpacedStatus,
} from './relays/publishSpaced';
export {
  firstAnswers,
  MIN_EMPTY_ANSWERS,
  QUERY_QUORUM,
  QUERY_WAIT_MS,
  queryEach,
  queryOne,
  queryRelays,
  readAnswers,
} from './relays/quorum';
export {
  addressFilter,
  checkItems,
  type NewerState,
  newerState,
  type RepublishItem,
  type RepublishKind,
  republishItems,
  republishKind,
  tickedByDefault,
  writeRelaysOf,
} from './relays/republish';
export {
  isSafeSetting,
  looksSecret,
  memorySettings,
  type SettingsStore,
  type SettingValue,
  type SyncsSetting,
  splitSettings,
} from './settings';
export {
  changedElsewhere,
  mergeItems,
  type SplitItemsOptions,
  type SyncsItem,
  signsOnThisDevice,
  splitItemStore,
  syncsDrafts,
} from './sync';
// Where the user keeps what is stored, by path (ADR-0033)
export { DRAFT_STORES } from './draftStores';
export {
  chooseStore,
  onStoreChoicesChange,
  readStoreChoices,
  saveStoreChoices,
  setStoreAccount,
  storeAccount,
  withStoreChoice,
} from './storeChoices';
export { presetChoices, presetOf, STORE_PRESETS, type StorePresetName } from './storePreset';
export {
  goesToDevices,
  maxPlaceOf,
  onStoresChange,
  placesOf,
  type RegisteredStores,
  refOfItem,
  refOfSetting,
  registeredStores,
  registerStores,
  setStorePresets,
  storeDataOf,
} from './storeRegistry';
export {
  chooseOwnPlace,
  chooseSharing,
  followAbove,
  type StoreGroup,
  type StoreRow,
  storeGroups,
} from './storeSettings';
// Deletion requests (NIP-09) in a store that keeps them: what a reader leaves out (Q40.4 on #560)
export { newestPerAddress } from '@stufftr/core/helpers/compare';
export { deletionFilters, eventAddress, withoutDeleted } from './deletions';
export { refusedBy, type StorageDetails, type SyncRelay } from './storageDetails';
