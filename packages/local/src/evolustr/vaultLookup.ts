/**
 * What the relays answered when sync last looked for the vault (#677). evolustr reports both "no
 * relay has it" and "not every relay answered" as `vaultChanged: missing`; the relays it queries
 * tell them apart. Watching changes nothing evolustr does: no retries, no extra requests, and
 * nothing asks the signer.
 */

import type { ConnectResult } from '@evolustr/client';
import type { Relays } from '@evolustr/core';

/** The relays' answers to the latest vault lookup */
export interface VaultLookup {
  /** Relays asked */
  total: number;
  /** Relays that answered (EOSE in time) */
  answered: number;
  /** Relays that may still have it: they timed out, or weren't waited for */
  pending: number;
  /** A relay returned a vault event */
  found: boolean;
}

/** An app vault's `d` tag (`appVaultDTag` of evolustr: not a signer's vault, not settings) */
const APP_VAULT_D = /^evolustr:v1:[0-9a-f]{64}$/;

const isVaultQuery = (filter: Parameters<Relays['query']>[1]): boolean =>
  (filter['#d'] ?? []).some((d) => APP_VAULT_D.test(d));

type QueryResult = Awaited<ReturnType<Relays['query']>>;

/** The answers in `result`, to a query of `total` relays */
export const lookupOf = (result: QueryResult, total: number): VaultLookup => ({
  total,
  answered: result.answered.length,
  pending: (result.pending ?? result.failed).length,
  found: result.events.length > 0,
});

/** `relays`, noting the answers to each vault lookup; `last()` gives the latest */
export function watchVaultLookups(relays: Relays): {
  relays: Relays;
  last: () => VaultLookup | undefined;
} {
  let last: VaultLookup | undefined;
  return {
    relays: {
      publish: (urls, event, timeoutMs) => relays.publish(urls, event, timeoutMs),
      query: async (urls, filter, timeoutMs, opts) => {
        const result = await relays.query(urls, filter, timeoutMs, opts);
        if (!isVaultQuery(filter)) return result;
        last = lookupOf(result, urls.length);
        // A quorum read that stopped early: evolustr may wait for the rest, noted before it sees it
        const rest = result.rest?.then((full) => {
          last = lookupOf(full, urls.length);
          return full;
        });
        return rest ? { ...result, rest } : result;
      },
    },
    last: () => last,
  };
}

type VaultChanged = Extract<ConnectResult, { state: 'vaultChanged' }>;

/** What sync shows when the vault on the relays changed, or wasn't found */
export interface VaultChange {
  /**
   * `unreachable`: not every relay answered and none of those that did had it; it may well be
   * there (try again). `missing`: every relay answered, none had it (or what they had couldn't be
   * read). `replaced`, `ambiguous`: evolustr's.
   */
  reason: VaultChanged['reason'] | 'unreachable';
  options: VaultChanged['options'];
  advice?: 'useAnotherDevice';
  /** How many relays answered the lookup, of how many, when none of them had the vault */
  relays?: { answered: number; total: number };
}

/**
 * The state for evolustr's `vaultChanged`, given the relays' answers (#677):
 * - Not every relay answered: `unreachable`, with no choices. Starting over or republishing would
 *   throw away or overwrite a vault that may be safe on the relays that didn't answer; trying
 *   again is the way out.
 * - `missing` never offers the recovery phrase: it opens a vault that is on the relays, so it
 *   can't help when the relays don't have one. Once the vault is found, evolustr asks for the
 *   phrase itself if that vault needs one (`needsUserAction: recoveryPhrase`), so the user is
 *   never asked for words they never set.
 * - Missing with nothing on this device to restore it from: use a device still signed in.
 */
export function vaultChange(result: VaultChanged, lookup: VaultLookup | undefined): VaultChange {
  // The counts say "none has it": not when a relay returned a vault event that couldn't be read
  const relays =
    lookup && !lookup.found ? { answered: lookup.answered, total: lookup.total } : undefined;
  if (result.reason !== 'missing') {
    return {
      reason: result.reason,
      options: result.options,
      ...(result.advice ? { advice: result.advice } : {}),
    };
  }
  const unanswered = lookup && !lookup.found && (lookup.pending > 0 || lookup.answered === 0);
  if (unanswered) return { reason: 'unreachable', options: [], ...(relays ? { relays } : {}) };
  const options = result.options.filter((choice) => choice !== 'restorePhrase');
  const restorable = options.includes('republishCopy');
  return {
    reason: 'missing',
    options,
    ...(restorable ? {} : { advice: 'useAnotherDevice' as const }),
    ...(relays ? { relays } : {}),
  };
}
