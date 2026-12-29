/**
 * @stufftr/web - Signer re-exports
 *
 * Re-exports from @stufftr/signer, and the user's relays from @stufftr/posts
 */

// Finding manifests (@stufftr/manifest)
export { fetchManifestByATag } from '@stufftr/manifest/lookup';
// The signed-in user's relays (moved to @stufftr/posts)
export { getDefaultRelays, getUserRelays } from '@stufftr/posts';
// Re-export everything from shared signer
export {
  clearDryRunEntries,
  DRY_RUN_CHANGE_EVENT,
  type DryRunChangeDetail,
  type DryRunEntry,
  type DryRunPublishResult,
  dryRunBundle,
  dryRunEvents,
  fetchEvents,
  fetchEventsFromRelay,
  fetchProfile,
  fetchProfiles,
  fetchUserRelays,
  getDryRunEntries,
  getPublicKey,
  getPublishRelays,
  hasNostrSigner,
  isDryRun,
  type Nip07Provider,
  newerOnRelays,
  publishDryRunEntries,
  publishToRelay,
  publishToRelays,
  removeDryRunEntries,
  type SignedEvent,
  setDryRun,
  signAndPublish,
  signEvent,
} from '@stufftr/signer';
