/**
 * Syncing drafts and settings across the user's own devices through evolustr (#466): the user's
 * Evolu database, opened with their Nostr login. What packages registered (`registerStores`) goes
 * where the user, the app's presets or its contract say (ADR-0033); everything else stays on the
 * device, and files never sync. Until sync is unlocked, everything stays local; then what syncs
 * moves over.
 */

import type { ConnectResult, Evolustr } from '@evolustr/client';
import type { Nip07 } from '@evolustr/core';
import { fail } from '@stufftr/core/helpers/result';
import { DEFAULT_RELAYS, DRY_RUN_CHANGE_EVENT, isDryRun } from '@stufftr/signer';
import { deviceId, notifyOutboxChanged } from '../browser/device';
import { indexedDbStorage } from '../browser/indexedDb';
import { registerSettingsKeeper } from '../browser/keepers';
import { setBrowserOutboxItems } from '../browser/runner';
import { setRunningParts } from '../browser/running';
import { DRAFT_STORES } from '../draftStores';
import { KEPT_SETTING_PREFIX } from '../keepers';
import { splitSettings } from '../settings';
import { settler } from '../settle';
import { localStorageSettings, moveLocalSettings } from '../storageSettings';
import { onStoreChoicesChange } from '../storeChoices';
import { onStoresChange, registerStores, setStorePresets } from '../storeRegistry';
import { splitItemStore } from '../sync';
import { choiceSync } from './choiceSync';
import type { ConnectStep } from './connectSteps';
import { deferredSettings } from './deferredSettings';
import type { evoluItemStore, SyncEvolu } from './evoluStores';
import { keepLocalOnly, switchStoreAccount } from './keptHere';
import {
  itemStaysHere,
  itemSyncs,
  moveStored,
  removeSynced,
  type StoredSides,
  settingSyncs,
} from './moveStored';
import type { Opened } from './open';
import { type SignedIn, watchSignIn } from './signIn';
import { syncedItems } from './syncedItems';
import { copyOwner, remember, remembered, saveCopyOwner } from './syncPrefs';
import type { EvolustrSync, EvolustrSyncOptions, SyncState } from './syncTypes';
import { vaultChange } from './vaultLookup';

type Connecting = Extract<SyncState, { state: 'connecting' }>;
const withStep = (state: Connecting, step: ConnectStep | undefined): Connecting => {
  const { step: _, ...rest } = state;
  return step ? { ...rest, step } : rest;
};
/** After this, "Connecting…" says the signer may be waiting for the user */
const SLOW_CONNECT_MS = 20_000;

/** How long a change waits for the next one before it's sent */
const SETTLE_MS = 5000;

const nostr = (): Nip07 | undefined => (globalThis as { nostr?: Nip07 }).nostr;

/** Where this device keeps settings that don't sync, and those that do until sync is ready */
const LOCAL_PREFIX = 'stufftr:setting:';
const SYNCED_PREFIX = 'stufftr:synced-setting:';
/** This device's copy of what's synced, shown while sync connects (#1009) */
const COPY_PREFIX = 'stufftr:synced-copy:';
const REMOVED_PREFIX = 'stufftr:synced-removed:';
const REMOVED_ITEMS_PREFIX = 'stufftr:synced-removed-item:';
/** Which epoch of an account's storage this device is in */
const EPOCH_KEY = 'stufftr:evolustr-sync:epoch:';
const COPY_DATABASE = 'stufftr-outbox-synced';

/**
 * Starts sync: once someone signs in, unless the user turned it off here (`autoStart: false`: only
 * once they turn it on); then as the user left it, on every start. Call it at app start, before
 * the outbox is first used.
 */
export function startEvolustrSync(options: EvolustrSyncOptions = {}): EvolustrSync {
  const device = deviceId();
  const keep = options.keepSettings !== false;
  setStorePresets(options.presets ?? {});
  registerStores(DRAFT_STORES);
  keepLocalOnly();
  const listeners = new Set<(state: SyncState) => void>();
  const detailListeners = new Set<() => void>();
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
  const itemsBridge = syncedItems(
    indexedDbStorage(COPY_DATABASE),
    localStorageSettings(REMOVED_ITEMS_PREFIX)
  );
  const local = indexedDbStorage();
  const sending = settler(options.settleMs ?? SETTLE_MS);
  // The page may not come back: another device should have what was typed here
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void sending.flush();
  });
  const items = splitItemStore(local, itemsBridge.store, {
    device,
    syncs: itemSyncs,
    staysHere: itemStaysHere,
    settle: sending,
  });
  if (options.outbox !== false) {
    try {
      setBrowserOutboxItems(items);
    } catch {
      // the outbox was used before sync started: its items stay local this page
    }
  }
  const localSettings = localStorageSettings(LOCAL_PREFIX);
  // Settings that sync and this device kept before (their package registered them since): moved
  // first, so they're found where the synced store reads them
  moveLocalSettings(LOCAL_PREFIX, SYNCED_PREFIX, settingSyncs);
  const waitingSettings = localStorageSettings(SYNCED_PREFIX);
  /** Each account's copy of its own: one that comes back finds its settings at once (#1021) */
  const settingsCopy = (pubkey: string) => ({
    values: localStorageSettings(`${COPY_PREFIX}${pubkey}:`),
    removed: localStorageSettings(`${REMOVED_PREFIX}${pubkey}:`),
  });
  const settingsBridge = deferredSettings(
    waitingSettings,
    settingsCopy(copyOwner() ?? ''),
    sending
  );
  const combinedSettings = splitSettings(localSettings, settingsBridge.store, settingSyncs);
  // What components keep in `private` (its keepers): these settings
  if (keep) registerSettingsKeeper(combinedSettings, undefined, KEPT_SETTING_PREFIX);

  let opened: Extract<Opened, { ok: true }> | undefined;
  let stopOpened = () => {};
  const resetOpened = () => {
    stopOpened();
    stopOpened = () => {};
    opened?.close();
    opened = undefined;
    client = null;
  };
  /** The database is closed: this device's copy is used until it's open again */
  const detach = () => {
    choices.detach();
    synced = undefined;
    owner = undefined;
    itemsBridge.detach();
    settingsBridge.detach();
    notifyOutboxChanged();
  };
  const choices = choiceSync(device, () => set(current));
  /** The settings' copy and the choices are one account's: another's never count */
  const copyIsOf = (pubkey: string | undefined) => {
    if (pubkey) switchStoreAccount(pubkey);
    if (!pubkey || copyOwner() === pubkey) return;
    saveCopyOwner(pubkey);
    settingsBridge.use(settingsCopy(pubkey));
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
    opened?.watch();
    const storage = owner
      ? await opened?.openEpochs(evolu, {
          key: `${EPOCH_KEY}${owner}`,
          onNext: () => void followEpoch(),
        })
      : undefined;
    synced = stores.evoluItemStore(evolu, owner, storage);
    copyIsOf(owner);
    const syncedSettings = stores.evoluSettingsStore(evolu, storage);
    await choices.attach(syncedSettings);
    // What another account's choices moved is where it goes before items go over
    await moving;
    if (owner) {
      await itemsBridge.attach(synced, owner);
      await itemsBridge.moveOver(local, owner, (item) => itemSyncs(item) && items.putItem(item));
    }
    synced.onChange(notifyOutboxChanged);
    notifyOutboxChanged();
    await settingsBridge.attach(syncedSettings, settingSyncs);
    opened?.followRelays(syncedSettings);
    remember(true);
    return put({ state: 'ready', status: client?.status() ?? null });
  };

  /** The next epoch began, here or on another device */
  const followEpoch = async () => {
    if (current.state !== 'ready') return;
    detach();
    await becameReady().catch(() => {});
  };

  const handle = async (result: ConnectResult, put: Put): Promise<SyncState> => {
    if (result.state === 'ready') return becameReady(put);
    if (result.state === 'needsUserAction') return put(result);
    return put({ state: 'vaultChanged', ...vaultChange(result, opened?.lastVaultLookup()) });
  };

  /**
   * What the signer alone can open is asked of it at once, so another device starts like the
   * first; refused, or where only the user can go on (passkey, phrase), it waits for them
   */
  const openedBySigner = async (
    by: Evolustr,
    result: Awaited<ReturnType<Evolustr['connect']>>
  ): Promise<typeof result> => {
    if (!result.ok || result.value.state !== 'needsUserAction') return result;
    if (result.value.action !== 'signerUnlock') return result;
    const unlocked = await by.unlock().catch(() => undefined);
    return unlocked?.ok ? { ok: true, value: { ...unlocked.value, state: 'ready' } } : result;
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
        next.onDetails(() => {
          for (const listener of detailListeners) listener();
        }),
        next.onStep((step) => {
          if (current.state === 'connecting') set(withStep(current, step));
        }),
        next.onReopen(() => {
          if (opened !== next) return;
          detach();
          resetOpened();
          void turnOn();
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
    const by = opened.client;
    const result = await by
      .connect()
      .then((first) => (run === generation ? openedBySigner(by, first) : first))
      .finally(() => clearTimeout(slow));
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
  const pause = async (isSwitch = false) => {
    generation++;
    const leaving = owner;
    // What still waits is this account's: it goes before the next one's database is open
    await sending.flush();
    detach();
    // Drafts are texts: gone from here with who signs out, not with a switch between accounts
    if (leaving && !isSwitch) await itemsBridge.forget(leaving);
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

  const sides = (): StoredSides => ({
    local,
    items,
    ...(synced ? { synced } : {}),
    ...(owner ? { owner } : {}),
    localSettings,
    waiting: waitingSettings,
    bridge: settingsBridge.store,
  });
  /** After a choice changed, or a package registered its data: all where it goes now */
  let moving = Promise.resolve();
  const resync = (): Promise<void> => {
    moving = moving
      .then(() => moveStored(sides()))
      .catch(() => {})
      .then(notifyOutboxChanged);
    return moving;
  };
  onStoreChoicesChange(() => void resync().then(() => set(current)));
  onStoresChange(() => {
    keepLocalOnly();
    void resync();
  });

  // On at start unless the user turned it off here (no prompt once unlocked: the secret is cached). It follows who is
  // signed in: starts once someone is, pauses when they sign out, connects again for another user
  // Not by itself in test mode: the first start publishes the key of the synced data
  const wanted = () => remembered() ?? ((options.autoStart ?? true) && !isDryRun());
  let latest: SignedIn = { signedIn: false };
  let user: SignedIn | undefined;
  const follow = async (who: SignedIn) => {
    latest = who;
    if (!who.signedIn) {
      const wasSyncing = user !== undefined;
      user = undefined;
      if (wasSyncing || wanted()) await pause();
      return;
    }
    if (!wanted()) return;
    const previous = user;
    user = who;
    const switched = previous?.pubkey && who.pubkey && previous.pubkey !== who.pubkey;
    if (previous && !switched) return;
    if (switched) await pause(true);
    copyIsOf(who.pubkey);
    await turnOn();
  };
  if (options.signer) {
    if (wanted()) void turnOn();
  } else {
    watchSignIn((who) => void follow(who));
    globalThis.addEventListener?.(DRY_RUN_CHANGE_EVENT, () => {
      if (latest.signedIn) void follow(latest);
    });
  }

  const sync: EvolustrSync = {
    state: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    details: async () => (current.state === 'ready' ? opened?.details() : undefined),
    onDetails: (listener) => {
      detailListeners.add(listener);
      return () => {
        detailListeners.delete(listener);
      };
    },
    setRelays: async (relays) => {
      if (current.state !== 'ready' || !opened) return fail('Sync is not on');
      await sending.flush();
      return opened.setRelays(relays);
    },
    turnOn,
    settled: resync,
    choices: choices.state,
    joinChoices: choices.join,
    removeSynced: (ref) => moving.then(() => removeSynced(sides(), ref)),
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
      // What was synced stays on this device, now only here: also while it was connecting
      for (const item of await items.items().catch(() => [])) await local.putItem(item);
      const settings = await settingsBridge.store.all().catch(() => ({}));
      detach();
      for (const [name, value] of Object.entries(settings)) await waitingSettings.set(name, value);
      await Promise.all([itemsBridge.forget(), settingsBridge.forget()]);
      await client?.logout({ deleteLocalData });
      resetOpened();
      set({ state: 'off' });
    },
    forget: async (pubkey) => {
      await Promise.all([itemsBridge.forget(pubkey), settingsBridge.forget(settingsCopy(pubkey))]);
    },
    settings: combinedSettings,
    items,
    client: () => client,
    evolu: () => (current.state === 'ready' ? syncEvolu() : null),
  };
  setRunningParts({ sync });
  return sync;
}
