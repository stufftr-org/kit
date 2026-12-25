/**
 * Turns the offline cache on in the browser: an IndexedDB cache that every read goes through
 * (`readThrough`), keeping what the keep plan names of what the user reads. Loading the user's
 * own events ahead costs a download, so it's off unless the app asks (`precache`), and then on
 * wifi only by default; what was loaded completely is remembered per user and kinds, so the next
 * load fills from there without gaps. The budget follows the browser's quota unless the user set one.
 */

import { isObject } from '@stufftr/core/helpers/json';
import { readStoredJson, recordOf } from '@stufftr/core/helpers/storedJson';
import { knownPublicKey, onKnownPublicKeyChange } from '@stufftr/signer';
import { mayDownload } from '../browser/connection';
import { runningParts, setRunningParts } from '../browser/running';
import { applyBudget, budgetFromQuota, type Freed, type StorageBudget } from '../budget';
import { type CacheStore, cacheStore } from '../cacheStore';
import type { KeepPlan } from '../keepPlan';
import { type PrecacheCoverage, type PrecacheOptions, precacheOwnEvents } from '../precache';
import { readThrough } from '../store';
import { indexedDbCache } from './indexedDbCache';

/** When loading ahead may run: on wifi (or where the browser can't tell), always, or the app's check */
export type DownloadWhen = 'wifi' | 'always' | (() => boolean);

export interface OfflineCacheOptions {
  /** IndexedDB database name; default `stufftr-cache` */
  name?: string;
  /** What to keep of what the user reads (`kinds`, `follows`, `conversations`, `seen`, …) */
  plan?: Omit<KeepPlan, 'pubkey'> | (() => Omit<KeepPlan, 'pubkey'>);
  /**
   * Load the user's own events ahead when they sign in: off by default. The plan's `kinds` apply
   * unless `kinds` is given; `when` defaults to `'wifi'`.
   */
  precache?: false | (PrecacheOptions & { when?: DownloadWhen });
  /** Bytes per category; default the user's saved budget, else from the browser's quota; `false`: none */
  budget?: StorageBudget | false;
}

export interface OfflineCache {
  store: CacheStore;
  /** The budget in use */
  budget: () => Promise<StorageBudget | undefined>;
  /** Saves the user's budget (this browser) and applies it */
  setBudget: (budget: StorageBudget) => Promise<Freed>;
  /** Loads the user's own events now (the user asked: on any connection); how many came */
  precache: (options?: PrecacheOptions) => Promise<number>;
  /**
   * Forgets what was loaded ahead, so the next load fetches it again (after the user removed
   * their own events from the device)
   */
  forgetCoverage: () => void;
  /** Stops reading through the cache (the data stays) */
  stop: () => void;
}

const budgetKey = (name: string) => `${name}:budget`;

const isSize = (value: unknown): value is number => typeof value === 'number' && value >= 0;

const asBudget = (value: unknown): StorageBudget | undefined => recordOf(isSize)(value);

/** The budget the user saved in this browser, if any */
export function savedBudget(name = 'stufftr-cache'): StorageBudget | undefined {
  return readStoredJson(budgetKey(name), asBudget, undefined);
}

const saveBudget = (name: string, budget: StorageBudget): void => {
  try {
    localStorage.setItem(budgetKey(name), JSON.stringify(budget));
  } catch {
    // private mode: the budget holds for this page only
  }
};

const coverageKey = (name: string, pubkey: string, kinds?: readonly number[]) =>
  `${name}:coverage:${pubkey}:${kinds ? [...kinds].sort((a, b) => a - b).join(',') : 'all'}`;

const asCoverage = (value: unknown): PrecacheCoverage | undefined =>
  isObject(value) && typeof value.from === 'number' && typeof value.to === 'number'
    ? { from: value.from, to: value.to }
    : undefined;

const readCoverage = (key: string): PrecacheCoverage | undefined => {
  return readStoredJson(key, asCoverage, undefined);
};

const writeCoverage = (key: string, coverage: PrecacheCoverage | undefined): void => {
  try {
    if (coverage) localStorage.setItem(key, JSON.stringify(coverage));
    else localStorage.removeItem(key);
  } catch {
    // private mode: the next load starts over
  }
};

const quota = async (): Promise<number | undefined> => {
  try {
    return (await navigator.storage?.estimate?.())?.quota;
  } catch {
    return undefined;
  }
};

const allowed = (when: DownloadWhen = 'wifi'): boolean =>
  when === 'always' || (when === 'wifi' ? mayDownload() : when());

/** Starts the offline cache; reads go through it until `stop()` */
export function startOfflineCache(options: OfflineCacheOptions = {}): OfflineCache {
  const name = options.name ?? 'stufftr-cache';
  const extra = () => (typeof options.plan === 'function' ? options.plan() : (options.plan ?? {}));
  const store = cacheStore(indexedDbCache(name), {
    plan: () => ({ ...extra(), pubkey: knownPublicKey() }),
  });
  const stopReading = readThrough(store);

  let chosen = options.budget === false ? undefined : (options.budget ?? savedBudget(name));
  const budget = async () =>
    options.budget === false ? undefined : (chosen ?? budgetFromQuota(await quota()));
  const fitBudget = async (): Promise<Freed> => {
    const now = await budget();
    return now ? applyBudget(store, now) : { count: 0, bytes: 0 };
  };
  void fitBudget().catch(() => {});

  const precacheNow = async (more: PrecacheOptions = {}): Promise<number> => {
    const pubkey = knownPublicKey();
    if (!pubkey) return 0;
    const settings = options.precache || {};
    const kinds = more.kinds ?? settings.kinds ?? extra().kinds;
    const key = coverageKey(name, pubkey, kinds);
    const result = await precacheOwnEvents(store, pubkey, {
      ...settings,
      ...more,
      kinds,
      coverage: readCoverage(key),
    });
    writeCoverage(key, result.coverage);
    await fitBudget();
    return result.loaded;
  };
  const onSignIn = (pubkey: string | undefined) => {
    if (!pubkey || !options.precache || !allowed(options.precache.when)) return;
    void precacheNow().catch(() => {});
  };
  onSignIn(knownPublicKey());
  const stopListening = onKnownPublicKeyChange(onSignIn);

  const cache: OfflineCache = {
    store,
    budget,
    setBudget: async (next) => {
      chosen = next;
      saveBudget(name, next);
      return fitBudget();
    },
    precache: precacheNow,
    forgetCoverage: () => {
      try {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith(`${name}:coverage:`)) localStorage.removeItem(key);
        }
      } catch {
        // nothing saved
      }
    },
    stop: () => {
      stopReading();
      stopListening();
      if (runningParts().cache === cache) setRunningParts({ cache: undefined });
    },
  };
  setRunningParts({ cache });
  return cache;
}
