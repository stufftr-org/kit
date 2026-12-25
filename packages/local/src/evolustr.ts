/**
 * @stufftr/local/evolustr - Drafts and settings synced across the user's own devices through
 * evolustr (an Evolu database opened with their Nostr login, #466). Needs `@evolustr/client`,
 * `@evolustr/core`, `@evolu/common` and `@evolu/web` (optional peer dependencies): apps that
 * don't sync never load them.
 */

export type { ConnectStep } from './evolustr/connectSteps';
export { evoluItemStore, evoluSettingsStore, type SyncEvolu } from './evolustr/evoluStores';
export { startEvolustrSync } from './evolustr/evolustrSync';
export {
  isKeptSetting,
  KEPT_SYNC_LABEL,
  KEPT_SYNC_PART,
  keptSyncPart,
  withKeptPart,
} from './evolustr/keptSettings';
export { type LocalSyncSchema, localSyncSchema } from './evolustr/schema';
export { type SignedIn, watchSignIn, whoIsSignedIn } from './evolustr/signIn';
export type {
  EvolustrSync,
  EvolustrSyncOptions,
  SyncState,
  VaultChoice,
} from './evolustr/syncTypes';
export type { VaultChange, VaultLookup } from './evolustr/vaultLookup';
