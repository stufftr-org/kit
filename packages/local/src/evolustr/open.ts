/// <reference lib="esnext.disposable" />
/**
 * Opening evolustr and the app's Evolu database: loaded only when the user turns sync on
 * (`startEvolustrSync`), so apps that start sync off don't load Evolu or evolustr before.
 */

import { AppName, createEvolu, type EvoluSchema, WebSocketUrl } from '@evolu/common';
import { createEvoluDeps, createRun } from '@evolu/web';
import {
  createEvolustr,
  detectCapableSigner,
  type Evolustr,
  evoluDatabases,
  type SecretCache,
  webSecretCache,
} from '@evolustr/client';
import {
  appIdFromOrigin,
  type Nip07,
  nip07Signer,
  poolRelays,
  type Relays,
  type Signer,
  webauthnPasskeys,
} from '@evolustr/core';
import type { Result } from '@stufftr/core/helpers/result';
import { knownPublicKey } from '@stufftr/signer';
import { storageCode, storageDetails } from '../evolu/details';
import { type EpochOptions, type Epochs, openEpochs } from '../evolu/epochs';
import { onOtherTabClosed, onWorkerEnd } from '../evolu/workerWatch';
import type { SettingsStore } from '../settings';
import { type ConnectStep, stepTracker, trackedCapable, trackedSigner } from './connectSteps';
import { evoluItemStore, evoluSettingsStore, ownEpochs, type SyncEvolu } from './evoluStores';
import { ownRelays } from './ownRelays';
import { type LocalSyncSchema, localSyncSchema } from './schema';
import type { SyncDetails } from './syncTypes';
import { type VaultLookup, watchVaultLookups } from './vaultLookup';

export { evoluItemStore, evoluSettingsStore };

export interface OpenOptions {
  appId?: string;
  gateways?: string[];
  relayUrls: string[];
  appSchema?: EvoluSchema;
  passkeyName?: string;
  signer?: Signer;
  relays?: Relays;
  cache?: SecretCache;
  evolu?: Omit<Parameters<typeof createEvolu>[1], 'appName' | 'appOwner'>;
}

export type Opened =
  | {
      ok: true;
      client: Evolustr;
      evolu: () => SyncEvolu | null;
      /**
       * Calls `listener` with whether this tab waits for another tab holding the database (Evolu's
       * OtherBuildRunningError: from the CDN, each tab has its own worker, so one tab syncs at a
       * time and the next takes over when it closes)
       */
      onOtherTab: (listener: (waiting: boolean) => void) => () => void;
      /**
       * Calls `listener` with any other error of Evolu's (e.g. its database couldn't start: the
       * SQLite file didn't load), as the most specific message it has
       */
      onFailure: (listener: (message: string) => void) => () => void;
      /**
       * Calls `listener` when this has to be closed and opened again: the browser ended its worker,
       * or the other tab this one waited for is closed
       */
      onReopen: (listener: () => void) => () => void;
      /** The storage and relays, once the database is open */
      details: () => Promise<SyncDetails | undefined>;
      /** Calls `listener` when a relay's status changes */
      onDetails: (listener: () => void) => () => void;
      /** Opens the epochs of the user's storage (`openEpochs`), again after the next began */
      openEpochs: (
        evolu: SyncEvolu,
        options: Pick<EpochOptions, 'key' | 'onNext'>
      ) => Promise<Epochs>;
      /** Tells that the database is open: from now on its worker is watched (`onReopen`) */
      watch: () => void;
      /** Uses the relays chosen for the storage on any device, by its synced settings (`onReopen`) */
      followRelays: (settings: SettingsStore) => void;
      /** The user's choice of Evolu relays for it; opens it again with them (`onReopen`) */
      setRelays: (relays: readonly string[]) => Promise<Result<void>>;
      /** Ends what this holds: its database's locks and connections */
      close: () => void;
      /** Calls `listener` with the step connect waits on (a signer request, the relays, …) */
      onStep: (listener: (step: ConnectStep | undefined) => void) => () => void;
      /** What the relays answered when connect last looked for the vault (#677) */
      lastVaultLookup: () => VaultLookup | undefined;
    }
  | { ok: false; message: string };

/** The innermost message of an error and its causes (Evolu nests them), with its type */
function errorMessage(error: unknown): string {
  let message = '';
  let type = '';
  for (let at = error, depth = 0; at && typeof at === 'object' && depth < 8; depth++) {
    const e = at as { message?: unknown; type?: unknown; cause?: unknown; error?: unknown };
    if (typeof e.message === 'string' && e.message) message = e.message;
    if (typeof e.type === 'string' && !type) type = e.type;
    at = e.cause ?? e.error;
  }
  return message || type || 'Unknown error';
}

/**
 * The signer, answering `getPublicKey` from who the app knows is signed in (`knownPublicKey`)
 * instead of asking it: each ask can be a prompt in the user's signer
 */
const withKnownPublicKey = (signer: Signer): Signer =>
  new Proxy(signer, {
    get(target, key) {
      if (key === 'getPublicKey') {
        return () => {
          const known = knownPublicKey();
          return known ? Promise.resolve(known) : target.getPublicKey();
        };
      }
      const value = (target as unknown as Record<PropertyKey, unknown>)[key];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

/** How long a relay that is taken out may take to get the note about it */
const SENT_TIMEOUT_MS = 5000;

/** How long a capable signer may take to say what it can (it needs no user action) */
const CAPABILITIES_TIMEOUT_MS = 10_000;

/**
 * A capable signer whose `capabilities()` gives up after `ms` (evolustr then treats it as a
 * standard signer): one that never answers would leave connect waiting forever (#514).
 * `getWrapKey()` keeps waiting: it may wait for the user's click.
 */
function withCapabilitiesTimeout<T extends { capabilities: () => Promise<unknown> }>(
  capable: T | undefined,
  ms = CAPABILITIES_TIMEOUT_MS
): T | undefined {
  if (!capable) return undefined;
  return new Proxy(capable, {
    get(target, key) {
      if (key === 'capabilities') {
        return () =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('The signer did not answer')), ms);
            target.capabilities().then(
              (value) => {
                clearTimeout(timer);
                resolve(value);
              },
              (error: unknown) => {
                clearTimeout(timer);
                reject(error);
              }
            );
          });
      }
      const value = (target as unknown as Record<PropertyKey, unknown>)[key];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/** The evolustr client over the app's database (its tables and the sync tables) */
export function openEvolustr(options: OpenOptions, nip07: Nip07 | undefined): Opened {
  const steps = stepTracker();
  const given = options.signer ?? (nip07 ? withKnownPublicKey(nip07Signer(nip07)) : undefined);
  if (!given) return { ok: false, message: 'Sign in first' };
  const signer = trackedSigner(given, steps);
  const found = options.appId
    ? { ok: true as const, value: options.appId }
    : appIdFromOrigin(location.origin, options.gateways ?? []);
  if (!found.ok) return { ok: false, message: found.error.message };
  const reopen = new Set<() => void>();
  const otherTab = new Set<(waiting: boolean) => void>();
  const stops: (() => void)[] = [];
  let epochs: Epochs | undefined;
  const askToReopen = () => {
    for (const listener of reopen) listener();
  };
  const deps = createEvoluDeps({
    // Without `SharedWorker` one tab syncs at a time
    onSharedWorkerUnsupported: () => {
      for (const listener of otherTab) listener(true);
      stops.push(onOtherTabClosed(askToReopen));
    },
  });
  const run = createRun(deps);
  const lookups = watchVaultLookups(options.relays ?? poolRelays());
  /** Until the relays in use have what was written by `at`, or for a while: one may be gone */
  const sent = async (at: number): Promise<void> => {
    const until = Date.now() + SENT_TIMEOUT_MS;
    const isSent = async () =>
      (await details())?.relays.every((relay) => (relay.upToDateSince ?? 0) >= at) ?? true;
    while (Date.now() < until && !(await isSent()))
      await new Promise((resolve) => setTimeout(resolve, 200));
  };
  const chosen = ownRelays({
    signer,
    relays: lookups.relays,
    relayUrls: options.relayUrls,
    onOther: askToReopen,
    sent,
  });
  /** An app without relays keeps the database on the device: then nobody chooses one */
  const isOnlyHere = options.evolu?.transports?.length === 0;
  const chosenTransports = async (id: string) => {
    const [first, ...others] = isOnlyHere ? [] : await chosen.atOpen(await storageCode(id));
    const at = (url: string) => ({ type: 'WebSocket' as const, url: WebSocketUrl.orThrow(url) });
    return first ? { transports: [at(first), ...others.map(at)] as const } : {};
  };
  const databases = evoluDatabases({
    appId: found.value,
    schema: { ...(options.appSchema ?? {}), ...localSyncSchema } as LocalSyncSchema,
    createEvolu: async ({ schema, appOwner, appName }) =>
      run.ok(
        createEvolu(schema, {
          ...options.evolu,
          ...(await chosenTransports(appOwner.id)),
          appName: AppName.orThrow(appName),
          appOwner,
          onDatabaseDeleted: () => {},
        })
      ),
  });
  const client = createEvolustr(
    {
      signer,
      relays: lookups.relays,
      openDatabase: databases.open,
      cache: options.cache ?? webSecretCache(),
      passkeys: webauthnPasskeys({ rpName: options.passkeyName ?? location.hostname }),
      ...(nip07 && !options.signer
        ? {
            capableSigner: trackedCapable(
              withCapabilitiesTimeout(detectCapableSigner(nip07)),
              steps
            ),
          }
        : {}),
    },
    {
      appId: found.value,
      relayUrls: options.relayUrls,
      onProgress: steps.onProgress,
      // A second device starts by itself, as the first did (#1032)
      confirmWeakOnNewDevice: false,
    }
  );
  const details = async (): Promise<SyncDetails | undefined> => {
    const evolu = databases.current();
    if (!evolu) return undefined;
    const owner = epochs?.owner ?? evolu.appOwner;
    const storage = await storageDetails(
      deps.syncState.get(),
      { name: evolu.name, owner, id: evolu.appOwner.id, read: epochs?.read },
      await epochs?.bytes()
    );
    return { ...storage, keyRelays: options.relayUrls };
  };
  return {
    ok: true,
    client,
    // The open database, seen through its sync tables (the app's own are the app's)
    evolu: () => (databases.current() as unknown as SyncEvolu | null) ?? null,
    onOtherTab: (listener) => {
      otherTab.add(listener);
      const stop = deps.evoluError.subscribe(() =>
        listener(deps.evoluError.get()?.type === 'OtherBuildRunningError')
      );
      return () => {
        otherTab.delete(listener);
        stop();
      };
    },
    onReopen: (listener) => {
      reopen.add(listener);
      return () => {
        reopen.delete(listener);
      };
    },
    details,
    onDetails: (listener) => deps.syncState.subscribe(listener),
    openEpochs: async (evolu, given) => {
      epochs?.close();
      epochs = await openEpochs(evolu, {
        ...given,
        ...ownEpochs(evolu),
        states: deps.syncState,
      });
      return epochs;
    },
    watch: () => {
      stops.push(onWorkerEnd(askToReopen));
    },
    followRelays: (settings) => {
      if (!isOnlyHere) chosen.follow(settings);
    },
    setRelays: chosen.choose,
    close: () => {
      chosen.close();
      for (const stop of stops.splice(0)) stop();
      epochs?.close();
      deps[Symbol.dispose]();
    },
    onFailure: (listener) =>
      deps.evoluError.subscribe(() => {
        const error = deps.evoluError.get();
        if (error && error.type !== 'OtherBuildRunningError') listener(errorMessage(error));
      }),
    onStep: steps.subscribe,
    lastVaultLookup: lookups.last,
  };
}
