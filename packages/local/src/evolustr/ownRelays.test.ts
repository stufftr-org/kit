// @vitest-environment happy-dom
import type { Relays, Signer } from '@evolustr/core';
import { ok } from '@stufftr/core/helpers/result';
import { beforeEach, expect, it, vi } from 'vitest';
import type { SettingsStore, SettingValue } from '../settings';
import { asRelayUrl, ownRelays } from './ownRelays';

const A = 'wss://a.example/';
const B = 'wss://b.example/';
type Event = Awaited<ReturnType<Relays['query']>>['events'][number];

/** The user's Nostr relays and signer, shared by their devices */
function account() {
  const events: Event[] = [];
  const signer: Signer = {
    getPublicKey: async () => 'me',
    signEvent: async (event) => ({ ...event, id: `e${events.length}`, pubkey: 'me', sig: '' }),
    nip44Encrypt: async (_, text) => `sealed:${text}`,
    nip44Decrypt: vi.fn(async (_, text) => text.slice('sealed:'.length)),
  };
  const nostr = { isUp: true };
  const relays: Relays = {
    query: async (urls, filter) => ({
      events: nostr.isUp
        ? events.filter((e) => e.tags.some(([, d]) => filter['#d']?.includes(d ?? '')))
        : [],
      answered: nostr.isUp ? [...urls] : [],
      failed: [],
    }),
    publish: async (urls, event) => {
      if (nostr.isUp) events.push(event);
      return { accepted: nostr.isUp ? [...urls] : [], failed: [] };
    },
  };
  return { events, signer, relays, nostr, relayUrls: ['wss://nostr.example'] };
}

/** The storage's synced settings, the same for every device that is connected to them */
function storage(): SettingsStore {
  const values: Record<string, SettingValue> = {};
  const listeners = new Set<() => void>();
  return {
    get: async (name) => values[name],
    all: async () => values,
    set: async (name, value) => {
      values[name] = value;
      for (const listener of listeners) listener();
      return ok(undefined);
    },
    remove: async () => {},
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** One of the user's devices: its `localStorage` is `kept` */
const device = (of: ReturnType<typeof account>, now = 100) => {
  const onOther = vi.fn();
  const sent = vi.fn(async () => {});
  return { ...ownRelays({ ...of, onOther, sent, now: () => now }), onOther, sent };
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => localStorage.clear());

it('opens a new device where the user chose on another one', async () => {
  const me = account();
  const laptop = device(me);
  expect(await laptop.atOpen('CODE')).toEqual([]);
  laptop.follow(storage());
  expect(await laptop.choose([A, 'b.example'])).toMatchObject({ success: true });
  expect(laptop.sent).toHaveBeenCalledWith(100);
  expect(laptop.onOther).toHaveBeenCalledOnce();
  // Encrypted, and the tag names only the storage's code
  expect(me.events).toMatchObject(
    [{ kind: 30078, tags: [['d', 'stufftr:storage-relays:CODE']], content: /^sealed:/ }].map(
      (e) => ({ ...e, content: expect.stringMatching(e.content) })
    )
  );

  localStorage.clear();
  expect(await device(me).atOpen('CODE')).toEqual([A, B]);
  // Another storage has its own
  expect(await device(me).atOpen('OTHER')).toEqual([]);
});

it('tells a device that is open, by the storage itself, without asking its signer', async () => {
  const me = account();
  const shared = storage();
  const [laptop, phone] = [device(me), device(me)];
  await laptop.atOpen('CODE');
  await phone.atOpen('CODE');
  laptop.follow(shared);
  phone.follow(shared);
  await settle();
  await laptop.choose([A]);
  await settle();
  expect(phone.onOther).toHaveBeenCalledOnce();
  expect(me.signer.nip44Decrypt).not.toHaveBeenCalled();
});

it('finds on Nostr what was chosen while it was off, and notes it in the storage', async () => {
  const me = account();
  const phone = device(me);
  await phone.atOpen('CODE');
  const known = { ...localStorage };
  const laptop = device(me);
  await laptop.atOpen('CODE');
  laptop.follow(storage());
  await laptop.choose([A]);

  localStorage.clear();
  for (const [key, value] of Object.entries(known)) localStorage.setItem(key, String(value));
  const old = storage();
  phone.follow(old);
  await settle();
  expect(phone.onOther).toHaveBeenCalledOnce();
  const again = device(me);
  expect(await again.atOpen('CODE')).toEqual([A]);
  again.follow(old);
  await settle();
  expect(await old.get('stufftr:storage-relays')).toEqual({ relays: [A], setAt: 100 });
});

it('changes nothing when no Nostr relay takes it, and looks again when none answered', async () => {
  const me = account();
  me.nostr.isUp = false;
  const laptop = device(me);
  expect(await laptop.atOpen('CODE')).toEqual([]);
  const shared = storage();
  laptop.follow(shared);
  expect(await laptop.choose([A])).toMatchObject({ success: false });
  expect(await laptop.choose(['https://a.example'])).toMatchObject({ success: false });
  expect(laptop.onOther).not.toHaveBeenCalled();
  expect(await shared.get('stufftr:storage-relays')).toBeUndefined();
  me.nostr.isUp = true;
  const other = device(me);
  await other.atOpen('CODE');
  other.follow(shared);
  await other.choose([B]);
  localStorage.clear();
  expect(await laptop.atOpen('CODE')).toEqual([B]);
});

it('takes only an address of a relay', () => {
  expect(asRelayUrl(' evolu.example/ ')).toBe('wss://evolu.example/');
  expect(asRelayUrl('wss://evolu.example/sync?a=1')).toBe('wss://evolu.example/sync');
  expect(asRelayUrl('ws://127.0.0.1:4000')).toBe('ws://127.0.0.1:4000/');
  for (const text of ['', 'ws://evolu.example', 'https://evolu.example', 'wss://u:p@evolu.example'])
    expect(asRelayUrl(text)).toBeUndefined();
});
