/**
 * Syncing drafts and settings across the user's own devices through evolustr (#466): the user's
 * Evolu database, opened with their Nostr login. The app decides what syncs (`items`, `settings`);
 * everything else stays on the device, and files never sync. Until the user turns sync on and it
 * is unlocked, everything stays local; then what syncs moves over.
 */

import type { createEvolu, EvoluSchema } from '@evolu/common';
import type { ConnectResult, Evolustr, SecretCache, Status, UserAction } from '@evolustr/client';
import type { Nip07, Relays, Signer } from '@evolustr/core';
import { DEFAULT_RELAYS } from '@stufftr/signer';
import { deviceId, notifyOutboxChanged } from '../browser/device';
import { indexedDbStorage } from '../browser/indexedDb';
import { registerSettingsKeeper } from '../browser/keepers';
import { setBrowserOutboxItems } from '../browser/runner';
import { setRunningParts } from '../browser/running';
import { KEPT_SETTING_PREFIX } from '../keepers';
import { type SettingsStore, type SyncsSetting, splitSettings } from '../settings';
import type { OutboxItemStore } from '../storage';
import { localStorageSettings, moveLocalSettings } from '../storageSettings';
import { type SyncsItem, splitItemStore } from '../sync';
import {
  DEFAULT_SYNC_PARTS,
  isPartOn,
  partList,
  type SyncParts,
  secretLabel,
  syncRules,
} from '../syncParts';
import type { ConnectStep } from './connectSteps';
import { deferredSettings } from './deferredSettings';
import type { evoluItemStore, SyncEvolu } from './evoluStores';
import { askToMoveKept, isKeptSetting, KEPT_SYNC_PART, withKeptPart } from './keptSettings';
import type { Opened } from './open';
import { type SignedIn, watchSignIn } from './signIn';
import {
  readChoices,
  readLocalOnly,
  remember,
  remembered,
  saveChoices,
  saveLocalOnly,
} from './syncPrefs';
import { type VaultChange, vaultChange } from './vaultLookup';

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
  /** The app's settings: those it syncs through evolustr, the others in this browser */
  settings: SettingsStore;
  /** The outbox's item store: synced items and local ones */
  items: OutboxItemStore;
  /** The evolustr client, once turned on (strict mode, recovery phrase, passkeys) */
  client: () => Evolustr | null;
  /** The app's Evolu database, once ready (its own tables and the sync tables) */
  evolu: () => SyncEvolu | null;
}

type Connecting = Extract<SyncState, { state: 'connecting' }>;
const withStep = (state: Connecting, step: ConnectStep | undefined): Connecting => {
  const { step: _, ...rest } = state;
  return step ? { ...rest, step } : rest;
};
/** After this, "Connecting…" says the signer may be waiting for the user */
const SLOW_CONNECT_MS = 20_000;

const nostr = (): Nip07 | undefined => (globalThis as { nostr?: Nip07 }).nostr;

/**
 * Starts sync: on from the start with `autoStart`, else off until the user turns it on; then as
 * the user left it, on every start. Call it at app start, before the outbox is first used.
 */
/** Where this device keeps settings that don't sync, and those that do until sync is ready */
const LOCAL_PREFIX = 'stufftr:setting:';
const SYNCED_PREFIX = 'stufftr:synced-setting:';

export function startEvolustrSync(options: EvolustrSyncOptions = {}): EvolustrSync {
  const device = deviceId();
  const keep = options.keepSettings !== false;
  const appParts = options.parts ?? DEFAULT_SYNC_PARTS;
  const parts = keep ? withKeptPart(appParts, options.keptLabel) : appParts;
  let choices = readChoices();
  let localOnly = readLocalOnly();
  /** The user didn't say whether kept settings move: they stay on this device this page */
  let held = false;
  const ruleSet = () =>
    syncRules(parts, held ? { ...choices, [KEPT_SYNC_PART]: false } : choices, localOnly);
  let rules = ruleSet();
  const syncsItem: SyncsItem = (item) => rules.item(item);
  const syncsSetting: SyncsSetting = (name) => rules.setting(name);
  const listeners = new Set<(state: SyncState) => void>();
  let current: SyncState = { state: 'off' };
  let client: Evolustr | null = null;
  let synced: ReturnType<typeof evoluItemStore> | undefined;
  /** The account of the synced database, once ready */
  let owner: string | undefined;

  const set = (next: SyncState): SyncState => {
    current = next;
    for (const listener of listeners) listener(next);
    return next;
  };

  // Items: the synced side refuses writes until ready, so they stay local meanwhile
  const lazyItems: OutboxItemStore = {
    items: async (pubkey) => (synced ? synced.items(pubkey) : []),
    putItem: async (item) => {
      if (!synced) throw new Error('Sync is not ready');
      await synced.putItem(item);
    },
    removeItem: async (id) => synced?.removeItem(id),
  };
  const items = splitItemStore(indexedDbStorage(), lazyItems, { device, syncs: syncsItem });
  if (options.outbox !== false) {
    try {
      setBrowserOutboxItems(items);
    } catch {
      // the outbox was used before sync started: its items stay local this page
    }
  }
  const localSettings = localStorageSettings(LOCAL_PREFIX);
  // Settings a part syncs that this device kept before (the app added the part): moved first,
  // so they're found where the synced store reads them; switching parts later moves them (resync)
  moveLocalSettings(LOCAL_PREFIX, SYNCED_PREFIX, syncsSetting);
  const waitingSettings = localStorageSettings(SYNCED_PREFIX);
  const settingsBridge = deferredSettings(waitingSettings);
  const combinedSettings = splitSettings(localSettings, settingsBridge.store, syncsSetting);
  // What components keep in `private` (its keepers): these settings
  if (keep) registerSettingsKeeper(combinedSettings, undefined, KEPT_SETTING_PREFIX);

  let opened: Extract<Opened, { ok: true }> | undefined;
  let stopOpened = () => {};
  const resetOpened = () => {
    stopOpened();
    stopOpened = () => {};
    opened = undefined;
    client = null;
  };
  const syncEvolu = (): SyncEvolu | null => opened?.evolu() ?? null;

  /** Each connect's number: a late answer to an older one (another user, signed out) is dropped */
  let generation = 0;
  type Put = (next: SyncState) => SyncState;

  const becameReady = async (put: Put = set): Promise<SyncState> => {
    const evolu = syncEvolu();
    if (!evolu) return put({ state: 'error', message: 'The database did not open' });
    const stores = await import('./open');
    // The database is one account's: only its items move over, another account's on this
    // device stay here (#789)
    owner = client?.status()?.pubkey;
    synced = stores.evoluItemStore(evolu, owner);
    // Items kept here while sync was off move over, if the app syncs them
    for (const item of owner ? await indexedDbStorage().items(owner) : []) {
      if (syncsItem(item)) await items.putItem(item);
    }
    synced.onChange(notifyOutboxChanged);
    notifyOutboxChanged();
    if (keep) await moveKept();
    await settingsBridge.attach(stores.evoluSettingsStore(evolu), syncsSetting);
    remember(true);
    return put({ state: 'ready', status: client?.status() ?? null });
  };

  const handle = async (result: ConnectResult, put: Put): Promise<SyncState> => {
    if (result.state === 'ready') return becameReady(put);
    if (result.state === 'needsUserAction') return put(result);
    return put({ state: 'vaultChanged', ...vaultChange(result, opened?.lastVaultLookup()) });
  };

  const connect = async (): Promise<SyncState> => {
    const run = ++generation;
    const put: Put = (next) => (run === generation ? set(next) : current);
    if (!opened) {
      put({ state: 'connecting' });
      const { openEvolustr } = await import('./open');
      const next = openEvolustr(
        { ...options, relayUrls: options.relayUrls ?? DEFAULT_RELAYS },
        nostr()
      );
      if (!next.ok) return put({ state: 'error', message: next.message });
      opened = next;
      client = next.client;
      const stops = [
        next.onOtherTab((otherTab) => {
          if (current.state === 'connecting') set({ ...current, otherTab });
        }),
        next.onStep((step) => {
          if (current.state === 'connecting') set(withStep(current, step));
        }),
        // The database couldn't start (e.g. its SQLite file didn't load): drop the failed worker
        // so Try again starts a fresh one instead of looping at Unlock
        next.onFailure((message) => {
          if (opened === next && current.state !== 'ready' && current.state !== 'off') {
            generation++;
            resetOpened();
            set({ state: 'error', message: `The synced data couldn't open here: ${message}` });
          }
        }),
      ];
      stopOpened = () => {
        for (const stop of stops) stop?.();
      };
    }
    put({ state: 'connecting' });
    // A signer that doesn't answer leaves connect waiting: said after a while, with a way out
    const slow = setTimeout(() => {
      if (current.state === 'connecting' && !current.otherTab) set({ ...current, slow: true });
    }, SLOW_CONNECT_MS);
    const result = await opened.client.connect().finally(() => clearTimeout(slow));
    if (run !== generation) return current;
    return result.ok
      ? handle(result.value, put)
      : put({ state: 'error', message: result.error.message });
  };

  /**
   * Turns sync on; anything that stops it (e.g. its code didn't load: a deploy replaced it, or
   * offline) is said as an error with Retry, never left at "Connecting…" (#517)
   */
  const turnOn = (): Promise<SyncState> => {
    const run = generation + 1;
    return connect().catch((error: unknown) =>
      run !== generation
        ? current
        : set({
            state: 'error',
            message: `Sync couldn't start: ${error instanceof Error ? error.message : String(error)}`,
          })
    );
  };

  /**
   * Signed out: the session closes (its key leaves this device's cache; the synced data stays
   * here, encrypted), and settings and drafts are this device's again until someone signs in
   */
  const pause = async () => {
    generation++;
    synced = undefined;
    owner = undefined;
    settingsBridge.detach();
    await client?.logout().catch(() => {});
    notifyOutboxChanged();
    set({ state: 'signedOut' });
  };

  const settle = async (
    result: { ok: true } | { ok: false; error: { message: string } },
    put: Put = set
  ): Promise<SyncState> =>
    result.ok ? becameReady(put) : put({ state: 'error', message: result.error.message });

  /**
   * An answer of the user's (unlock, a choice) that may wait for the signer or a passkey: shown as
   * "Connecting…" with its steps, said when slow, and an error if it throws (#600), so a press
   * never looks like nothing happened
   */
  const answer = async (
    run: () => Promise<{ ok: true } | { ok: false; error: { message: string } }>
  ): Promise<SyncState> => {
    const attempt = ++generation;
    const put: Put = (next) => (attempt === generation ? set(next) : current);
    put({ state: 'connecting' });
    const slow = setTimeout(() => {
      if (attempt === generation && current.state === 'connecting' && !current.otherTab) {
        set({ ...current, slow: true });
      }
    }, SLOW_CONNECT_MS);
    try {
      return await settle(await run(), put);
    } catch (error) {
      return put({
        state: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      clearTimeout(slow);
    }
  };

  /**
   * Sync became active: kept settings waiting on this device move to the private space only if
   * the user says so (asked once; their answer is the "Kept settings" part's choice)
   */
  const moveKept = async () => {
    if (choices[KEPT_SYNC_PART] !== undefined || !isPartOn(parts, choices, KEPT_SYNC_PART)) return;
    const waiting = Object.keys(await waitingSettings.all()).filter(isKeptSetting);
    if (waiting.length === 0) return;
    const answer = await askToMoveKept(waiting.length);
    if (answer) {
      choices = { ...choices, [KEPT_SYNC_PART]: answer === 'target' };
      saveChoices(choices);
    } else held = true;
    rules = ruleSet();
    await resync();
  };

  /** The account's items where the parts say now (once sync is ready; only its own, #789) */
  const moveItems = async () => {
    if (!synced || !owner) return;
    const mine = [...(await indexedDbStorage().items(owner)), ...(await synced.items(owner))];
    for (const item of mine) await items.putItem(item);
    notifyOutboxChanged();
  };

  /** After the parts changed: what syncs now moves over, what doesn't comes back */
  const resync = async () => {
    // Items move once sync is ready; settings also before (the bridge keeps them meanwhile)
    await moveItems();
    const bridge = settingsBridge.store;
    for (const [name, value] of Object.entries(await localSettings.all())) {
      if (syncsSetting(name)) {
        await bridge.set(name, value);
        await localSettings.remove(name);
      }
    }
    for (const [name, value] of Object.entries(await bridge.all())) {
      if (!syncsSetting(name)) {
        await localSettings.set(name, value);
        await bridge.remove(name);
      }
    }
  };

  // On at start: turned on before on this device, or the app syncs from the start and the user
  // didn't turn it off (no prompt once unlocked: the secret is cached here). It follows who is
  // signed in: starts once someone is, pauses when they sign out, connects again for another user
  const wanted = () => remembered() ?? options.autoStart ?? false;
  let user: SignedIn | undefined;
  const follow = async (who: SignedIn) => {
    if (!who.signedIn) {
      user = undefined;
      if (wanted()) await pause();
      return;
    }
    if (!wanted()) return;
    const previous = user;
    user = who;
    const switched = previous?.pubkey && who.pubkey && previous.pubkey !== who.pubkey;
    if (previous && !switched) return;
    if (switched) await pause();
    await turnOn();
  };
  if (options.signer) {
    if (wanted()) void turnOn();
  } else watchSignIn((who) => void follow(who));

  const sync: EvolustrSync = {
    state: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    turnOn,
    parts: () => partList(parts, choices),
    setPart: async (name, on) => {
      choices = { ...choices, [name]: on };
      saveChoices(choices);
      if (name === KEPT_SYNC_PART) held = false;
      rules = ruleSet();
      await resync();
      set(current);
    },
    secrets: async () => {
      const everything = { ...(await localSettings.all()), ...(await combinedSettings.all()) };
      const known = Object.values(parts).flatMap((part) => Object.keys(part.secrets ?? {}));
      const names = [...new Set([...known, ...Object.keys(everything), ...localOnly])];
      const on = syncRules(parts, choices);
      return names
        .filter((name) => on.setting(name))
        .flatMap((name) => {
          const label = secretLabel(parts, name);
          return label ? [{ name, label, synced: !localOnly.has(name) }] : [];
        });
    },
    setSynced: async (name, synced) => {
      localOnly = new Set(localOnly);
      if (synced) localOnly.delete(name);
      else localOnly.add(name);
      saveLocalOnly(localOnly);
      rules = ruleSet();
      await resync();
      set(current);
    },
    unlock: async (recoveryPhrase) => {
      if (!client) return turnOn();
      const unlocking = client;
      if (current.state === 'needsUserAction' && current.action === 'recoveryPhrase') {
        return answer(() => unlocking.restoreFromPhrase(recoveryPhrase ?? ''));
      }
      return answer(() => unlocking.unlock(recoveryPhrase ? { recoveryPhrase } : undefined));
    },
    resolveVaultChange: async (choice, recoveryPhrase) => {
      if (!client) return turnOn();
      const resolving = client;
      return answer(() =>
        resolving.resolveVaultChange(choice, recoveryPhrase ? { recoveryPhrase } : undefined)
      );
    },
    turnOff: async (deleteLocalData = false) => {
      remember(false);
      // The synced items stay on this device, now local only
      for (const item of (await synced?.items().catch(() => [])) ?? []) {
        await indexedDbStorage().putItem(item);
      }
      synced = undefined;
      await client?.logout({ deleteLocalData });
      resetOpened();
      notifyOutboxChanged();
      set({ state: 'off' });
    },
    settings: combinedSettings,
    items,
    client: () => client,
    evolu: () => (current.state === 'ready' ? syncEvolu() : null),
  };
  setRunningParts({ sync });
  return sync;
}
