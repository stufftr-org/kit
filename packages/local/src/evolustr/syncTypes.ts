/**
 * @stufftr/local/evolustr - Sync's options, its states and what `startEvolustrSync` returns
 */

import type { createEvolu, EvoluSchema } from '@evolu/common';
import type { Evolustr, SecretCache, Status, UserAction } from '@evolustr/client';
import type { Relays, Signer } from '@evolustr/core';
import type { SettingsStore } from '../settings';
import type { OutboxItemStore } from '../storage';
import type { SyncParts } from '../syncParts';
import type { ConnectStep } from './connectSteps';
import type { SyncEvolu } from './evoluStores';
import type { VaultChange } from './vaultLookup';

/** The user's choices when the vault on the relays changed */
export type VaultChoice = Parameters<Evolustr['resolveVaultChange']>[0];

/** Where sync is */
export type SyncState =
  | { state: 'off' }
  /** On, waiting for someone to sign in (or the user signed out: their data stays here, locked) */
  | { state: 'signedOut' }
  /**
   * `otherTab`: waiting while sync runs in another tab of this app (it takes over when that
   * closes); `slow`: still connecting after a while (the signer may be waiting for the user);
   * `step`: what it waits on (a request to the signer, the relays, the database)
   */
  | { state: 'connecting'; otherTab?: boolean; slow?: boolean; step?: ConnectStep }
  | { state: 'ready'; status: Status | null }
  | { state: 'needsUserAction'; action: UserAction }
  /** The vault on the relays changed, wasn't found, or the relays didn't answer (`VaultChange`) */
  | ({ state: 'vaultChanged' } & VaultChange)
  | { state: 'error'; message: string };

/** One of Evolu's relays */
export interface SyncRelay {
  url: string;
  status: 'Syncing' | 'Synced' | 'Disconnected' | 'Error';
  /** With `Error`: Evolu's name of it, e.g. `ProtocolQuotaError` (the relay's limit per user) */
  error?: string;
  /** Unix seconds: when this device last got up to date with it */
  upToDateSince?: number;
}

/** What sync uses, for the user to compare between devices */
export interface SyncDetails {
  /** The same on every device that shares the storage; opens nothing */
  code: string;
  /** The bytes a relay counts for it, with every change so far; undefined: not known */
  bytes?: number;
  /** Evolu's relays, which pass the data between the devices */
  relays: SyncRelay[];
  /** The Nostr relays that keep the storage's encrypted key */
  keyRelays: string[];
}

export interface EvolustrSyncOptions {
  /** The app's id for evolustr; default from the page's origin (`appIdFromOrigin`) */
  appId?: string;
  /** nsite gateways the app is served from, so `<npub>.gateway` is one app on all of them */
  gateways?: string[];
  /** Relays for the vault (the database's secret, encrypted); default `DEFAULT_RELAYS` */
  relayUrls?: string[];
  /**
   * What syncs, in parts the user can switch off (or on): outbox items and settings each part
   * names; default drafts (`DEFAULT_SYNC_PARTS`)
   */
  parts?: SyncParts;
  /**
   * Sync from the start, without the user turning it on (they can turn it off); default false:
   * off until they turn it on. Either way the user's choice is remembered on the device.
   */
  autoStart?: boolean;
  /** The app's own Evolu tables, so it keeps one database with the sync tables */
  appSchema?: EvoluSchema;
  /** The name passkeys show (strict mode); default the page's host */
  passkeyName?: string;
  /** Keep the browser outbox's items through sync (`setBrowserOutboxItems`); default true */
  outbox?: boolean;
  /** The user's signer for evolustr; default the NIP-07 one (`window.nostr`) when turned on */
  signer?: Signer;
  /** How evolustr reaches relays; default its pool (`poolRelays()`) */
  relays?: Relays;
  /** Where the database secret is kept on this device; default `webSecretCache()` */
  cache?: SecretCache;
  /**
   * The size at which what syncs moves to a fresh storage, in bytes as a relay counts them (every
   * change so far); default 100,000. Evolu's free relay takes some 300 KB of a user
   */
  maxBytes?: number;
  /**
   * How long a changed draft or setting waits for the next change before it is sent (ms); default
   * 5000. It is on this device at once. Evolu's relay counts every change it gets
   */
  settleMs?: number;
  /**
   * More of Evolu's config, e.g. `transports` (the Evolu relays the database syncs through;
   * `[]` keeps it on this device)
   */
  evolu?: Omit<Parameters<typeof createEvolu>[1], 'appName' | 'appOwner'>;
  /**
   * What components keep in `private` (its keepers) goes to these settings
   * (`kept:<key>`), synced in the part "Kept settings" the user can turn off; default true.
   * `false`: no `private` keeper is registered (the app may register its own)
   */
  keepSettings?: boolean;
  /** The label of the "Kept settings" part (e.g. translated) */
  keptLabel?: string;
}

export interface EvolustrSync {
  state: () => SyncState;
  /** Calls `listener` when the state changes, or what syncs (parts, secrets) */
  subscribe: (listener: (state: SyncState) => void) => () => void;
  /** The storage and relays it uses, once ready */
  details: () => Promise<SyncDetails | undefined>;
  /** Calls `listener` when a relay's status changes */
  onDetails: (listener: () => void) => () => void;
  /** Turns sync on (the user asked): connects, and remembers it for the next start */
  turnOn: () => Promise<SyncState>;
  /** The parts of what syncs, each with whether it's on */
  parts: () => Array<{ name: string; label: string; on: boolean }>;
  /** Switches a part on or off (the user's choice, remembered); what it covers moves over */
  setPart: (name: string, on: boolean) => Promise<void>;
  /**
   * The secret settings there are (API keys, passwords: `SyncPart.secrets` or named like one) in
   * the parts that are on, with their label and whether they sync or stay on this device
   */
  secrets: () => Promise<Array<{ name: string; label: string; synced: boolean }>>;
  /** Keeps a setting on this device (`false`) or syncs it again (the user's choice, remembered) */
  setSynced: (name: string, synced: boolean) => Promise<void>;
  /** After `needsUserAction`: confirms, asks the signer or a passkey, or takes the recovery phrase */
  unlock: (recoveryPhrase?: string) => Promise<SyncState>;
  /** After `vaultChanged`: the user's choice */
  resolveVaultChange: (choice: VaultChoice, recoveryPhrase?: string) => Promise<SyncState>;
  /** Turns sync off on this device (remembered); `deleteLocalData` also deletes the synced copy here */
  turnOff: (deleteLocalData?: boolean) => Promise<void>;
  /**
   * Takes this device's copy of an account's synced drafts and settings off it, e.g. when they
   * sign out and leave nothing here. The synced data stays
   */
  forget: (pubkey: string) => Promise<void>;
  /** The app's settings: those it syncs through evolustr, the others in this browser */
  settings: SettingsStore;
  /** The outbox's item store: synced items and local ones */
  items: OutboxItemStore;
  /** The evolustr client, once turned on (strict mode, recovery phrase, passkeys) */
  client: () => Evolustr | null;
  /** The app's Evolu database, once ready (its own tables and the sync tables) */
  evolu: () => SyncEvolu | null;
}
