/**
 * @stufftr/cdn - sync: drafts and settings synced between the user's own devices
 * (`startEvolustrSync`, <str-post-sync>), and where the user keeps what (<str-store-settings>), through evolustr and an Evolu database. Load it with
 * `split/base.js`; Evolu (its workers and SQLite's wasm, about 1.5 MB) loads only when sync turns
 * on. Split build only.
 */

import '@stufftr/local/web/storeSettings';
import '@stufftr/local/web/sync';

// Where the user keeps what is stored (ADR-0033): an app registers data of its own
export {
  chooseStore,
  goesToDevices,
  placesOf,
  type RegisteredStores,
  readStoreChoices,
  registerStores,
} from '@stufftr/local';
// Private spaces (groupSpace) and chats' history, kept in Evolu and synced
export { evoluRows, openSpaceDatabase, spaceRows } from '@stufftr/local/evolu';
export {
  type EvolustrSync,
  type EvolustrSyncOptions,
  evoluItemStore,
  evoluSettingsStore,
  localSyncSchema,
  type SyncState,
  startEvolustrSync,
  type VaultChoice,
  watchSignIn,
  whoIsSignedIn,
} from '@stufftr/local/evolustr';
