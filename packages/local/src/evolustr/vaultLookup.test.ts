import { VAULT_KIND } from '@evolustr/core';
import { describe, expect, it, vi } from 'vitest';
import {
  classifyVaultChange,
  connectWithRetry,
  hasStoredPhrase,
  isIncompleteLookup,
  type RelayLookup,
  trackedRelays,
} from './vaultLookup';

const lookup = (over: Partial<RelayLookup>): RelayLookup => ({
  total: 3,
  answered: [],
  pending: [],
  failed: [],
  found: false,
  ...over,
});

describe('vault lookup classification (#677)', () => {
  it('treats some or all relays not answering as unreachable with no destructive options', () => {
    const someUnanswered = lookup({
      total: 3,
      answered: ['wss://r1', 'wss://r2'],
      pending: ['wss://r3'],
    });
    expect(isIncompleteLookup(someUnanswered)).toBe(true);
    expect(
      classifyVaultChange(
        { state: 'vaultChanged', reason: 'missing', options: ['restorePhrase', 'startNew'] },
        someUnanswered,
        false
      )
    ).toEqual({
      state: 'vaultChanged',
      reason: 'unreachable',
      options: [],
      relayLookup: someUnanswered,
    });

    const noneAnswered = lookup({
      total: 3,
      answered: [],
      pending: ['wss://r1', 'wss://r2', 'wss://r3'],
    });
    expect(isIncompleteLookup(noneAnswered)).toBe(true);
    expect(
      classifyVaultChange(
        { state: 'vaultChanged', reason: 'missing', options: ['restorePhrase', 'startNew'] },
        noneAnswered,
        true
      )
    ).toEqual({
      state: 'vaultChanged',
      reason: 'unreachable',
      options: [],
      relayLookup: noneAnswered,
    });
  });

  it('omits recovery phrase and advises another device when relays answered missing and no phrase was set', () => {
    const allAnsweredNone = lookup({
      total: 3,
      answered: ['wss://r1', 'wss://r2', 'wss://r3'],
      pending: [],
    });
    expect(isIncompleteLookup(allAnsweredNone)).toBe(false);
    expect(
      classifyVaultChange(
        { state: 'vaultChanged', reason: 'missing', options: ['restorePhrase', 'startNew'] },
        allAnsweredNone,
        false
      )
    ).toEqual({
      state: 'vaultChanged',
      reason: 'missing',
      options: ['startNew'],
      advice: 'useAnotherDevice',
      relayLookup: allAnsweredNone,
    });
  });

  it('offers recovery phrase when relays answered missing and a phrase was set', () => {
    const allAnsweredNone = lookup({
      total: 2,
      answered: ['wss://r1', 'wss://r2'],
      pending: [],
    });
    expect(
      classifyVaultChange(
        { state: 'vaultChanged', reason: 'missing', options: ['restorePhrase', 'startNew'] },
        allAnsweredNone,
        true
      )
    ).toEqual({
      state: 'vaultChanged',
      reason: 'missing',
      options: ['restorePhrase', 'startNew'],
      relayLookup: allAnsweredNone,
    });
  });

  it('records relay answers from vault queries and detects stored phrase hints', async () => {
    const tracked = trackedRelays({
      query: async () => ({
        events: [],
        answered: ['wss://r1'],
        failed: ['wss://r2', 'wss://r3'],
        pending: ['wss://r2'],
      }),
      publish: async () => ({ accepted: [], failed: [] }),
    });
    await tracked.relays.query(['wss://r1', 'wss://r2', 'wss://r3'], { kinds: [VAULT_KIND] }, 3000);
    expect(tracked.lastLookup()).toEqual({
      total: 3,
      answered: ['wss://r1'],
      pending: ['wss://r2'],
      failed: ['wss://r3'],
      found: false,
    });

    const store = new Map<string, string>();
    const hints = {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => {
        store.set(k, v);
      },
      remove: async (k: string) => {
        store.delete(k);
      },
    };
    expect(await hasStoredPhrase('pk', 'app', hints)).toBe(false);
    // Matches evolustr's phrase marker key format
    const { sha256Hex } = await import('@evolustr/core');
    await hints.set(`evolustr:phrase:${sha256Hex('pk|app')}`, 'deadbeef');
    expect(await hasStoredPhrase('pk', 'app', hints)).toBe(true);
  });

  it('auto-retries incomplete relay lookups and stops once relays answer', async () => {
    let attempt = 0;
    const incomplete = lookup({ answered: ['wss://r1'], pending: ['wss://r2'] });
    const complete = lookup({ answered: ['wss://r1', 'wss://r2'], pending: [], found: true });
    let current = incomplete;
    const run = vi.fn(async () => {
      attempt += 1;
      if (attempt < 2) {
        current = incomplete;
        return {
          ok: true as const,
          value: {
            state: 'vaultChanged' as const,
            reason: 'missing' as const,
            options: ['restorePhrase', 'startNew'] as const,
          },
        };
      }
      current = complete;
      return {
        ok: true as const,
        value: { state: 'needsUserAction' as const, action: 'signerUnlock' as const },
      };
    });

    const result = await connectWithRetry(
      run,
      () => current,
      () => true,
      [0, 0]
    );
    expect(run).toHaveBeenCalledTimes(2);
    expect(result.value).toEqual({ state: 'needsUserAction', action: 'signerUnlock' });
  });
});
