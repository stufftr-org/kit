import { type FetchFilter, matchesFilter, type SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { memoryCacheBackend } from './cacheBackend';
import { cacheStore } from './cacheStore';
import {
  checkable,
  checkRelayHealth,
  checkWindow,
  healthCheckDue,
  ownWriteRelays,
  runRelayHealth,
} from './relayHealth';
import { planReupload, reupload } from './reupload';

const ev = (
  id: string,
  kind: number,
  created_at: number,
  tags: SignedEvent['tags'] = [],
  pubkey = 'me'
): SignedEvent => ({ id, pubkey, sig: 'sig', kind, created_at, content: '', tags });

const note = ev('note', 1, 100);
const profile = ev('profile', 0, 100);
const page = ev('page', 30023, 100, [['d', 'about']]);

/** Relays as data: what each one holds; `down` can't answer */
const relaysHolding =
  (held: Record<string, SignedEvent[]>) =>
  async (relay: string, filters: FetchFilter[]): Promise<SignedEvent[]> => {
    if (relay === 'down') throw new Error('closed');
    return (held[relay] ?? []).filter((e) => filters.some((f) => matchesFilter(e, f)));
  };

describe('what a check reads', () => {
  it('takes settled events, newest version, no deletions, protected or ephemeral', () => {
    const events = [
      note,
      profile,
      ev('profile-old', 0, 50),
      ev('fresh', 1, 990),
      ev('deletion', 5, 100),
      ev('protected', 1, 100, [['-']]),
      ev('ephemeral', 20001, 100),
    ];
    expect(
      checkable(events, { now: 1000 })
        .map((e) => e.id)
        .sort()
    ).toEqual(['note', 'profile']);
  });

  it('leaves out what the user asked to delete, and only their own requests count', () => {
    const deleted = ev('deleted', 1, 100);
    const theirs = ev('theirs', 5, 100, [['e', 'note']], 'someone');
    const events = [note, deleted, ev('deletion', 5, 100, [['e', 'deleted']]), theirs];
    expect(checkable(events, { now: 1000 }).map((e) => e.id)).toEqual(['note']);
  });

  it('checks everything new since the last check, plus a rotating sample of older ones', () => {
    const events = Array.from({ length: 10 }, (_, i) => ev(`e${i}`, 1, 100 - i));
    const day = (n: number) => n * 86400;
    const first = checkWindow(events, { since: 97, sample: 2, now: day(0) });
    expect(first.map((e) => e.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4']);
    const next = checkWindow(events, { since: 97, sample: 2, now: day(1) });
    expect(next.map((e) => e.id)).toEqual(['e0', 'e1', 'e2', 'e5', 'e6']);
    expect(checkWindow(events, {}).length).toBe(10);
  });

  it('is due once a day by default', () => {
    expect(healthCheckDue(undefined, 10)).toBe(true);
    expect(healthCheckDue(0, 3600)).toBe(false);
    expect(healthCheckDue(0, 86400)).toBe(true);
  });
});

describe('checkRelayHealth', () => {
  it('reports what each relay dropped; a newer version there is not missing', async () => {
    const newerPage = ev('page2', 30023, 200, [['d', 'about']]);
    const answerOf = relaysHolding({ good: [note, profile, page], lossy: [profile, newerPage] });
    const report = await checkRelayHealth([note, profile, page], ['good', 'lossy', 'down'], {
      answerOf,
      batch: 2,
      now: 5,
    });
    expect(report.relays.map((r) => [r.relay, r.answered, r.missing.map((e) => e.id)])).toEqual([
      ['good', true, []],
      ['lossy', true, ['note']],
      ['down', false, []],
    ]);
  });
});

describe('runRelayHealth', () => {
  // Signatures aren't what these tests check
  const store = () =>
    cacheStore(memoryCacheBackend(), { plan: { pubkey: 'me' }, verify: () => true });

  it('compares relays with each other: what one relay has and another lacks is missing there', async () => {
    const cache = store();
    // A new device: nothing cached, and the relays disagree
    const answerOf = relaysHolding({ a: [note, profile], b: [profile] });
    const report = await runRelayHealth(cache, 'me', {
      relays: ['a', 'b'],
      answerOf,
      now: 10_000,
    });
    expect(report.relays.map((r) => [r.relay, r.missing.map((e) => e.id)])).toEqual([
      ['a', []],
      ['b', ['note']],
    ]);
    const kept = (await cache.backend.candidates({ ids: ['note'] })).find(
      (r) => r.event.id === 'note'
    );
    expect(kept?.seenOn).toEqual(['a']);
  });

  it("uses the user's cached relay list", async () => {
    const cache = store();
    await cache.publish(ev('list', 10002, 1, [['r', 'wss://mine.example']]));
    expect(await ownWriteRelays(cache, 'me')).toEqual(['wss://mine.example']);
  });
});

describe('re-upload', () => {
  const report = {
    checkedAt: 0,
    relays: [
      { relay: 'lossy', answered: true, checked: 3, missing: [note, profile] },
      { relay: 'good', answered: true, checked: 3, missing: [] },
    ],
  };

  it('sends dropped events back where they went missing, never over a newer version', async () => {
    const newerProfile = ev('profile2', 0, 300);
    const plan = await planReupload(report, {
      query: async (filter) => (filter.kinds?.[0] === 0 ? [profile, newerProfile] : [note]),
    });
    expect(plan.items.map((i) => [i.event.id, i.relays])).toEqual([
      ['note', ['lossy']],
      ['profile', ['lossy']],
    ]);
    expect(plan.states).toEqual(['none', 'newer']);
    expect(plan.ticked).toEqual([true, false]);
    const sent: string[] = [];
    const results = await reupload(plan, {
      publishOne: async (relay, event) => {
        sent.push(`${event.id}@${relay}`);
      },
      sleep: async () => {},
    });
    expect(sent).toEqual(['note@lossy']);
    expect(results.map((r) => r.status)).toEqual(['ok']);
  });

  it("doesn't plan what a relay holds the user's deletion request for", async () => {
    const deletion = ev('deletion', 5, 200, [['e', 'note']]);
    const asked: FetchFilter[] = [];
    const plan = await planReupload(report, {
      query: async (filter) => {
        asked.push(filter);
        return filter.kinds?.[0] === 5 ? [deletion] : [];
      },
    });
    expect(asked[0]).toEqual({ kinds: [5], '#e': ['note', 'profile'] });
    expect(plan.items.map((i) => i.event.id)).toEqual(['profile']);
  });

  it('sends to the relays the user chose instead; a profile only when ticked', async () => {
    const plan = await planReupload(report, {
      relays: ['wss://other.example'],
      query: async () => [],
    });
    expect(plan.items.every((i) => i.relays.join() === 'wss://other.example')).toBe(true);
    expect(plan.ticked).toEqual([true, false]);
  });
});
