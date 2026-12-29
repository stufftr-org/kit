import 'fake-indexeddb/auto';
import type { Relays } from '@evolustr/core';
import { describe, expect, it, vi } from 'vitest';
import { type VaultLookup, vaultChange, watchVaultLookups } from './vaultLookup';

const VAULT_D = `evolustr:v1:${'a'.repeat(64)}`;
const vaultFilter = { kinds: [30078], authors: ['p'], '#d': [VAULT_D] };
const event = {
  id: 'e',
  pubkey: 'p',
  created_at: 1,
  kind: 30078,
  tags: [['d', VAULT_D]],
  content: '',
  sig: 's',
};

const relaysAnswering = (result: Awaited<ReturnType<Relays['query']>>): Relays => ({
  query: async () => result,
  publish: async () => ({ accepted: [], failed: [] }),
});

describe('watchVaultLookups', () => {
  it('notes who answered a vault lookup', async () => {
    const watched = watchVaultLookups(
      relaysAnswering({ events: [], answered: ['a', 'b'], failed: ['c'], pending: ['c'] })
    );
    await watched.relays.query(['a', 'b', 'c'], vaultFilter, 1000);
    expect(watched.last()).toEqual({ total: 3, answered: 2, pending: 1, found: false });
  });

  it('ignores other queries (a signer vault, settings)', async () => {
    const watched = watchVaultLookups(relaysAnswering({ events: [], answered: [], failed: ['a'] }));
    await watched.relays.query(['a'], { '#d': [`evolustr:v1:signer:${'b'.repeat(64)}`] }, 1000);
    await watched.relays.query(['a'], { '#d': ['evolustr:settings:v1'] }, 1000);
    expect(watched.last()).toBeUndefined();
  });

  it('counts a relay that failed hard as answered nothing, not pending', async () => {
    const watched = watchVaultLookups(
      relaysAnswering({ events: [], answered: ['a'], failed: ['b'], pending: [] })
    );
    await watched.relays.query(['a', 'b'], vaultFilter, 1000);
    expect(watched.last()).toMatchObject({ answered: 1, pending: 0 });
  });

  it('notes the full answer of a quorum read before evolustr reads it', async () => {
    const full = { events: [event], answered: ['a', 'b', 'c'], failed: [] };
    let finish: (result: typeof full) => void = () => {};
    const rest = new Promise<typeof full>((resolve) => {
      finish = resolve;
    });
    const watched = watchVaultLookups(
      relaysAnswering({
        events: [],
        answered: ['a', 'b'],
        failed: ['c'],
        pending: ['c'],
        rest,
      })
    );
    const first = await watched.relays.query(['a', 'b', 'c'], vaultFilter, 1000, { quorum: 2 });
    expect(watched.last()).toMatchObject({ answered: 2, found: false });
    finish(full);
    await first.rest;
    expect(watched.last()).toEqual({ total: 3, answered: 3, pending: 0, found: true });
  });

  it('passes publishes through unchanged', async () => {
    const publish = vi.fn(async () => ({ accepted: ['a'], failed: [] }));
    const watched = watchVaultLookups({
      query: async () => ({ events: [], answered: [], failed: [] }),
      publish,
    });
    await watched.relays.publish(['a'], event, 1000);
    expect(publish).toHaveBeenCalledWith(['a'], event, 1000);
  });
});

const missing = (options: Array<'republishCopy' | 'restorePhrase' | 'startNew'>) => ({
  state: 'vaultChanged' as const,
  reason: 'missing' as const,
  options,
});
const lookup = (answered: number, total: number, found = false): VaultLookup => ({
  total,
  answered,
  pending: total - answered,
  found,
});

describe('vaultChange', () => {
  it('some relays not answering: unreachable, nothing to choose but trying again', () => {
    expect(vaultChange(missing(['restorePhrase', 'startNew']), lookup(2, 3))).toEqual({
      reason: 'unreachable',
      options: [],
      relays: { answered: 2, total: 3 },
    });
  });

  it('no relay answering: unreachable, never start over or republish', () => {
    expect(
      vaultChange(missing(['republishCopy', 'restorePhrase', 'startNew']), lookup(0, 3))
    ).toEqual({ reason: 'unreachable', options: [], relays: { answered: 0, total: 3 } });
  });

  it('every relay answered without it, no copy here: another device, no phrase', () => {
    expect(vaultChange(missing(['restorePhrase', 'startNew']), lookup(3, 3))).toEqual({
      reason: 'missing',
      options: ['startNew'],
      advice: 'useAnotherDevice',
      relays: { answered: 3, total: 3 },
    });
  });

  it('every relay answered without it, a copy here: restore it, no phrase', () => {
    expect(
      vaultChange(missing(['republishCopy', 'restorePhrase', 'startNew']), lookup(3, 3))
    ).toEqual({
      reason: 'missing',
      options: ['republishCopy', 'startNew'],
      relays: { answered: 3, total: 3 },
    });
  });

  it('a vault event found but unreadable is missing, not unreachable', () => {
    expect(vaultChange(missing(['restorePhrase', 'startNew']), lookup(2, 3, true))).toMatchObject({
      reason: 'missing',
      options: ['startNew'],
    });
    expect(vaultChange(missing(['startNew']), lookup(2, 3, true)).relays).toBeUndefined();
  });

  it('keeps the recovery phrase where it can open the vault (replaced)', () => {
    const replaced = {
      state: 'vaultChanged' as const,
      reason: 'replaced' as const,
      options: ['restorePhrase', 'startNew'] as const,
    };
    expect(vaultChange(replaced, lookup(3, 3, true))).toEqual({
      reason: 'replaced',
      options: ['restorePhrase', 'startNew'],
    });
  });
});

/** The relays' answers to the vault lookup, set per test */
const relays = vi.hoisted(() => ({ lookup: undefined as VaultLookup | undefined }));

vi.mock('./open', () => ({
  openEvolustr: () => ({
    ok: true,
    client: {
      connect: async () => ({
        ok: true,
        value: { state: 'vaultChanged', reason: 'missing', options: ['restorePhrase', 'startNew'] },
      }),
      logout: async () => {},
      status: () => null,
    },
    evolu: () => null,
    onOtherTab: () => {},
    onStep: () => {},
    onFailure: () => {},
    onReopen: () => {},
    watch: () => {},
    openEpochs: async () => undefined,
    onDetails: () => {},
    details: async () => undefined,
    close: () => {},
    lastVaultLookup: () => relays.lookup,
  }),
}));

describe('startEvolustrSync with the vault reported missing', () => {
  const signer = {
    getPublicKey: async () => 'p',
    signEvent: async () => event,
    nip44Encrypt: async () => '',
    nip44Decrypt: async () => '',
  };

  it('says the relays did not answer, without the phrase or starting over', async () => {
    relays.lookup = lookup(1, 3);
    const { startEvolustrSync } = await import('./evolustrSync');
    const sync = startEvolustrSync({ signer, outbox: false });
    expect(await sync.turnOn()).toEqual({
      state: 'vaultChanged',
      reason: 'unreachable',
      options: [],
      relays: { answered: 1, total: 3 },
    });
  });

  it('offers starting over only once every relay answered', async () => {
    relays.lookup = lookup(3, 3);
    const { startEvolustrSync } = await import('./evolustrSync');
    const sync = startEvolustrSync({ signer, outbox: false });
    expect(await sync.turnOn()).toMatchObject({ reason: 'missing', options: ['startNew'] });
  });
});
