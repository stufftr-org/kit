import { describe, expect, it, vi } from 'vitest';
import { createChat } from './chat';
import { fieldMessage, fieldValueOf } from './fieldMessages';
import { openConversation, pubkeysFromText } from './openConversation';
import type { ChatTransport, Conversation, SecurityLevel } from './types';

const [me, bob, carol] = ['1', '2', '3'].map((c) => c.repeat(64)) as [string, string, string];

const transport = (id: string, level: SecurityLevel, reached: readonly string[]): ChatTransport => {
  const of = (target: string, members: readonly string[]): Conversation => ({
    id: `${id}:${target}`,
    transport: id,
    target,
    members,
  });
  return {
    id,
    level,
    capabilities: { create: ['dm'], invite: false, files: false, reactions: false },
    textKind: 14,
    tagsFor: () => [],
    connect: async () => ({
      create: async ({ members = [] }) => ({ success: true, data: of('new', [me, ...members]) }),
      open: async (target) => ({ success: true, data: of(target, []) }),
      send: async () => ({ success: true, data: undefined }),
      reaches: async (all) => all.filter((p) => reached.includes(p)),
      files: {} as never,
      stop: vi.fn(),
    }),
  };
};

const chat = () =>
  createChat({
    signer: { getPublicKey: async () => me } as never,
    transports: [
      transport('marmot', 'high', [bob]),
      transport('nip17', 'basic', [bob, carol]),
      transport('nip28', 'public', []),
    ],
  });

describe('opening a conversation', () => {
  it('starts the most secure chat, and continues it the next time', async () => {
    const c = await chat();
    const first = await openConversation(c, { target: bob });
    expect(first).toMatchObject({ type: 'open', conversation: { transport: 'marmot' } });
    expect(await openConversation(c, { members: [bob] })).toEqual(first);
  });

  it('starts the chosen transport beside a more secure chat with the same people', async () => {
    const c = await chat();
    await openConversation(c, { members: [bob] });
    const basic = await openConversation(c, { members: [bob], transport: 'nip17' });
    expect(basic).toMatchObject({ type: 'open', conversation: { transport: 'nip17' } });
    expect((await c.list()).map((s) => s.conversation.transport).sort()).toEqual([
      'marmot',
      'nip17',
    ]);
  });

  it('chooses again when the chat with them is empty, and goes on with one that isn’t', async () => {
    const c = await chat();
    const basic = await openConversation(c, { members: [bob], transport: 'nip17' });
    if (basic.type !== 'open') throw new Error('not open');
    await c.send(basic.conversation.id, { content: 'Hi' });
    expect(await openConversation(c, { members: [bob] })).toEqual(basic);

    const empty = await chat();
    await openConversation(empty, { members: [bob], transport: 'nip17' });
    const chosen = await openConversation(empty, { members: [bob] });
    expect(chosen).toMatchObject({ type: 'open', conversation: { transport: 'marmot' } });
  });

  it('goes on with an empty chat when nothing more secure reaches them', async () => {
    const c = await chat();
    const basic = await openConversation(c, { members: [carol], transport: 'nip17' });
    expect(await openConversation(c, { members: [carol] })).toEqual(basic);
  });

  it('asks before using a less secure one', async () => {
    const c = await chat();
    expect(await openConversation(c, { members: [bob, carol] })).toMatchObject({
      type: 'choose',
      choice: { best: 'marmot', missing: [carol] },
    });
    expect(await c.list()).toHaveLength(0);
  });

  it("says a private chat's id isn't here, rather than reading it as a channel", async () => {
    const c = await chat();
    expect(await openConversation(c, { target: 'marmot:abc' })).toMatchObject({
      type: 'error',
      error: { message: "This chat isn't on this device yet" },
    });
    expect(await openConversation(c, { target: 'nip28:abc' })).toMatchObject({
      type: 'open',
      conversation: { transport: 'nip28', target: 'abc' },
    });
  });

  it('opens channels, unless the chat must be private', async () => {
    const c = await chat();
    const request = { transport: 'nip28', target: bob };
    expect(await openConversation(c, request)).toMatchObject({ conversation: { target: bob } });
    expect(await openConversation(c, { ...request, minSecurity: 'basic' })).toMatchObject({
      type: 'error',
    });
    expect(await openConversation(c, {})).toEqual({ type: 'none' });
  });

  it('reads people as hex or npub, and nothing else', () => {
    expect(pubkeysFromText(`${bob}, ${carol}`)).toEqual([bob, carol]);
    expect(pubkeysFromText('some text')).toBeUndefined();
  });
});

it('carries plugin values inside the message', () => {
  const draft = fieldMessage('date', '2030-01-01', 'Date');
  expect(draft.content).toBe('Date: 2030-01-01');
  expect(fieldValueOf({ tags: draft.tags ?? [] })).toMatchObject({
    plugin: 'date',
    value: '2030-01-01',
  });
});
