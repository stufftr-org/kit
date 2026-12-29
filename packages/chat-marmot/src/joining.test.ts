import {
  acceptJoin,
  askToJoin,
  type Chat,
  createChat,
  groupsToAddTo,
  joinRequest,
  joinStateOf,
  nip17Transport,
} from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const start = (who: TestAccount, reachable = true): Promise<Chat> =>
  createChat({
    signer: who.signer,
    transports: [marmotTransport({ storage: () => who.storage, reachable }), nip17Transport()],
  });

describe('asking to join a Marmot group', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });

  it('makes sure the asker can be added, and an admin adds them from the request', async () => {
    const [admin, asker] = [testAccount(), testAccount()];
    const [a, b] = [await start(admin), await start(asker)];
    const group = unwrap(await a.create('marmot', { members: [], title: 'Book club' }));
    expect(await b.canBeAdded()).toBe(true);
    const packages = relay.filter((e) => e.kind === 30443 && e.pubkey === asker.pubkey);
    expect(packages).toHaveLength(1);

    const request = joinRequest({ group: 'Book club', ready: true }, 'Hello');
    unwrap(await askToJoin(b, [admin.pubkey], request));
    expect(await joinStateOf(b, [admin.pubkey], 'Book club')).toMatchObject({ isAdded: false });
    const received = async () =>
      (await a.list())
        .filter((s) => s.conversation.transport === 'nip17')
        .flatMap((s) => a.messages(s.conversation.id))[0];
    await vi.waitFor(async () => expect(await received()).toBeTruthy(), 10_000);
    const message = await received();
    if (!message) throw new Error('No request');

    expect((await groupsToAddTo(a)).map((g) => g.id)).toEqual([group.id]);
    unwrap(await acceptJoin(a, message, group.id, 'Added'));
    await vi.waitFor(() => expect(b.conversation(group.id)?.title).toBe('Book club'), 10_000);
    await vi.waitFor(
      async () =>
        expect(await joinStateOf(b, [admin.pubkey], 'Book club')).toMatchObject({ isAdded: true }),
      10_000
    );
  }, 40_000);

  it('knows of somebody who doesn’t let others add them', async () => {
    expect(await (await start(testAccount(), false)).canBeAdded()).toBe(false);
  });
});
