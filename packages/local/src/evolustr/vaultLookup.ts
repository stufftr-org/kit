/**
 * Distinguishing relay connectivity failures from a genuinely missing vault (#677):
 * wraps evolustr's `Relays` to record which relays answered vs timed out/failed,
 * persists evolustr's non-secret `hints` (including whether a recovery phrase was set),
 * and classifies `vaultChanged` states without offering phrase recovery or "Start over"
 * when relays simply didn't answer.
 */

import type { ConnectResult } from '@evolustr/client';
import {
  type QueryResult,
  type Relays,
  sha256Hex,
  VAULT_KIND,
  type VaultChoice,
} from '@evolustr/core';

export interface RelayLookup {
  /** Total number of relays queried */
  total: number;
  /** Relays that sent EOSE before timeout */
  answered: readonly string[];
  /** Relays that timed out or closed (may still hold the vault) */
  pending: readonly string[];
  /** Relays that failed hard (e.g. connection refused) */
  failed: readonly string[];
  /** Whether any matching vault event was returned */
  found: boolean;
}

export interface HintsStore {
  readonly get: (key: string) => Promise<string | null>;
  readonly set: (key: string, value: string) => Promise<void>;
  readonly remove: (key: string) => Promise<void>;
}

/** True when at least one relay may still hold the vault (no answer yet, or 0 answered) */
export const isIncompleteLookup = (lookup: RelayLookup | undefined): boolean =>
  lookup !== undefined && (lookup.answered.length === 0 || lookup.pending.length > 0);

const toLookup = (total: number, result: QueryResult): RelayLookup => {
  const pending = result.pending ?? result.failed;
  const pendingSet = new Set(pending);
  return {
    total,
    answered: result.answered,
    pending,
    failed: result.failed.filter((url) => !pendingSet.has(url)),
    found: result.events.length > 0,
  };
};

/** Wraps `relays` to record the latest vault lookup's per-relay outcome */
export function trackedRelays(relays: Relays): {
  relays: Relays;
  lastLookup: () => RelayLookup | undefined;
  reset: () => void;
} {
  let latest: RelayLookup | undefined;
  return {
    relays: {
      query: async (urls, filter, timeoutMs, opts) => {
        const result = await relays.query(urls, filter, timeoutMs, opts);
        const isVault = filter.kinds?.includes(VAULT_KIND) ?? false;
        if (isVault) {
          latest = toLookup(urls.length, result);
          if (result.rest) {
            void result.rest.then(
              (full) => {
                latest = toLookup(urls.length, full);
              },
              () => undefined
            );
          }
        }
        return result;
      },
      publish: (urls, event, timeoutMs) => relays.publish(urls, event, timeoutMs),
    },
    lastLookup: () => latest,
    reset: () => {
      latest = undefined;
    },
  };
}

/** Non-secret device hints store for `@evolustr/client` (`phraseConfirmed`, `strict` mode) */
export function localStorageHints(): HintsStore {
  return {
    get: async (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: async (key, value) => {
      try {
        localStorage.setItem(key, value);
      } catch {
        // private mode: hints stay for the session only
      }
    },
    remove: async (key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        // private mode
      }
    },
  };
}

/** Whether this device recorded a confirmed recovery phrase for `(pubkey, appId)` */
export async function hasStoredPhrase(
  pubkey: string | undefined,
  appId: string,
  hints: HintsStore
): Promise<boolean> {
  if (!pubkey) return false;
  const marker = await hints.get(`evolustr:phrase:${sha256Hex(`${pubkey}|${appId}`)}`);
  return marker !== null && marker !== '';
}

export interface ClassifiedVaultChange {
  state: 'vaultChanged';
  reason: 'replaced' | 'ambiguous' | 'missing' | 'unreachable';
  options: readonly VaultChoice[];
  advice?: 'useAnotherDevice';
  relayLookup?: RelayLookup;
}

/**
 * Classifies evolustr's `vaultChanged` result using the observed relay answers and whether
 * a recovery phrase was ever set:
 * - Incomplete relay lookup (`missing` + unanswered relays) -> `unreachable`, no destructive options.
 * - Confirmed `missing` without a recovery phrase -> omits `restorePhrase`, advises `useAnotherDevice`.
 */
export function classifyVaultChange(
  result: Extract<ConnectResult, { state: 'vaultChanged' }>,
  lookup: RelayLookup | undefined,
  hasPhrase: boolean
): ClassifiedVaultChange {
  if (result.reason === 'missing' && isIncompleteLookup(lookup)) {
    return {
      state: 'vaultChanged',
      reason: 'unreachable',
      options: [],
      ...(lookup ? { relayLookup: lookup } : {}),
    };
  }
  const options = hasPhrase
    ? result.options
    : result.options.filter((choice) => choice !== 'restorePhrase');
  const advice =
    result.advice ??
    (result.reason === 'missing' && !hasPhrase && !options.includes('republishCopy')
      ? 'useAnotherDevice'
      : undefined);
  return {
    state: 'vaultChanged',
    reason: result.reason,
    options,
    ...(advice ? { advice } : {}),
    ...(lookup ? { relayLookup: lookup } : {}),
  };
}

/** Default backoff delays (ms) before giving up on an incomplete relay lookup */
export const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [1_500, 3_000];

const wait = (ms: number): Promise<void> =>
  ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs `connect`, retrying automatically when the vault lookup was incomplete (relays didn't
 * all answer) before surfacing the failure to the user (#677).
 */
export async function connectWithRetry<T extends { ok: boolean; value?: ConnectResult }>(
  run: () => Promise<T>,
  lastLookup: () => RelayLookup | undefined,
  stillCurrent: () => boolean,
  delays: readonly number[] = DEFAULT_RETRY_DELAYS_MS
): Promise<T> {
  let result = await run();
  for (const delay of delays) {
    if (!stillCurrent()) return result;
    const incomplete =
      result.ok &&
      result.value?.state === 'vaultChanged' &&
      result.value.reason === 'missing' &&
      isIncompleteLookup(lastLookup());
    if (!incomplete) return result;
    await wait(delay);
    if (!stillCurrent()) return result;
    result = await run();
  }
  return result;
}
