import {
  type Chat,
  type ChatOptions,
  createChat,
  nip17Transport,
  notifyMessages,
  textMessage,
} from '@stufftr/chat';
import type { SignedEvent } from '@stufftr/signer';
import { unwrap } from '@stufftr/test-fixtures/account';
import { installTestRelay } from '@stufftr/test-fixtures/relay';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestAccount, testAccount } from './testAccount';
import { marmotTransport } from './transport';

const SLOW = 20_000;
const start = (
  who: TestAccount,
  known: readonly string[] = [],
  muteList?: ChatOptions['muteList']
): Promise<Chat> =>
  createChat({
    ...(muteList ? { muteList } : {}),
    signer: who.signer,
    transports: [marmotTransport({ storage: () => who.storage }), nip17Transport()],
    knows: async (person) => known.includes(person),
  });
const eventually = (check: () => Promise<unknown> | unknown) => vi.waitFor(check, SLOW);

describe('an invitation to a Marmot group', () => {
  let relay: SignedEvent[] = [];
  beforeAll(() => {
    relay = installTestRelay();
  });
  const canBeAdded = (who: TestAccount) =>
    eventually(() =>
      expect(relay.some((e) => e.kind === 30443 && e.pubkey === who.pubkey)).toBe(true)
    );
  /** `admin` invites `guest` to a group, and writes in it */
  const invite = async (admin: Chat, guest: TestAccount): Promise<string> => {
    await canBeAdded(guest);
    const members = [guest.pubkey];
    const { id } = unwrap(await admin.create('marmot', { members, title: 'Book club' }));
    unwrap(await admin.send(id, textMessage('Welcome')));
    return id;
  };
  const asked = (chat: Chat, id: string) =>
    eventually(async () =>
      expect((await chat.requests()).map((s) => s.conversation.id)).toEqual([id])
    );

  it('by a stranger waits, also over a restart, and Accept joins with the messages', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const a = await start(ann);
    const before = await start(ben);
    const notify = vi.fn();
    notifyMessages([before], notify);
    await before.configure('requests', { muted: false });
    const id = await invite(a, ben);
    await asked(before, id);
    expect(before.conversation(id)).toMatchObject({ title: 'Book club', invitedBy: ann.pubkey });
    expect(await before.list()).toEqual([]);
    expect((await before.send(id, textMessage('Hi'))).success).toBe(false);
    await eventually(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(notify.mock.calls[0]?.[0]).toMatchObject({ conversation: { id } });
    const unread = async () => (await before.requests())[0]?.unread;
    expect(await unread()).toBe(1);
    await before.markRead(id);
    expect(await unread()).toBe(0);
    before.stop();

    const b = await start(ben);
    await asked(b, id);
    unwrap(await b.accept(id));
    expect((await b.list()).map((s) => s.conversation.id)).toEqual([id]);
    expect(b.conversation(id)?.invitedBy).toBeUndefined();
    await eventually(() =>
      expect(b.messages(id).map((m) => m.content)).toEqual(expect.arrayContaining(['Welcome']))
    );
    unwrap(await b.send(id, textMessage('Thanks')));
    await eventually(() => expect(a.messages(id).map((m) => m.content)).toContain('Thanks'));
  }, 60_000);

  it('is gone when declined, and nobody is told', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const a = await start(ann);
    const b = await start(ben);
    const id = await invite(a, ben);
    await asked(b, id);
    const sent = relay.length;
    unwrap(await b.decline(id));
    expect(b.conversation(id)).toBeUndefined();
    expect(await b.requests()).toEqual([]);
    expect(await ben.storage('invitations').keys()).toEqual([]);
    expect(relay).toHaveLength(sent);
  }, 60_000);

  it('that is still waiting goes when the user leaves the group', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const a = await start(ann);
    const b = await start(ben);
    const id = await invite(a, ben);
    await asked(b, id);
    const waiting = ben.storage('invitations');
    const [key = ''] = await waiting.keys();
    const invitation = await waiting.getItem(key);
    unwrap(await b.accept(id));
    // Read again from the relay: the next start would join with it
    await waiting.setItem(key, invitation);
    unwrap(await b.leave(id));
    expect(await waiting.keys()).toEqual([]);
  }, 60_000);

  it('by somebody the user follows is joined without a question', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const a = await start(ann);
    const b = await start(ben, [ann.pubkey]);
    const id = await invite(a, ben);
    await eventually(async () =>
      expect((await b.list()).map((s) => s.conversation.id)).toEqual([id])
    );
    expect(await b.requests()).toEqual([]);
  }, 60_000);

  it('by a blocked person is neither joined nor a request, though the user follows them', async () => {
    const [ann, ben] = [testAccount(), testAccount()];
    const a = await start(ann);
    const read = async () => ({ people: [ann.pubkey], at: 1, isWhole: true });
    const change = async () => ({ success: true as const, data: await read() });
    const b = await start(ben, [ann.pubkey], { read, change });
    await eventually(() => expect(b.isBlocked(ann.pubkey)).toBe(true));
    const notify = vi.fn();
    notifyMessages([b], notify);
    await b.configure('requests', { muted: false });
    const id = await invite(a, ben);
    await eventually(() => expect(b.conversation(id)?.invitedBy).toBe(ann.pubkey));
    // Only the list's filter for blocked people has it
    expect((await b.list()).map((s) => s.isBlocked)).toEqual([true]);
    expect(await b.requests()).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  }, 60_000);
});
