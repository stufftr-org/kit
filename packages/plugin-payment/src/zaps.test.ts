import { encodeNaddr, encodeNpub } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import type { PayDeps } from './pay';
import type { NostrEventLike } from './zap';
import { fetchZaps, readZaps, zapsFilter, zapTargetFrom, zapTargetOf, zapTotal } from './zaps';

const PAYEE = 'a'.repeat(64);
const PAYER = 'b'.repeat(64);
const SERVICE = 'c'.repeat(64);
const POST = 'd'.repeat(64);
const event = { id: POST, pubkey: PAYEE, kind: 1, created_at: 1, content: '', tags: [] };
const target = zapTargetOf(event);

/** A receipt of `sats` (lnbc…n: 0.1 sats each), for the post unless told otherwise */
const receipt = (id: string, sats: number, changes: Partial<NostrEventLike> = {}) => ({
  id,
  pubkey: SERVICE,
  kind: 9735,
  created_at: 2,
  content: '',
  tags: [
    ['p', PAYEE],
    ['e', POST],
    ['bolt11', `lnbc${sats * 10}n1pexample0qqqqq`],
    [
      'description',
      JSON.stringify({ kind: 9734, pubkey: PAYER, content: `for ${id}`, tags: [], id: `z${id}` }),
    ],
  ],
  ...changes,
});

describe('zap targets', () => {
  it('takes an addressable post by its address, another by its id', () => {
    expect(target).toEqual({ recipient: PAYEE, kind: 1, eventId: POST });
    expect(zapsFilter(target)).toMatchObject({ kinds: [9735], '#e': [POST] });
    const page = zapTargetOf({ ...event, kind: 30023, tags: [['d', 'x']] });
    expect(page).toEqual({ recipient: PAYEE, kind: 30023, address: `30023:${PAYEE}:x` });
    expect(zapsFilter(page)).toMatchObject({ '#a': [`30023:${PAYEE}:x`] });
  });

  it('reads a person and a page', () => {
    const person = zapTargetFrom(encodeNpub(PAYEE) ?? '');
    expect(person).toEqual({ recipient: PAYEE });
    expect(person && zapsFilter(person)).toMatchObject({ '#p': [PAYEE] });
    const address = `30023:${PAYEE}:x`;
    expect(zapTargetFrom(`nostr:${encodeNaddr(address)}`)).toMatchObject({ address });
    expect(zapTargetFrom('alice@getalby.com')).toBeUndefined();
  });
});

describe('zaps of a post', () => {
  it("counts only the service's receipts for it, each once, the largest first", () => {
    const zaps = readZaps(
      [
        receipt('1', 21),
        receipt('2', 500),
        receipt('2', 500),
        receipt('forged', 9999, { pubkey: PAYER }),
        receipt('other', 100, {
          tags: receipt('other', 100).tags.map((t) => (t[0] === 'e' ? ['e', PAYER] : t)),
        }),
      ],
      target,
      SERVICE
    );
    expect(zaps).toEqual([
      { id: '2', payer: PAYER, sats: 500, comment: 'for 2', at: 2 },
      { id: '1', payer: PAYER, sats: 21, comment: 'for 1', at: 2 },
    ]);
    expect(zapTotal(zaps)).toBe(521);
  });

  const deps = (profile: { lud16?: string }): PayDeps => ({
    fetchJson: async () => ({
      tag: 'payRequest',
      callback: 'https://getalby.com/cb',
      minSendable: 1000,
      maxSendable: 1_000_000,
      metadata: '[]',
      allowsNostr: true,
      nostrPubkey: SERVICE,
    }),
    fetchProfile: async () => profile,
    userRelays: async () => ['wss://relay.one'],
    fetchReceipts: async (_, relays) => (relays[0] === 'wss://relay.one' ? [receipt('1', 21)] : []),
  });

  it("reads them from the payee's relays, checked with their service's key", async () => {
    expect(await fetchZaps(target, deps({ lud16: 'alice@getalby.com' }))).toMatchObject({
      success: true,
      data: [{ sats: 21 }],
    });
    expect(await fetchZaps(target, deps({}))).toMatchObject({
      success: false,
      error: { code: 'no-lightning' },
    });
  });
});
