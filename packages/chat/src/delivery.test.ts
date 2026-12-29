import { setDryRun } from '@stufftr/signer';
import { afterEach, describe, expect, it } from 'vitest';
import { createChat } from './chat';
import { edit, reaction, textMessage } from './messages';
import { makeRumor } from './rumor';
import { timeline } from './timeline';
import type { ChatTransport, Conversation, Result, Rumor } from './types';

const me = '1'.repeat(64);
const channel: Conversation = { id: 'c:1', transport: 'c', target: '1', members: [me] };

/** A transport that sets its own time, as Concord does; `take` lets the next message out */
function changingTransport() {
  const sent: Rumor[] = [];
  const waiting: Array<(result?: Error) => void> = [];
  const transport: ChatTransport = {
    id: 'c',
    level: 'basic',
    capabilities: { create: [], invite: false, files: false, reactions: true },
    textKind: 9,
    tagsFor: () => [],
    connect: async () => ({
      create: async () => ({ success: true, data: channel }),
      open: async () => ({ success: true, data: channel }),
      send: (_c, rumor) =>
        new Promise<Result<Rumor>>((resolve) => {
          waiting.push((error) => {
            if (error) return resolve({ success: false, error });
            const out = makeRumor({ ...rumor, created_at: rumor.created_at + 1 }, rumor.pubkey);
            sent.push(out);
            resolve({ success: true, data: out });
          });
        }),
      files: {} as never,
      stop: () => {},
    }),
  };
  const take = async (error?: Error) => {
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    waiting.shift()?.(error);
  };
  return { transport, sent, waiting, take };
}

async function open() {
  const relay = changingTransport();
  const signer = { getPublicKey: async () => me } as never;
  const chat = await createChat({ signer, transports: [relay.transport] });
  await chat.open('c', '1');
  return { ...relay, chat, shown: () => timeline(chat.messages(channel.id), me) };
}

describe('a transport that changes the message', () => {
  it('puts the message as it went out in place of the own one', async () => {
    const { chat, sent, take, shown } = await open();
    const sending = chat.send(channel.id, textMessage('Hello'));
    await expect.poll(() => shown()[0]?.message.state).toBe('sending');
    const before = shown()[0]?.message.id;
    await take();
    const result = await sending;
    expect(result.success && result.data.id).toBe(sent[0]?.id);
    expect(shown().map((e) => [e.message.id, e.message.state])).toEqual([[sent[0]?.id, 'sent']]);
    expect(sent[0]?.id).not.toBe(before);
  });

  it('holds back what the user does with it until others know its id', async () => {
    const { chat, sent, waiting, take, shown } = await open();
    const sending = chat.send(channel.id, textMessage('Helo'));
    await expect.poll(() => shown().length).toBe(1);
    const early = shown()[0]?.message as Rumor;
    const acting = [
      chat.send(channel.id, edit(early, 'Hello')),
      chat.send(channel.id, reaction(early, '👍')),
    ];
    // Shown at once, but not sent yet
    await expect.poll(() => shown()[0]).toMatchObject({ text: 'Hello', edited: true });
    expect(waiting).toHaveLength(1);
    await take();
    await sending;
    await take();
    await take();
    await Promise.all(acting);
    const [message, ...refer] = sent;
    expect(refer.map((r) => r.tags.find((t) => t[0] === 'e')?.[1])).toEqual([
      message?.id,
      message?.id,
    ]);
    expect(shown()).toHaveLength(1);
    expect(shown()[0]).toMatchObject({
      text: 'Hello',
      reactions: [{ emoji: '👍', pubkeys: [me] }],
    });
  });

  it('knows a message by the id the user saw it with, also later', async () => {
    const { chat, sent, take, shown } = await open();
    const sending = chat.send(channel.id, textMessage('Hello'));
    await expect.poll(() => shown().length).toBe(1);
    const early = shown()[0]?.message as Rumor;
    await take();
    await sending;
    const replying = chat.send(channel.id, textMessage('And?', { replyTo: early }));
    await take();
    await replying;
    expect(sent[1]?.tags[0]).toEqual(['q', sent[0]?.id, '', me]);
  });

  it('keeps a message that failed, to send it again', async () => {
    const { chat, sent, take, shown } = await open();
    const sending = chat.send(channel.id, textMessage('Hello'));
    await take(new Error('No relay'));
    expect((await sending).success).toBe(false);
    const [failed] = shown();
    expect(failed?.message.state).toBe('failed');
    if (!failed) return;
    const again = chat.retry(channel.id, failed.message);
    await take();
    await again;
    expect(shown().map((e) => [e.message.id, e.message.state])).toEqual([[sent[0]?.id, 'sent']]);
  });
});

describe('test mode', () => {
  afterEach(() => setDryRun(false));

  it('shows the message as not sent, and sends it when tried again after', async () => {
    const { chat, waiting, sent, take, shown } = await open();
    setDryRun(true);
    const result = await chat.send(channel.id, textMessage('Hello'));
    expect(result.success).toBe(false);
    expect(waiting).toHaveLength(0);
    const message = shown()[0]?.message;
    expect(message?.state).toBe('failed');
    setDryRun(false);
    if (!message) return;
    const sending = chat.retry(channel.id, message);
    await take();
    expect((await sending).success).toBe(true);
    expect(sent).toHaveLength(1);
  });
});
