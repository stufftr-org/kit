import { ConcordClient } from '@applesauce/concord/client';
import { testAccount, unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { open, stopAll, town, WAIT } from './fixtures/town';
import { readInvite } from './invites';
import { memoryStorage } from './storage';
import { until } from './streams';
import { concordTransport } from './transport';

const { joinByBundle } = ConcordClient.prototype;

describe('joining a community', () => {
  beforeEach(() => void installTestRelay());
  afterEach(() => {
    vi.restoreAllMocks();
    stopAll();
  });

  it('opens it before the client has read everything', async () => {
    const t = await town(1);
    const reader = await open(testAccount());
    // As in a large community, but it never gets to the end
    vi.spyOn(ConcordClient.prototype, 'joinByBundle').mockImplementation(async function (
      this: ConcordClient,
      bundle
    ) {
      await joinByBundle.call(this, bundle);
      return new Promise(() => {});
    });
    expect(unwrap(await reader.chat.open('concord', t.url)).id).toBe(t.channel);
    await vi.waitFor(() => expect(t.texts(reader.chat)).toEqual(['Hello from 0']), WAIT);
  });

  it('says which relays a link names, and reads it only from those allowed', async () => {
    const t = await town(0);
    expect(concordTransport().inviteRelays?.(t.url)).toHaveLength(1);
    expect(concordTransport().inviteRelays?.('nothing')).toEqual([]);
    const asked = vi.spyOn(globalThis, 'WebSocket');
    const relays = ['wss://elsewhere.example.com'];
    unwrap(await readInvite(t.url, ['wss://own.example.com'], { relays }));
    const hosts = asked.mock.calls.map(([url]) => new URL(String(url)).host);
    expect(new Set(hosts)).toEqual(new Set(['elsewhere.example.com']));
  });

  it('announces it once more when that failed after it was open', async () => {
    const t = await town(0);
    const reader = await open(testAccount());
    const join = vi
      .spyOn(ConcordClient.prototype, 'joinByBundle')
      .mockImplementationOnce(async function (this: ConcordClient, bundle) {
        await joinByBundle.call(this, bundle);
        await new Promise((resolve) => setTimeout(resolve, 200));
        throw new Error('No relay took it');
      });
    unwrap(await reader.chat.open('concord', t.url));
    await vi.waitFor(() => expect(join).toHaveBeenCalledTimes(2), WAIT);
  });

  it('says so when it failed before anything was there', async () => {
    const t = await town(0);
    const reader = await open(testAccount());
    vi.spyOn(ConcordClient.prototype, 'joinByBundle').mockRejectedValue(new Error('No'));
    const joined = await reader.chat.open('concord', t.url);
    expect(joined).toMatchObject({ success: false });
  });

  it("doesn't let anybody in with a withdrawn invite that one relay still has", async () => {
    const relays = ['wss://behind.example.com', 'wss://current.example.com'];
    const behind = installTestRelay();
    const Behind = WebSocket;
    const current = installTestRelay();
    const Current = WebSocket;
    const client = new ConcordClient({
      signer: testAccount().signer,
      relays,
      storage: memoryStorage(),
      autoUnlock: true,
      watchDirectInvites: false,
    });
    await client.start();
    const made = await client.createNewCommunity('Bakers', 'Bread', relays);
    await until(made.authoritative$, (is) => is, WAIT.timeout);
    const invite = await client.invites.create(made.communityId, { base: 'https://a.example' });
    behind.push(...current);
    await client.invites.revoke(invite);
    client.dispose();
    // The one that is behind answers first
    // biome-ignore lint/complexity/useArrowFunction: called with `new`
    vi.stubGlobal('WebSocket', function (url: string | URL) {
      if (String(url).includes('behind')) return new Behind(url);
      const socket = new Current(url);
      const { send } = socket;
      socket.send = (data) => void setTimeout(() => send(data), 300);
      return socket;
    });
    expect((await readInvite(invite.url, relays)).success).toBe(true);
    expect((await readInvite(invite.url, relays, { isJoining: true })).success).toBe(false);
    vi.unstubAllGlobals();
  });
});
