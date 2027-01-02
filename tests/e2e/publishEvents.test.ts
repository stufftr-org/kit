import { nsecEncode } from 'nostr-tools/nip19';
import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
  type VerifiedEvent,
} from 'nostr-tools/pure';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a build script, plain JavaScript
import { publishEvents, readNbunksec, signerOf } from '../../scripts/publishEvents.mjs';

const manifest = (id: string, content: string) => ({
  kind: 30078,
  tags: [['d', `stufftr:${id}`]],
  content,
});

/** Relays by address that keep what they get; `down` ones don't answer */
function relaysOf(kept: Record<string, VerifiedEvent[]>, down: string[] = []) {
  return async (url: string) => {
    if (down.includes(url)) throw new Error('down');
    return {
      query: async () => [...(kept[url] ?? [])],
      publish: async (event: VerifiedEvent) => {
        kept[url]?.push(event);
      },
      close: () => {},
    };
  };
}

describe('publishing events from files (#1134)', () => {
  const key = generateSecretKey();
  const log: string[] = [];
  const run = async (events: object[], kept: Record<string, VerifiedEvent[]>, down?: string[]) =>
    publishEvents(events, {
      signer: await signerOf(nsecEncode(key)),
      urls: Object.keys(kept),
      connect: relaysOf(kept, down),
      log: (line: string) => log.push(line),
    }) as Promise<VerifiedEvent[]>;

  it('publishes only what changed, later than the version before', async () => {
    const kept: Record<string, VerifiedEvent[]> = { a: [], b: [], c: [] };
    const both = [manifest('one', '1'), manifest('two', '2')];
    expect(await run(both, kept)).toHaveLength(2);
    expect(await run(both, kept)).toEqual([]);
    const [changed, ...others] = await run([manifest('one', '1b'), manifest('two', '2')], kept);
    expect(others).toEqual([]);
    expect(changed?.content).toBe('1b');
    expect(changed?.pubkey).toBe(getPublicKey(key));
    const before = kept.a?.find(({ content }) => content === '1');
    expect(changed?.created_at).toBeGreaterThan(before?.created_at ?? Number.POSITIVE_INFINITY);
    // Back to the first text: the newest counts, not any
    expect(await run([manifest('one', '1')], kept)).toHaveLength(1);
  });

  it('publishes nothing when too few relays answer', async () => {
    const kept = { a: [], b: [], c: [] };
    await expect(run([manifest('one', '1')], kept, ['b', 'c'])).rejects.toThrow('1 of 3');
    expect(kept.a).toEqual([]);
    expect(await run([manifest('one', '1')], kept, ['c'])).toHaveLength(1);
  });

  it("takes no one else's event for its own", async () => {
    const other = finalizeEvent({ ...manifest('one', '1'), created_at: 1 }, generateSecretKey());
    expect(await run([manifest('one', '1')], { a: [other] })).toHaveLength(1);
  });

  it('reads the connection to a bunker as nsyte writes it', () => {
    const [pubkey, client] = ['a'.repeat(64), Buffer.from(key).toString('hex')];
    const relay = 'wss://relay.example';
    const part = (type: number, value: Buffer) => Buffer.from([type, value.length, ...value]);
    const bytes = Buffer.concat([
      part(0, Buffer.from(pubkey, 'hex')),
      part(1, Buffer.from(client, 'hex')),
      part(2, Buffer.from(relay)),
      part(3, Buffer.from('word')),
    ]);
    const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join('');
    const words = (bits.match(/.{1,5}/g) ?? [])
      .map((word) => 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'[Number.parseInt(word.padEnd(5, '0'), 2)])
      .join('');
    // The last six are the checksum
    expect(readNbunksec(`nbunksec1${words}qqqqqq`)).toEqual({
      pubkey,
      client,
      relays: [relay],
    });
    expect(() => readNbunksec(nsecEncode(key))).toThrow();
  });
});
