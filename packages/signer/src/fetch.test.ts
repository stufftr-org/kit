import { describe, expect, it, vi } from 'vitest';
import { fetchEventsFromRelay, matchesFilter, relaysSeenOn } from './fetch';
import type { SignedEvent } from './index';
import { signed } from './signedEvents.testHelpers';

const event: SignedEvent = {
  id: 'id1',
  pubkey: 'pk1',
  sig: 'sig',
  kind: 30818,
  created_at: 100,
  content: '',
  tags: [
    ['d', 'bitcoin'],
    ['i', 'untappd:beer:1'],
  ],
};

describe('matchesFilter', () => {
  it('matches exact tag values only', () => {
    expect(matchesFilter(event, { '#d': ['bitcoin'] })).toBe(true);
    expect(matchesFilter(event, { '#d': ['bitcoin-history'] })).toBe(false);
    expect(matchesFilter({ ...event, tags: [['d', 'rabbit']] }, { '#d': ['bitcoin'] })).toBe(false);
  });

  it('checks ids, kinds, authors and time range', () => {
    expect(matchesFilter(event, { kinds: [30818], authors: ['pk1'], ids: ['id1'] })).toBe(true);
    expect(matchesFilter(event, { kinds: [1] })).toBe(false);
    expect(matchesFilter(event, { authors: ['other'] })).toBe(false);
    expect(matchesFilter(event, { since: 101 })).toBe(false);
    expect(matchesFilter(event, { until: 99 })).toBe(false);
  });

  it('leaves search and limit to the relay', () => {
    expect(matchesFilter(event, { kinds: [30818], search: 'anything', limit: 1 })).toBe(true);
  });
});

describe('fetchEventsFromRelay', () => {
  it('stops when the relay closes the subscription instead of waiting for the timeout', async () => {
    // A relay that refuses every REQ (e.g. an unsupported filter)
    class RefusingRelay {
      onopen?: () => void;
      onmessage?: (message: { data: string }) => void;
      onerror?: () => void;
      constructor() {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(data: string) {
        const [type, subId] = JSON.parse(data) as [string, string];
        if (type !== 'REQ') return;
        setTimeout(
          () => this.onmessage?.({ data: JSON.stringify(['CLOSED', subId, 'unsupported']) }),
          0
        );
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', RefusingRelay);
    const started = Date.now();
    const onAnswered = vi.fn();
    const refused = fetchEventsFromRelay('wss://r', { kinds: [1] }, { onAnswered });
    await expect(refused).resolves.toEqual([]);
    expect(onAnswered).not.toHaveBeenCalled();
    expect(Date.now() - started).toBeLessThan(1000);
    vi.unstubAllGlobals();
  });

  it('remembers the relays each event was found on', async () => {
    const found = signed({ kind: 30818, tags: event.tags as never });
    // A relay that answers every REQ with `found`, then EOSE
    class AnsweringRelay {
      onopen?: () => void;
      onmessage?: (message: { data: string }) => void;
      onerror?: () => void;
      constructor() {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(data: string) {
        const [type, subId] = JSON.parse(data) as [string, string];
        if (type !== 'REQ') return;
        setTimeout(() => {
          this.onmessage?.({ data: JSON.stringify(['EVENT', subId, found]) });
          this.onmessage?.({ data: JSON.stringify(['EOSE', subId]) });
        }, 0);
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', AnsweringRelay);
    const onAnswered = vi.fn();
    await fetchEventsFromRelay('wss://a', { kinds: [found.kind] }, { onAnswered });
    expect(onAnswered).toHaveBeenCalledTimes(1);
    await fetchEventsFromRelay('wss://b', { kinds: [found.kind] });
    await fetchEventsFromRelay('wss://a', { kinds: [found.kind] });
    expect(relaysSeenOn(found.id)).toEqual(['wss://a', 'wss://b']);
    expect(relaysSeenOn('0'.repeat(64))).toEqual([]);
    vi.unstubAllGlobals();
  });
});
