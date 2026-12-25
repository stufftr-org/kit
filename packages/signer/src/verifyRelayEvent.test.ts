import { generateSecretKey } from 'nostr-tools/pure';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedEvents, clearEventCache } from './eventCache';
import { fetchEvents, relaysSeenOn } from './fetch';
import { type SignedEvent, subscribeToRelay } from './index';
import { signed } from './signedEvents.testHelpers';
import { verifiedRelayEvent } from './verifyRelayEvent';

const victim = generateSecretKey();
const profile = signed({ kind: 0, content: '{"lud16":"me@wallet.example"}' }, victim);
/** Another profile under the real one's id and signature */
const forged: SignedEvent = { ...profile, content: '{"lud16":"thief@wallet.example"}' };

/** Relays by URL: each answers every REQ with its events */
const relays = (events: Record<string, unknown[]>, delays: Record<string, number> = {}) =>
  vi.stubGlobal(
    'WebSocket',
    class {
      onopen?: () => void;
      onmessage?: (message: { data: string }) => void;
      constructor(readonly url: string) {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(data: string) {
        const [type, id] = JSON.parse(data) as [string, string];
        if (type !== 'REQ') return;
        const host = new URL(this.url).host;
        setTimeout(() => {
          for (const event of events[host] ?? [])
            this.onmessage?.({ data: JSON.stringify(['EVENT', id, event]) });
          this.onmessage?.({ data: JSON.stringify(['EOSE', id]) });
        }, delays[host] ?? 0);
      }
      close() {}
    }
  );

afterEach(() => {
  vi.unstubAllGlobals();
  clearEventCache();
});

describe('events a relay forged (#757)', () => {
  it('are told from signed ones, also after the signed one was seen', () => {
    expect(verifiedRelayEvent(profile)).toEqual(profile);
    expect(verifiedRelayEvent(profile)).toEqual(profile);
    // Content, author, id, signature: each changed
    expect(verifiedRelayEvent(forged)).toBeUndefined();
    expect(verifiedRelayEvent({ ...profile, pubkey: signed().pubkey })).toBeUndefined();
    expect(verifiedRelayEvent({ ...profile, id: 'a'.repeat(64) })).toBeUndefined();
    expect(verifiedRelayEvent({ ...profile, sig: 'b'.repeat(128) })).toBeUndefined();
    for (const junk of [undefined, null, 'x', {}, { ...profile, tags: 'x' }]) {
      expect(verifiedRelayEvent(junk)).toBeUndefined();
    }
  });

  it("aren't returned or cached", async () => {
    relays({ 'forger.example': [forged, { ...forged, id: 'c'.repeat(64), sig: 'd'.repeat(128) }] });
    const filter = { kinds: [0], authors: [profile.pubkey] };
    const onUpdate = vi.fn();
    expect(await fetchEvents(filter, ['wss://forger.example'], { onUpdate })).toEqual([]);
    expect(onUpdate.mock.calls.flat(2)).toEqual([]);
    expect(cachedEvents([filter])).toEqual([]);
    expect(relaysSeenOn(profile.id)).toEqual([]);
  });

  it("don't hide the real event with their id from another relay", async () => {
    relays({ 'first.example': [forged], 'honest.example': [profile] }, { 'honest.example': 30 });
    const found = await fetchEvents(
      { kinds: [0], authors: [profile.pubkey] },
      ['wss://first.example', 'wss://honest.example'],
      { waitForAll: true }
    );
    expect(found).toEqual([profile]);
  });

  it("don't reach subscriptions", async () => {
    relays({ 'live.example': [forged, profile] });
    const got: SignedEvent[] = [];
    await new Promise<void>((onEose) => {
      const handlers = { onEose, onClosed: () => {}, onError: () => {} };
      subscribeToRelay('wss://live.example', [{ kinds: [0] }], {
        ...handlers,
        onEvent: (event) => got.push(event),
      });
    });
    expect(got).toEqual([profile]);
  });
});
