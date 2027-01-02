// @vitest-environment happy-dom
import type { CustomEmoji } from '@stufftr/core/nostr/customEmoji';
import { nothing, render } from 'lit';
import { expect, it, vi } from 'vitest';
import type { Chat } from '../chat';
import { DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import { edit, textMessage } from '../messages';
import { draftToRumor } from '../rumor';
import { timeline } from '../timeline';
import type { ChatMessage, MessageDraft, SecurityLevel } from '../types';
import type { NostrChat } from './chatElement';
import { loadCustomEmoji, withEmojiTags } from './customEmoji';
import { messageBody } from './messageBody';

const ME = 'a'.repeat(64);
const soapbox = { shortcode: 'soapbox', image: 'https://a.example/soapbox.png' };
const party = { shortcode: 'party', image: 'https://a.example/party.png' };

const customEmojiOf = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/posts', async (original) => ({
  ...(await original<typeof import('@stufftr/posts')>()),
  customEmojiOf,
}));

const message = (draft: MessageDraft): ChatMessage => ({
  ...draftToRumor(draft, ME, 14),
  conversation: 'c',
});

/** The pictures a message shows, by name */
const pictures = (level: SecurityLevel, plugins: string[], messages: ChatMessage[]) => {
  const [entry] = timeline(messages);
  const at = document.createElement('div');
  const chat = { pubkey: ME, attachments: () => [] } as unknown as Chat;
  const context = { chat, level, plugins, trusted: true, messages: DEFAULT_CHAT_MESSAGES };
  render(
    entry ? messageBody(entry, context as unknown as Parameters<typeof messageBody>[1]) : nothing,
    at
  );
  return { names: [...at.querySelectorAll('img')].map((img) => img.alt), text: at.textContent };
};

it('a custom emoji shows as its picture in a public chat, as its shortcode in a private one', () => {
  const sent = message(withEmojiTags(textMessage('Hi :soapbox: :other:'), [soapbox, party]));
  expect(sent.tags).toEqual([['emoji', 'soapbox', soapbox.image]]);
  for (const plugins of [[], ['markdown']]) {
    expect(pictures('public', plugins, [sent])).toMatchObject({
      names: [':soapbox:'],
      text: expect.stringContaining(':other:'),
    });
    expect(pictures('high', plugins, [sent])).toMatchObject({
      names: [],
      text: expect.stringContaining('Hi :soapbox: :other:'),
    });
  }
});

it('an edited message shows the emoji of its new text', () => {
  const sent = message(textMessage('Hi'));
  const edited = message(withEmojiTags(edit(sent, 'Hi :party:'), [party]));
  expect(pictures('public', ['markdown'], [sent, edited]).names).toEqual([':party:']);
});

it("the user's emoji load in a public chat only, and not into one opened meanwhile", async () => {
  const element = (level: SecurityLevel) =>
    ({ _chat: { pubkey: ME }, _opened: {}, _transport: { level } }) as unknown as NostrChat;
  const closed = element('high');
  await loadCustomEmoji(closed);
  expect(customEmojiOf).not.toHaveBeenCalled();
  expect(closed._customEmoji).toEqual([]);

  customEmojiOf.mockResolvedValue([soapbox]);
  const open = element('public');
  await loadCustomEmoji(open);
  expect(open._customEmoji).toEqual([soapbox]);

  const left = element('public');
  const loading = loadCustomEmoji(left);
  Object.assign(left, { _opened: {} });
  await loading;
  expect(left._customEmoji as CustomEmoji[]).toEqual([]);
});
