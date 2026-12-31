import { memorySettings } from '@stufftr/local';
import { registerAction } from '@stufftr/plugins/actions';
import { describe, expect, it } from 'vitest';
import { type MessageAction, messageActionsFor } from './actions';
import {
  deletion,
  edit,
  hide,
  mute,
  reaction,
  reshare,
  textMessage,
  typedContent,
  typedMessage,
} from './messages';
import { draftToRumor } from './rumor';
import { chooseTransport, upgradeFor } from './security';
import { chatSettings, updateChatSettings } from './settings';
import { searchTimeline, timeline } from './timeline';
import { parseGroup } from './transports/nip29';
import type { ChatMessage, MessageDraft } from './types';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);
const message = (draft: MessageDraft, pubkey = A): ChatMessage => ({
  ...draftToRumor(draft, pubkey, 14),
  conversation: 'c',
});

describe('security', () => {
  const marmot = (missing: string[]) => ({ id: 'marmot', level: 'high' as const, missing });
  const nip17 = { id: 'nip17', level: 'basic' as const, missing: [] };

  it('uses the most secure transport everyone has', () => {
    expect(chooseTransport([nip17, marmot([])])).toMatchObject({
      type: 'use',
      transport: 'marmot',
    });
  });

  it('never goes lower by itself', () => {
    expect(chooseTransport([nip17, marmot([B])])).toEqual({
      type: 'needsChoice',
      best: 'marmot',
      missing: [B],
      alternatives: [nip17],
    });
    const strict = chooseTransport([nip17, marmot([B])], { allowDowngrade: false });
    expect(strict).toMatchObject({ type: 'needsChoice', alternatives: [] });
    expect(chooseTransport([nip17], { minSecurity: 'high' })).toEqual({ type: 'none' });
  });

  it("follows the user's default, unless the app forbids going lower", () => {
    const options = [nip17, marmot([])];
    expect(chooseTransport(options, { preferred: 'nip17' })).toMatchObject({ transport: 'nip17' });
    expect(chooseTransport(options, { preferred: 'nip17', allowDowngrade: false })).toMatchObject({
      transport: 'marmot',
    });
  });

  it('offers an upgrade once everyone can', () => {
    expect(upgradeFor('basic', [nip17, marmot([])])?.id).toBe('marmot');
    expect(upgradeFor('basic', [nip17, marmot([B])])).toBeUndefined();
    expect(upgradeFor('public', [marmot([])])).toBeUndefined();
  });
});

describe('timeline', () => {
  it('folds edits, reactions and deletions, each by the right person', () => {
    const first = message(textMessage('helo'));
    const second = message(textMessage('bye'));
    const [one, two] = timeline([
      first,
      second,
      message(edit(first, 'hello')),
      message(edit(first, 'hacked'), B),
      message(reaction(first, '+'), B),
      message(deletion(second), B), // not its author
    ]);
    const entry = [one, two].find((e) => e?.message.id === first.id);
    expect(entry).toMatchObject({ text: 'hello', edited: true });
    expect(entry?.reactions).toMatchObject([{ emoji: '❤️', pubkeys: [B] }]);
    const other = [one, two].find((e) => e?.message.id === second.id);
    expect(other).toMatchObject({ text: 'bye', deleted: false });
  });
});

describe('messages of the same second', () => {
  it('are in the order they were sent', () => {
    const texts = ['a', 'b', 'c', 'd'];
    const sent = texts.map((text, i) => ({
      ...message(textMessage(text, { tags: [['ms', String(i * 100)]] })),
      created_at: 1,
    }));
    expect(timeline(sent.reverse()).map((e) => e.text)).toEqual(texts);
  });
});

describe('searching a conversation', () => {
  it('finds the text as shown: edited, not deleted', () => {
    const [first, gone] = [message(textMessage('Helo')), message(textMessage('Hello gone'))];
    const all = timeline([first, gone, message(edit(first, 'Hello')), message(deletion(gone))]);
    expect(searchTimeline(all, ' hello ').map((e) => e.message.id)).toEqual([first.id]);
    expect(searchTimeline(all, ' ')).toEqual([]);
  });
});

describe('hiding in public channels', () => {
  it('counts for who hid it only', () => {
    const [spam, rude, fine] = [
      message(textMessage('spam'), B),
      message(textMessage('rude'), C),
      message(textMessage('fine')),
    ];
    const all = [spam, rude, fine, message(hide(spam)), message(mute(C))];
    expect(timeline(all, A).map((e) => e.text)).toEqual(['fine']);
    expect(timeline(all, B)).toHaveLength(3);
  });
});

describe('typed messages', () => {
  const offer = typedMessage({ type: 'app/offer', data: { price: 5 } }, 'Offer: 5');

  it('carry data, and can be shared again with who sent them first', () => {
    const sent = message(offer);
    expect(typedContent(sent)).toEqual({ type: 'app/offer', data: { price: 5 } });
    const again = message(reshare(sent) as MessageDraft, B);
    expect(typedContent(again)?.resharedFrom).toMatchObject({ id: sent.id, pubkey: A });
  });

  it('are written with the new tag names and read with the old ones too (#648)', () => {
    expect((offer.tags ?? []).map((t) => t[0])).toEqual(['stufftr-type', 'stufftr-data']);
    const old = message({
      content: 'Offer: 5',
      tags: [
        ['nostr-post-type', 'app/offer'],
        ['nostr-post-data', '{"price":5}'],
      ],
    });
    expect(typedContent(old)).toEqual({ type: 'app/offer', data: { price: 5 } });
  });

  it('get the actions registered for them, in chats secure enough', () => {
    const stop = registerAction({
      id: 'accept',
      label: 'Accept',
      place: 'message-menu',
      types: ['app/offer'],
      minSecurity: 'high',
      run: () => undefined,
    } satisfies MessageAction);
    expect(messageActionsFor(message(offer), 'high')).toHaveLength(1);
    expect(messageActionsFor(message(offer), 'basic')).toHaveLength(0);
    expect(messageActionsFor(message(textMessage('hi')), 'high')).toHaveLength(0);
    stop();
    expect(messageActionsFor(message(offer), 'high')).toHaveLength(0);
  });
});

it('a read marker never goes back', async () => {
  const store = memorySettings();
  await updateChatSettings(store, A, 'c', { readAt: 10 });
  await updateChatSettings(store, A, 'c', { readAt: 5, muted: true });
  expect(await chatSettings(store, A, 'c')).toEqual({ readAt: 10, muted: true });
});

it("reads a group's address", () => {
  expect(parseGroup("groups.example.com'pizza")).toEqual({
    relay: 'wss://groups.example.com',
    group: 'pizza',
  });
  expect(parseGroup('pizza')).toBeUndefined();
  // A link in a message can't name a relay on the reader's network (#758)
  for (const host of [
    'ws://groups.example.com',
    '192.168.1.1',
    'localhost:7777',
    'wss://u:p@x.example',
  ])
    expect(parseGroup(`${host}'pizza`)).toBeUndefined();
});
