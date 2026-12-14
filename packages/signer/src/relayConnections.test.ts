import { afterEach, describe, expect, it, vi } from 'vitest';
import { subscribe } from './relayConnections';

/** Relays in memory: each socket answers REQ with EOSE, or fails when its URL says so */
const relays = () => {
  const opened: string[] = [];
  class Relay {
    onopen?: () => void;
    onmessage?: (message: { data: string }) => void;
    onerror?: () => void;
    onclose?: () => void;
    constructor(readonly url: string) {
      opened.push(url);
      setTimeout(() => (url.includes('dead') ? this.onerror?.() : this.onopen?.()), 0);
    }
    send(data: string) {
      const [type, id] = JSON.parse(data) as [string, string];
      if (type === 'REQ')
        setTimeout(() => this.onmessage?.({ data: JSON.stringify(['EOSE', id]) }));
    }
    close() {}
  }
  vi.stubGlobal('WebSocket', Relay);
  return opened;
};

const untilEnd = (url: string, login?: Parameters<typeof subscribe>[3]) =>
  new Promise<string>((done) => {
    subscribe(
      url,
      [{ kinds: [1] }],
      {
        onEvent: () => {},
        onEose: () => done('eose'),
        onClosed: () => done('closed'),
        onError: () => done('error'),
      },
      login
    );
  });

const me = { pubkey: 'me', sign: vi.fn() };

afterEach(() => vi.unstubAllGlobals());

describe('relay connections', () => {
  it('give an account that logs in a connection of its own', async () => {
    const opened = relays();
    expect(await untilEnd('wss://one.example')).toBe('eose');
    expect(await untilEnd('wss://one.example', me)).toBe('eose');
    expect(await untilEnd('wss://one.example')).toBe('eose');
    expect(opened).toEqual(['wss://one.example', 'wss://one.example']);
  });

  it('open a new connection right after one failed', async () => {
    const opened = relays();
    expect(await untilEnd('wss://dead.example')).toBe('error');
    expect(await untilEnd('wss://dead.example')).toBe('error');
    expect(opened).toEqual(['wss://dead.example', 'wss://dead.example']);
  });

  it('throw for what is not a relay URL', () => {
    relays();
    const handlers = { onEvent() {}, onEose() {}, onClosed() {}, onError() {} };
    expect(() => subscribe('https://example.com', [], handlers)).toThrow('Not a relay URL');
    expect(() => subscribe('not a url', [], handlers)).toThrow();
  });

  it('never answer a relay’s AUTH challenge without a login (#598: no auto-sign on manifest relays)', async () => {
    const sent: string[] = [];
    class Relay {
      onopen?: () => void;
      onmessage?: (message: { data: string }) => void;
      onerror?: () => void;
      onclose?: () => void;
      constructor(readonly url: string) {
        setTimeout(() => this.onopen?.(), 0);
      }
      send(data: string) {
        sent.push(data);
        const [type, id] = JSON.parse(data) as [string, string];
        if (type !== 'REQ') return;
        setTimeout(() => {
          this.onmessage?.({ data: JSON.stringify(['AUTH', 'challenge']) });
          this.onmessage?.({ data: JSON.stringify(['CLOSED', id, 'auth-required: log in']) });
        });
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', Relay);
    expect(await untilEnd('wss://manifest-search.example')).toBe('closed');
    expect(sent.some((m) => m.startsWith('["AUTH"'))).toBe(false);
    expect(me.sign).not.toHaveBeenCalled();
  });
});
