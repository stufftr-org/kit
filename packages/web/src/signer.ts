/**
 * @stufftr/web - Signer re-exports
 *
 * Re-exports from @stufftr/signer, and the user's relays from @stufftr/posts
 */

// Finding manifests (@stufftr/manifest)
export {
  _manifestCache,
  clearManifestCache,
  type EventManifest,
  fetchManifestByATag,
  fetchManifestForEvent,
  fetchManifestsByATags,
  getCachedManifest,
  type ManifestSource,
} from '@stufftr/manifest/lookup';
// The signed-in user's relays (moved to @stufftr/posts)
export { getDefaultRelays, getUserRelays } from '@stufftr/posts';
// Re-export everything from shared signer
export {
  clearDryRunEntries,
  DEFAULT_RELAYS,
  DRY_RUN_CHANGE_EVENT,
  type DryRunChangeDetail,
  type DryRunEntry,
  type DryRunPublishResult,
  dryRunBundle,
  dryRunEvents,
  type FetchFilter,
  fetchEvents,
  fetchEventsFromRelay,
  fetchProfile,
  fetchProfiles,
  fetchUserRelays,
  getCachedProfile,
  getDryRunEntries,
  getPublicKey,
  getPublishRelays,
  hasNostrSigner,
  INDEXER_RELAYS,
  isDryRun,
  type Nip07Provider,
  type NostrProfile,
  newerOnRelays,
  type ProfileOptions,
  type PublishResults,
  publishDryRunEntries,
  publishToRelay,
  publishToRelays,
  removeDryRunEntries,
  SIGNING_EVENT,
  type SignedEntry,
  type SignedEvent,
  type SigningDetail,
  setDryRun,
  signAndPublish,
  signEvent,
} from '@stufftr/signer';
