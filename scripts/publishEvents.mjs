// Signs and publishes events from JSON files (`{ kind, tags, content }`), only those that changed
// (#1134). Used by publish-events.yml.
//   NOSTR_SEC=<nsec or nbunksec> node scripts/publishEvents.mjs <folder> <npub or hex> <relay,relay…>
//
// - An event that is on the relays already as it is isn't published again: it would get a new id,
//   and what refers to the old one (a review of a version) would point to an older version.
// - When too few relays answer to tell, nothing is published at all.
// - The key can stay in a bunker: `nsyte ci` prints an nbunksec, the connection to it.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from 'nostr-tools/nip19';
import { BunkerSigner } from 'nostr-tools/nip46';
import { finalizeEvent, getPublicKey, verifyEvent } from 'nostr-tools/pure';
import { Relay } from 'nostr-tools/relay';

const WAIT_MS = 15_000;
const CHARS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

const isReplaceable = (kind) => kind === 0 || kind === 3 || (kind >= 10_000 && kind < 20_000);
const isAddressable = (kind) => kind >= 30_000 && kind < 40_000;
const dTagOf = ({ tags }) => tags.find(([name]) => name === 'd')?.[1] ?? '';

const within = (promise, what, ms = WAIT_MS) => {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what}: no answer in ${ms / 1000} s`)), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

/** The bunker, its relays and the connection's key in an nbunksec (nsyte's format: bech32 of TLV) */
export function readNbunksec(text) {
  const words = [...text.trim().slice('nbunksec1'.length, -6)].map((c) => CHARS.indexOf(c));
  if (!text.trim().startsWith('nbunksec1') || words.includes(-1)) throw new Error('No nbunksec');
  const bits = words.map((word) => word.toString(2).padStart(5, '0')).join('');
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
  // Its fourth part, the word for the first connection, is used up: nsyte connects without it too
  const found = { relays: [] };
  for (let at = 0; at + 1 < bytes.length; at += 2 + bytes[at + 1]) {
    const value = bytes.subarray(at + 2, at + 2 + bytes[at + 1]);
    if (bytes[at] === 0) found.pubkey = value.toString('hex');
    if (bytes[at] === 1) found.client = value.toString('hex');
    if (bytes[at] === 2) found.relays.push(value.toString());
  }
  if (!found.pubkey || !found.client || found.relays.length === 0)
    throw new Error('The nbunksec is damaged');
  return found;
}

/** Signs with the key itself (nsec), or asks the bunker (nbunksec) */
export async function signerOf(sec) {
  if (sec.startsWith('nsec1')) {
    const { data } = decode(sec.trim());
    return {
      pubkey: getPublicKey(data),
      sign: async (event) => finalizeEvent(event, data),
      close: async () => {},
    };
  }
  const { client, ...pointer } = readNbunksec(sec);
  const bunker = BunkerSigner.fromBunker(Uint8Array.from(Buffer.from(client, 'hex')), {
    ...pointer,
    secret: null,
  });
  await within(bunker.connect(), 'The bunker', 30_000);
  return {
    pubkey: await within(bunker.getPublicKey(), 'The bunker', 30_000),
    sign: (event) => within(bunker.signEvent(event), 'The bunker', 60_000),
    close: () => bunker.close(),
  };
}

/** A relay: asks for the events of a filter, takes an event */
export async function connectRelay(url) {
  const relay = await within(Relay.connect(url), url);
  return {
    query: (filter) =>
      within(
        new Promise((resolve, reject) => {
          const events = [];
          const sub = relay.subscribe([filter], {
            onevent: (event) => events.push(event),
            oneose: () => {
              resolve(events);
              sub.close();
            },
            onclose: (reason) => reject(new Error(`${url}: ${reason}`)),
          });
        }),
        url
      ),
    publish: (event) => within(relay.publish(event), url),
    close: () => relay.close(),
  };
}

const filterOf = (event, pubkey) => ({
  kinds: [event.kind],
  authors: [pubkey],
  ...(isAddressable(event.kind) ? { '#d': [dTagOf(event)] } : {}),
});

const isSame = (a, b) =>
  a.content === b.content && JSON.stringify(a.tags) === JSON.stringify(b.tags);

/** Events by the author that this one is a version of, or a copy; the newest first */
const versionsIn = (found, event, pubkey) =>
  found
    .filter(
      (other) =>
        other.pubkey === pubkey &&
        other.kind === event.kind &&
        (!isAddressable(event.kind) || dTagOf(other) === dTagOf(event)) &&
        verifyEvent(other)
    )
    .sort((a, b) => b.created_at - a.created_at || a.id.localeCompare(b.id));

/**
 * What to publish of these events: those that aren't there as they are. Fails when half of the
 * relays or fewer answered: a newer version may be on the others
 */
export async function changedEvents(events, pubkey, relays) {
  const changed = [];
  for (const event of events) {
    const answers = await Promise.allSettled(
      relays.map((relay) => relay.query(filterOf(event, pubkey)))
    );
    const answered = answers.filter(({ status }) => status === 'fulfilled');
    if (answered.length * 2 <= relays.length)
      throw new Error(
        `Only ${answered.length} of ${relays.length} relays answered: nothing is published`
      );
    const versions = versionsIn(
      answered.flatMap(({ value }) => value),
      event,
      pubkey
    );
    const hasVersions = isReplaceable(event.kind) || isAddressable(event.kind);
    const same = (hasVersions ? versions.slice(0, 1) : versions).some((v) => isSame(v, event));
    if (!same) changed.push({ event, after: hasVersions ? (versions[0]?.created_at ?? 0) : 0 });
  }
  return changed;
}

const nameOf = (event, pubkey) =>
  isAddressable(event.kind)
    ? `${event.kind}:${pubkey}:${dTagOf(event)}`
    : `kind ${event.kind}, ${event.id ?? 'new'}`;

/** Publishes what changed; `connect` and `log` are given by tests */
export async function publishEvents(
  events,
  { signer, urls, connect = connectRelay, log = console.log, now = () => Date.now() }
) {
  // A relay that can't be reached is one that didn't answer
  const relays = await Promise.all(
    urls.map((url) =>
      connect(url).catch((error) => {
        const fails = async () => {
          throw error;
        };
        return { query: fails, publish: fails, close: () => {} };
      })
    )
  );
  try {
    const changed = await changedEvents(events, signer.pubkey, relays);
    log(`${events.length - changed.length} of ${events.length} events are published as they are.`);
    // All are signed before the first is sent, so a refusal leaves nothing half done
    const signed = [];
    for (const { event, after } of changed) {
      const { kind, tags, content } = event;
      const created_at = Math.max(Math.floor(now() / 1000), after + 1);
      signed.push(await signer.sign({ kind, tags, content, created_at }));
    }
    const wrong = signed.find((event) => event.pubkey !== signer.pubkey || !verifyEvent(event));
    if (wrong) throw new Error('The signer signed with another key');
    for (const event of signed) {
      const name = nameOf(event, signer.pubkey);
      const sent = await Promise.allSettled(relays.map((relay) => relay.publish(event)));
      sent.forEach(({ status, reason }, i) => {
        if (status === 'rejected') log(`::warning::${urls[i]} didn't take ${name}: ${reason}`);
      });
      const taken = sent.filter(({ status }) => status === 'fulfilled').length;
      if (taken === 0) throw new Error(`No relay took ${name}`);
      log(`Published ${name} to ${taken} of ${urls.length} relays`);
    }
    return signed;
  } finally {
    for (const relay of relays) relay.close();
  }
}

/** The events of a folder's JSON files, in the order of their names */
export const eventsIn = (folder) =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const event = JSON.parse(readFileSync(join(folder, file), 'utf8'));
      const isEvent =
        Number.isInteger(event.kind) &&
        typeof event.content === 'string' &&
        Array.isArray(event.tags) &&
        event.tags.every((tag) => Array.isArray(tag) && tag.every((v) => typeof v === 'string'));
      if (!isEvent) throw new Error(`${file} is no event: it needs kind, tags and content`);
      return event;
    });

async function main() {
  const [folder, key, relays] = process.argv.slice(2);
  const sec = process.env.NOSTR_SEC;
  if (!folder || !key || !relays || !sec)
    throw new Error('usage: NOSTR_SEC=… publishEvents.mjs <folder> <pubkey> <relay,relay…>');
  const pubkey = key.startsWith('npub1') ? decode(key).data : key.toLowerCase();
  const events = eventsIn(folder);
  const signer = await signerOf(sec);
  try {
    if (signer.pubkey !== pubkey) throw new Error("The secret isn't the one of this public key");
    await publishEvents(events, { signer, urls: relays.split(',').map((url) => url.trim()) });
  } finally {
    await signer.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    () => process.exit(0),
    (error) => {
      console.error(`::error::${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  );
}
