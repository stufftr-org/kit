/**
 * @stufftr/local/browser - The outbox and the device in the browser, without UI (no Lit, no
 * elements): the page's outbox and its runner, IndexedDB storage, what the connection allows, and
 * what runs in this page, and the keepers of `private`, `nostr` and the group spaces of
 * `community` (`registerKeeper`). For any UI: the `/web` elements, React, an
 * app's own.
 */

export { ADDRESS_KEEPER, registerAddressKeeper } from './browser/addressKeeper';
export { downloadBackup, loadBackupFile, registerLocalBackup } from './browser/backup';
export { ensureCommunityKeepers, registerCommunityKeeper } from './browser/communityKeepers';
export { connectionConditions, mayDownload } from './browser/connection';
export { deviceId, notifyOutboxChanged, OUTBOX_CHANGED_EVENT } from './browser/device';
export { indexedDbStorage, requestPersistentStorage } from './browser/indexedDb';
export {
  NOSTR_KEEPER,
  PRIVATE_SPACE_KEEPER,
  pageNostrKeeperOptions,
  registerNostrKeeper,
  registerSettingsKeeper,
} from './browser/keepers';
export {
  addKeptData,
  indexedDbUsage,
  type KeptData,
  type KeptUsage,
  keptData,
  onKeptDataChange,
} from './browser/keptData';
export { legacyDatabaseName, moveLegacyDatabase } from './browser/legacyDatabase';
export {
  MANIFEST_RELAYS_EVENT,
  type ManifestRelaysMode,
  manifestRelaysMode,
  type NamedRelaysOnDevice,
  namedRelaysOnDevice,
  onManifestRelaysChange,
  type RelayAnswer,
  relayAnswers,
  setManifestRelaysMode,
  setRelayAnswer,
  setRelayAnswers,
} from './browser/manifestRelays';
export {
  browserOutbox,
  ensureOutboxRunner,
  type OutboxRunnerOptions,
  outboxConditions,
  registerOutboxJobs,
  runOutboxWhenWaiting,
  setBrowserOutboxItems,
  startOutboxRunner,
  uploadWaitingNow,
  webLock,
} from './browser/runner';
export {
  onRunningPartsChange,
  type RunningParts,
  runningParts,
  setRunningParts,
} from './browser/running';
export { type StorageEstimate, storageEstimate } from './browser/storageEstimate';
export {
  prefersEncryptedFiles,
  prefersUploadLater,
  rememberEncryptedFiles,
  rememberUploadLater,
  UPLOAD_LATER_EVENT,
} from './browser/uploadLater';
export { type WaitingPosts, waitingCount, watchWaitingPosts } from './browser/waiting';
