import { newestPerAddress } from '@stufftr/core/helpers/compare';
import type { SignedEvent } from '@stufftr/signer';
import { describe, expect, it } from 'vitest';
import { publishedEnough, publishSpaced } from './publishSpaced';
import { firstAnswers, queryEach, readAnswers } from './quorum';
import {
  addressFilter,
  checkItems,
  newerState,
  republishItems,
  tickedByDefault,
  writeRelaysOf,
} from './republish';

const ev = (
  id: string,
  kind: number,
  created_at: number,
  tags: SignedEvent['tags'] = []
): SignedEvent => ({
  id,
  pubkey: 'pk',
  sig: 'sig',
  kind,
  created_at,
  content: '',
  tags,
});

const later = <T>(value: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(value), ms));

describe('quorum reads', () => {
  it('end once enough answered, waiting longer while nothing is found', async () => {
    const a = ev('a', 1, 1);
    expect(
      await firstAnswers(
        [() => later([], 1), () => later([], 2), () => later([a], 20), () => later([a], 500)],
        2,
        1000,
        (events) => events.length > 0
      )
    ).toEqual([[], [], [a]]);
  });

  it('believe "nothing there" only with enough empty answers', () => {
    expect(readAnswers([[]], 3)).toBeNull();
    expect(readAnswers([[], []], 3)).toEqual([]);
    expect(readAnswers([[]], 1)).toEqual([]);
    expect(readAnswers([], 0)).toBeNull();
  });

  it('count a failing relay as no answer', async () => {
    const answer = (relay: string) =>
      relay === 'down' ? Promise.reject(new Error('closed')) : Promise.resolve([]);
    expect(await queryEach(['up', 'down'], answer)).toBeNull();
    expect(await queryEach(['up', 'up2', 'down'], answer)).toEqual([]);
  });
});

describe('publishSpaced', () => {
  it('takes only "a newer one is there" as done, not any "newer" (#792)', async () => {
    const statusOf = async (message: string) => {
      const publishOne = () => Promise.reject(new Error(message));
      return (await publishSpaced([ev('a', 1, 1)], ['r'], { publishOne }))[0]?.status;
    };
    for (const message of [
      'replaced: have newer event',
      'blocked: a newer version already exists',
      'invalid: there is a newer event for this address',
    ])
      expect(await statusOf(message)).toBe('newer');
    for (const message of [
      'blocked: please use a newer client',
      'restricted: upgrade to a newer version of your app',
    ])
      expect(await statusOf(message)).toBe('failed');
  });

  it('retries rate limits, counts duplicates and newer versions as done', async () => {
    const tries = new Map<string, number>();
    const publishOne = async (relay: string, event: SignedEvent) => {
      const n = (tries.get(relay + event.id) ?? 0) + 1;
      tries.set(relay + event.id, n);
      if (relay === 'busy' && n === 1) throw new Error('rate-limited: slow down');
      if (relay === 'dup') throw new Error('duplicate: have it');
      if (relay === 'newer') throw new Error('blocked: have newer event');
      if (relay === 'bad') throw new Error('blocked: no');
    };
    const slept: number[] = [];
    const results = await publishSpaced([ev('a', 1, 1)], ['busy', 'dup', 'newer', 'bad'], {
      publishOne,
      sleep: async (ms) => {
        slept.push(ms);
      },
    });
    expect(results.map((r) => r.status)).toEqual(['ok', 'ok', 'newer', 'failed']);
    expect(slept).toEqual([3000]);
    expect(publishedEnough(results, 'a')).toBe(true);
    expect(publishedEnough(results.slice(3), 'a')).toBe(false);
  });
});

describe('republish rule', () => {
  const profileOld = ev('p1', 0, 1);
  const profileNew = ev('p2', 0, 2);
  const page = ev('x', 30023, 5, [['d', 'about']]);
  const relayList = ev('r', 10002, 3, [
    ['r', 'wss://mine.example'],
    ['r', 'wss://read.example', 'read'],
    ['r', 'http://bad.example'],
  ]);

  it('keeps the newest per address, and the author write relays', () => {
    expect(newestPerAddress([profileOld, profileNew]).map((e) => e.id)).toEqual(['p2']);
    expect(writeRelaysOf([relayList]).get('pk')).toEqual(['wss://mine.example']);
    const items = republishItems([profileOld, profileNew, page, relayList], ['wss://app.example']);
    expect(items.map((i) => [i.event.id, i.kind])).toEqual([
      ['p2', 'profile'],
      ['x', 'other'],
      ['r', 'relays'],
    ]);
    expect(items[0]?.relays).toEqual(['wss://app.example', 'wss://mine.example']);
  });

  it('skips what has a newer version anywhere; profiles only when ticked', async () => {
    expect(addressFilter(page)).toEqual({ kinds: [30023], authors: ['pk'], '#d': ['about'] });
    expect(addressFilter(ev('n', 1, 1))).toEqual({ ids: ['n'] });
    expect(newerState(profileOld, [profileOld, profileNew])).toBe('newer');
    expect(newerState(profileNew, [profileNew])).toBe('none');
    expect(newerState(page, null)).toBe('unknown');
    const items = republishItems([profileOld, page], []);
    const states = await checkItems(items, async (filter) =>
      filter.kinds?.[0] === 0 ? [profileOld, profileNew] : null
    );
    expect(states).toEqual(['newer', 'unknown']);
    expect(tickedByDefault('other', 'none')).toBe(true);
    expect(tickedByDefault('profile', 'none')).toBe(false);
    expect(tickedByDefault('other', 'unknown')).toBe(false);
  });
});
