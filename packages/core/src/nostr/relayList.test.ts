import { describe, expect, it } from 'vitest';
import { relayListOf, relayListsOf } from './relayList';

const list = (id: string, created_at: number, tags: string[][], pubkey = 'alice') => ({
  id,
  pubkey,
  kind: 10002,
  created_at,
  tags,
});

const PRIVATE = [
  ['r', 'ws://127.0.0.1:8080'],
  ['r', 'wss://192.168.1.1'],
  ['r', 'wss://user:pass@relay.example'],
  ['r', 'http://web.example'],
  ['r', 'not a url'],
];

describe('relayListOf (#758)', () => {
  it('gives the public relays of the newest list, each once in one spelling', () => {
    const events = [
      list('a', 1, [['r', 'wss://old.example']]),
      list('b', 2, [
        ['r', 'WSS://Relay.Example:443/'],
        ['r', 'wss://relay.example', 'read'],
        ...PRIVATE,
      ]),
    ];
    expect(relayListOf(events)).toEqual(['wss://relay.example']);
  });

  it("keeps the user's own relays on their network", () => {
    expect(relayListOf([list('a', 1, PRIVATE)], { own: true })).toEqual([
      'ws://127.0.0.1:8080',
      'wss://192.168.1.1',
    ]);
    expect(relayListOf([list('a', 1, [['r', 'wss://f.example/?x=1']])], { own: true })).toEqual([
      'wss://f.example?x=1',
    ]);
  });

  it('takes the lower id of two versions of the same second', () => {
    const versions = [
      list('b', 1, [['r', 'wss://b.example']]),
      list('a', 1, [['r', 'wss://a.example']]),
    ];
    expect(relayListOf(versions)).toEqual(['wss://a.example']);
    expect(relayListOf(versions.reverse())).toEqual(['wss://a.example']);
  });

  it('reads relays by mark, all when none has it, and a number per list', () => {
    const events = [
      list('a', 1, [
        ['r', 'wss://in.example', 'read'],
        ['r', 'wss://out.example', 'write'],
        ['r', 'wss://both.example'],
      ]),
      list('b', 1, [['r', 'wss://in.example', 'read']], 'bob'),
    ];
    expect(relayListsOf(events, { mode: 'write' })).toEqual(
      new Map([
        ['alice', ['wss://out.example', 'wss://both.example']],
        ['bob', ['wss://in.example']],
      ])
    );
    expect(relayListOf(events, { limit: 1 })).toEqual(['wss://in.example']);
  });
});
