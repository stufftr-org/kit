import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishToRelay, subscribeToRelay } from './index';
import { signed } from './signedEvents.testHelpers';

const event = signed({ kind: 1059 });

/** A relay that does nothing until the client logs in; returns who did */
const privateRelay = () => {
  const logins: string[] = [];
  // biome-ignore lint/complexity/useArrowFunction: called with `new`
  vi.stubGlobal('WebSocket', function () {
    let known = false;
    const answer = (data: unknown) =>
      queueMicrotask(() => socket.onmessage?.({ data: JSON.stringify(data) }));
    const socket = {
      onopen: undefined as (() => void) | undefined,
      onmessage: undefined as ((message: { data: string }) => void) | undefined,
      send: (raw: string) => {
        const [type, value] = JSON.parse(raw);
        const why = 'auth-required: log in first';
        if (type === 'EVENT') answer(['OK', value.id, known, why]);
        if (type === 'REQ') answer(known ? ['EVENT', value, event] : ['CLOSED', value, why]);
        if (type !== 'AUTH') return;
        known = value.tags[1][1] === 'the challenge';
        logins.push(value.pubkey);
        answer(['OK', value.id, known, '']);
      },
      close: () => {},
    };
    setTimeout(() => {
      answer(['AUTH', 'the challenge']);
      socket.onopen?.();
    });
    return socket;
  });
  return logins;
};

const login = (pubkey: string) => ({
  pubkey,
  sign: vi.fn(
    async (template: object) => ({ ...template, pubkey, id: `login-${pubkey}` }) as never
  ),
});

afterEach(() => vi.unstubAllGlobals());

describe('relays that ask for a login', () => {
  it('take an event once logged in, and refuse it without a login', async () => {
    const logins = privateRelay();
    await expect(publishToRelay(event, 'wss://a.example')).rejects.toThrow('auth-required');
    await expect(publishToRelay(event, 'wss://a.example', { login: login('me') })).resolves.toBe(
      true
    );
    expect(logins).toEqual(['me']);
  });

  it('answer subscriptions after one login for all of them', async () => {
    const me = login('me');
    privateRelay();
    const read = () =>
      new Promise((onEvent, onClosed) => {
        const handlers = { onEvent, onClosed, onEose: () => {}, onError: () => {} };
        subscribeToRelay('wss://b.example', [{ kinds: [1059] }], handlers, me);
      });
    expect(await Promise.all([read(), read()])).toEqual([event, event]);
    expect(me.sign).toHaveBeenCalledTimes(1);
  });

  it("aren't asked again and again when the signer refuses", async () => {
    privateRelay();
    const no = { pubkey: 'no', sign: vi.fn(() => Promise.reject(new Error('Rejected'))) };
    for (let i = 0; i < 4; i++) {
      await publishToRelay(event, 'wss://c.example', { login: no }).catch(() => undefined);
    }
    expect(no.sign).toHaveBeenCalledTimes(2);
  });
});
