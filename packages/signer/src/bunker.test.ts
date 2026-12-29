import { describe, expect, it, vi } from 'vitest';

/** The bunker connections opened, by their client key, with whether they were closed */
const opened = vi.hoisted(() => [] as { client: string; closed: boolean; onauth?: unknown }[]);

vi.mock('nostr-tools/nip46', () => ({
  parseBunkerInput: async () => null,
  BunkerSigner: {
    fromBunker: (client: Uint8Array, _pointer: unknown, options: { onauth?: unknown }) => {
      const entry = { client: String(client[0]), closed: false, onauth: options.onauth };
      opened.push(entry);
      return {
        signEvent: async (event: object) => ({ ...event, id: 'id', sig: entry.client }),
        nip44Encrypt: async () => '',
        nip44Decrypt: async () => '',
        close: async () => {
          entry.closed = true;
        },
      };
    },
  },
}));

const { createAccounts } = await import('./accounts');
const { bunkerBackend, isApprovalUrl } = await import('./bunker');

/** A connection whose client key is 32 times `byte` (hex) */
const connection = (byte: string) =>
  JSON.stringify({
    client: byte.repeat(32),
    pubkey: 'bunker',
    relays: ['wss://r.example'],
    secret: null,
  });
const event = { kind: 1, created_at: 1, tags: [], content: '' };

describe('bunker accounts (#777)', () => {
  it('uses a reconnect at once, and closes a removed account’s connection', async () => {
    opened.length = 0;
    const accounts = createAccounts({ backends: [bunkerBackend()] });
    accounts.add({ pubkey: 'me', via: 'bunker', connection: connection('01') });
    const before = accounts.signer('me');
    expect((await before?.signEvent(event))?.sig).toBe('1');
    // Reconnected: a new client key
    accounts.add({ pubkey: 'me', via: 'bunker', connection: connection('02') });
    expect(opened[0]?.closed).toBe(true);
    expect((await accounts.signer('me')?.signEvent(event))?.sig).toBe('2');
    await expect(before?.signEvent(event)).rejects.toThrow('removed');
    const current = accounts.signer('me');
    accounts.remove('me');
    expect(opened[1]?.closed).toBe(true);
    await expect(current?.signEvent(event)).rejects.toThrow('removed');
  });

  it('says that a damaged client key needs a new connection, instead of using zero bytes', async () => {
    const accounts = createAccounts({ backends: [bunkerBackend()] });
    accounts.add({ pubkey: 'me', via: 'bunker', connection: connection('zz') });
    await expect(accounts.signer('me')?.signEvent(event)).rejects.toThrow('connect it again');
  });

  it('passes only https approval pages on', () => {
    opened.length = 0;
    const onAuth = vi.fn();
    const accounts = createAccounts({ backends: [bunkerBackend(onAuth)] });
    accounts.add({ pubkey: 'me', via: 'bunker', connection: connection('03') });
    void accounts.signer('me')?.signEvent(event);
    const onauth = opened[0]?.onauth as (url: string) => void;
    onauth('javascript:alert(1)');
    onauth('data:text/html,hi');
    onauth('https://bunker.example/approve');
    expect(onAuth.mock.calls).toEqual([['https://bunker.example/approve']]);
    expect(isApprovalUrl('http://bunker.example')).toBe(false);
  });
});
