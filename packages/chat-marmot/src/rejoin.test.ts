import { type Chat, createChat, textMessage } from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const SLOW = 15_000;

describe('a member whose device is gone (#591)', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  const start = (who: TestAccount): Promise<Chat> =>
    createChat({ signer: who.signer, transports: [marmotTransport()] });
  const texts = (chat: Chat, id: string) => chat.messages(id).map((m) => m.content);

  it('is added again with their new one; a device still in the chat stays as it is', async () => {
    const [alice, bob] = [testAccount(), testAccount()];
    const packages = (count: number) =>
      vi.waitFor(
        () =>
          expect(
            relay.filter((e) => e.kind === 30443 && [alice.pubkey, bob.pubkey].includes(e.pubkey))
              .length
          ).toBeGreaterThanOrEqual(count),
        SLOW
      );
    const [a, old] = [await start(alice), await start(bob)];
    await packages(2);
    const { id } = unwrap(await a.create('marmot', { members: [bob.pubkey], title: 'Two' }));
    await vi.waitFor(() => expect(old.conversation(id)).toBeDefined(), SLOW);
    unwrap(await old.accept(id));
    const device = await start(bob);
    await packages(3);
    unwrap(await a.invite(id, bob.pubkey));
    await vi.waitFor(() => expect(device.conversation(id)?.title).toBe('Two'), SLOW);
    unwrap(await device.accept(id));

    unwrap(await a.send(id, textMessage('Hello')));
    for (const chat of [old, device])
      await vi.waitFor(() => expect(texts(chat, id)).toEqual(['Hello']), SLOW);
    unwrap(await device.send(id, textMessage('Here again')));
    unwrap(await old.send(id, textMessage('And here')));
    for (const chat of [a, old, device])
      await vi.waitFor(() => expect(texts(chat, id)).toHaveLength(3), SLOW);
    expect(a.conversation(id)?.members).toHaveLength(2);
  }, 60_000);
});
