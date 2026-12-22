import { describe, expect, it, vi } from 'vitest';

/** Each relay's answer: its events, or an Error when it can't be asked */
let answerOf: (relay: string, dTag: string) => unknown[] | Error = () => [];

// The kit's quorum rule itself, over these answers instead of real relays
vi.mock('@stufftr/local/quorum', async (actual) => {
  const { queryEach } = await actual<typeof import('@stufftr/local/quorum')>();
  return {
    queryRelays: (filters: { '#d': string[] }[], relays: string[], options?: object) =>
      queryEach(
        relays,
        async (relay) => {
          const answer = answerOf(relay, filters[0]?.['#d'][0] ?? '');
          if (answer instanceof Error) throw answer;
          return answer as never;
        },
        options
      ),
  };
});

import { checkEntityDTag, checkEntitySlug } from './fetch';

const version = {
  id: 'v',
  pubkey: 'p',
  sig: 's',
  kind: 30818,
  created_at: 1,
  content: '',
  tags: [['d', 'bitcoin']],
};

const relaysAnswer = (answers: Record<string, unknown[] | Error>) => {
  answerOf = (relay) => answers[relay] ?? [];
};

describe('checkEntityDTag (the quorum rule, #717)', () => {
  it('is taken when any relay has a version', async () => {
    relaysAnswer({ a: [], b: [version], c: [] });
    expect(await checkEntityDTag('bitcoin', ['a', 'b', 'c'])).toBe('taken');
  });

  it('is free when every relay answered without one', async () => {
    relaysAnswer({ a: [], b: [], c: [] });
    expect(await checkEntityDTag('bitcoin', ['a', 'b', 'c'])).toBe('free');
  });

  it('is free when one relay of three failed and two answered without one', async () => {
    relaysAnswer({ a: new Error('connection failed'), b: [], c: [] });
    expect(await checkEntityDTag('bitcoin', ['a', 'b', 'c'])).toBe('free');
  });

  it('is unknown when only one relay answered, without one', async () => {
    relaysAnswer({ a: new Error('connection failed'), b: new Error('closed'), c: [] });
    expect(await checkEntityDTag('bitcoin', ['a', 'b', 'c'])).toBe('unknown');
  });

  it('is taken even if another relay failed', async () => {
    relaysAnswer({ a: new Error('connection failed'), b: [version] });
    expect(await checkEntityDTag('bitcoin', ['a', 'b'])).toBe('taken');
  });
});

describe('checkEntitySlug', () => {
  const manifest = {
    id: 'musician',
    version: '1',
    dTagTemplate: { pattern: '{title}-(musician)', mode: 'raw' },
    fields: [],
  } as never;

  /** One relay; the d-tags in `taken` have a version */
  const taken = (dTags: string[]) => {
    answerOf = (_relay, dTag) => (dTags.includes(dTag) ? [version] : []);
  };

  it('keeps the name when its slug is free', async () => {
    taken([]);
    expect(
      await checkEntitySlug(manifest, { title: 'Doomsday' }, { candidates: ['x'], relays: ['a'] })
    ).toEqual({ status: 'free', qualifier: '' });
  });

  it('takes the first candidate whose slug is free', async () => {
    taken(['doomsday-musician', 'doomsday-doomsdayband-musician']);
    expect(
      await checkEntitySlug(
        manifest,
        { title: 'Doomsday' },
        { candidates: ['doomsdayband', 'metal'], relays: ['a'] }
      )
    ).toEqual({ status: 'free', qualifier: 'metal' });
  });

  it('stays taken when no candidate is free', async () => {
    taken(['doomsday-musician', 'doomsday-metal-musician']);
    expect(
      await checkEntitySlug(
        manifest,
        { title: 'Doomsday' },
        { candidates: ['metal'], relays: ['a'] }
      )
    ).toEqual({ status: 'taken', qualifier: '' });
  });
});
