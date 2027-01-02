/**
 * Where the user's own storage is (#546): the Evolu relays they chose for it. They stand beside the
 * storage's key, on Nostr and encrypted to the user, so a new device finds them, and everyone when
 * an old relay is gone; and in the storage itself, for the devices that have it. The newer counts.
 * None chosen: the app's.
 */

import type { Relays, Signer } from '@evolustr/core';
import { newestOf } from '@stufftr/core/helpers/compare';
import { isObject, sameValue } from '@stufftr/core/helpers/json';
import { asError, fail, ok, type Result } from '@stufftr/core/helpers/result';
import { isString, listOf, readStoredJson } from '@stufftr/core/helpers/storedJson';
import type { SettingsStore } from '../settings';

const KIND = 30078;
const TAG_PREFIX = 'stufftr:storage-relays:';
/** The synced setting with them */
const SETTING = 'stufftr:storage-relays';
/** What this device knows, by the storage's code */
const KNOWN_PREFIX = 'stufftr:evolustr-sync:relays:';
const TIMEOUT_MS = 5000;

export interface OwnRelays {
  /** Evolu's relays (`wss://…`); empty: none chosen, the app's */
  relays: string[];
  /** When they were chosen (Unix seconds) */
  setAt: number;
}

/** An Evolu relay's address as it is kept (canonical, Evolu takes no other); undefined: it isn't one (`ws:` only on this device) */
export const asRelayUrl = (text: string): string | undefined => {
  const given = text.trim();
  const url = URL.parse(given.includes('://') ? given : `wss://${given}`);
  if (!url?.hostname || url.username || url.password) return undefined;
  const isHere = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'wss:' && !(url.protocol === 'ws:' && isHere)) return undefined;
  url.search = '';
  url.hash = '';
  return url.href;
};

const asOwnRelays = (value: unknown, setAt?: number): OwnRelays | undefined => {
  if (!isObject(value)) return undefined;
  const at = setAt ?? value.setAt;
  const relays = listOf(isString)(value.relays)?.map(asRelayUrl);
  if (typeof at !== 'number' || !relays || relays.includes(undefined)) return undefined;
  return { relays: [...new Set(relays as string[])], setAt: at };
};

/** What this device knows; undefined: it never looked */
const knownRelays = (code: string): OwnRelays | undefined =>
  readStoredJson<OwnRelays | undefined>(
    KNOWN_PREFIX + code,
    (value) => asOwnRelays(value),
    undefined
  );

const saveKnownRelays = (code: string, own: OwnRelays): void => {
  try {
    localStorage.setItem(KNOWN_PREFIX + code, JSON.stringify(own));
  } catch {
    // private mode: looked up again next time
  }
};

/** How the storage's key is reached: the same signer and Nostr relays */
interface KeyPlace {
  signer: Signer;
  relays: Relays;
  relayUrls: readonly string[];
}

/** Those on Nostr, if newer than `since`: the signer is asked only then. Throws when no relay answers */
async function fetchOwnRelays(
  { signer, relays, relayUrls }: KeyPlace,
  code: string,
  since = 0
): Promise<OwnRelays | undefined> {
  const pubkey = await signer.getPublicKey();
  const filter = { kinds: [KIND], authors: [pubkey], '#d': [TAG_PREFIX + code] };
  const { events, answered } = await relays.query(relayUrls, filter, TIMEOUT_MS);
  if (answered.length === 0) throw new Error('No Nostr relay answered');
  const newest = newestOf(events.filter((event) => event.pubkey === pubkey));
  if (!newest || newest.created_at <= since) return undefined;
  const text = await signer.nip44Decrypt(pubkey, newest.content);
  return asOwnRelays(JSON.parse(text), newest.created_at);
}

/** Puts them beside the key; fails when no relay took them */
async function publishOwnRelays(
  { signer, relays, relayUrls }: KeyPlace,
  code: string,
  { relays: chosen, setAt }: OwnRelays
): Promise<Result<void>> {
  try {
    const pubkey = await signer.getPublicKey();
    const event = await signer.signEvent({
      kind: KIND,
      created_at: setAt,
      tags: [['d', TAG_PREFIX + code]],
      content: await signer.nip44Encrypt(pubkey, JSON.stringify({ relays: chosen })),
    });
    const { accepted } = await relays.publish(relayUrls, event, TIMEOUT_MS);
    return accepted.length > 0 ? ok(undefined) : fail('No Nostr relay took the choice');
  } catch (error) {
    return fail(asError(error).message);
  }
}

/** Notes them in the storage itself */
const note = (settings: SettingsStore, { relays, setAt }: OwnRelays) =>
  settings.set(SETTING, { relays, setAt });

const sameRelays = (a: readonly string[], b: readonly string[]): boolean =>
  sameValue([...a].sort(), [...b].sort());

export interface OwnRelaysOptions extends KeyPlace {
  /** The storage has to be opened again, with other relays */
  onOther: () => void;
  /** Waits until the relays in use have what was written by then (Unix seconds), or for a while */
  sent: (at: number) => Promise<void>;
  /** Now, in seconds (tests) */
  now?: () => number;
}

/** The relays of one storage, while it is open */
export function ownRelays(options: OwnRelaysOptions) {
  const { onOther, sent, now = () => Math.floor(Date.now() / 1000) } = options;
  let code = '';
  /** Those it was opened with */
  let inUse: OwnRelays = { relays: [], setAt: 0 };
  let settings: SettingsStore | undefined;
  let stop = () => {};

  const use = (next: OwnRelays) => {
    saveKnownRelays(code, next);
    if (!sameRelays(next.relays, inUse.relays)) onOther();
    inUse = next;
  };
  const compare = async (store: SettingsStore) => {
    const noted = asOwnRelays(await store.get(SETTING));
    if (settings !== store) return;
    if ((noted?.setAt ?? 0) > inUse.setAt) use(noted as OwnRelays);
    // Chosen elsewhere and found on Nostr: for the devices that are only connected here
    else if (inUse.setAt > (noted?.setAt ?? 0)) await note(store, inUse);
  };
  const close = () => {
    stop();
    stop = () => {};
    settings = undefined;
  };

  return {
    /** Before the storage with this code is opened: those chosen for it, empty for the app's */
    atOpen: async (storage: string): Promise<readonly string[]> => {
      code = storage;
      const known = knownRelays(code);
      // A device's first time waits for the answer: the app's relays may have nothing of it
      const found = known ? undefined : await fetchOwnRelays(options, code).catch(() => null);
      inUse = known ?? found ?? { relays: [], setAt: 0 };
      if (found !== null) saveKnownRelays(code, inUse);
      return inUse.relays;
    },
    /** The storage is open, its synced settings are these: hears of a newer choice from now on */
    follow: (store: SettingsStore): void => {
      close();
      settings = store;
      const again = () => void compare(store).catch(() => {});
      stop = store.subscribe(again);
      again();
      fetchOwnRelays(options, code, inUse.setAt)
        .then((newer) => newer && settings === store && newer.setAt > inUse.setAt && use(newer))
        .catch(() => {});
    },
    /** The user's choice, for all their devices */
    choose: async (chosen: readonly string[]): Promise<Result<void>> => {
      const store = settings;
      const relays = chosen.map(asRelayUrl).filter((url) => url !== undefined);
      if (!store) return fail('The storage is not open');
      if (relays.length === 0 || relays.length < chosen.length)
        return fail('Not the address of a relay (wss://…)');
      const next = { relays: [...new Set(relays)], setAt: Math.max(now(), inUse.setAt + 1) };
      const published = await publishOwnRelays(options, code, next);
      if (!published.success) return published;
      // Not heard here yet: a relay taken out has to get the note first
      close();
      await note(store, next);
      await sent(next.setAt);
      use(next);
      return ok(undefined);
    },
    close,
  };
}
