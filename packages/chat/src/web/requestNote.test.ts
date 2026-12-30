// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type Chat, createChat } from '../chat';
import { textMessage } from '../messages';
import { memoryRelays, type TestAccount, testAccount } from '../testing';
import { nip17Transport } from '../transports/nip17';
import './chatElement';
import type { NostrChat } from './chatElement';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../relays', () => {
  const now = () => relays.current as ReturnType<typeof memoryRelays>;
  return {
    followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
      now().followRelays(...args),
    sendTo: (event: SignedEvent) => now().sendTo(event),
    inboxRelays: () => now().inboxRelays(),
    announceInbox: async () => {},
    accountLogin: () => undefined,
  };
});

const start = ({ signer }: TestAccount): Promise<Chat> =>
  createChat({ signer, transports: [nip17Transport()], knows: async () => false });

/** The user's open chat with a stranger who wrote to them */
const request = async (): Promise<{ chat: Chat; id: string; open: NostrChat }> => {
  const [stranger, user] = [testAccount(), testAccount()];
  const from = await start(stranger);
  const made = await from.create('nip17', { members: [user.pubkey] });
  if (!made.success) throw made.error;
  const { id } = made.data;
  await from.send(id, textMessage('Hi'));
  const chat = await start(user);
  await vi.waitFor(() => expect(chat.messages(id)).toHaveLength(1));
  const open = document.createElement('str-chat');
  Object.assign(open, { chat, conversation: id });
  document.body.append(open);
  await expect.poll(() => press(open, 'Accept')).toBeTruthy();
  return { chat, id, open };
};
const press = (open: NostrChat, label: string) =>
  [...(open.shadowRoot?.querySelectorAll<HTMLButtonElement>('.notice button') ?? [])].find(
    (b) => b.textContent?.trim() === label
  );
const input = (open: NostrChat) => open.shadowRoot?.querySelector('str-chat-input');

beforeEach(() => {
  relays.current = memoryRelays();
});
afterEach(() => document.body.replaceChildren());

it('shows a stranger’s message with Accept in place of the input, then the input', async () => {
  const { chat, id, open } = await request();
  expect(open.shadowRoot?.textContent).toContain('wants to chat with you');
  expect(input(open)).toBeNull();
  press(open, 'Accept')?.click();
  await expect.poll(() => input(open)).toBeTruthy();
  expect((await chat.list()).map((s) => s.conversation.id)).toEqual([id]);
});

it('closes the chat when the user declines', async () => {
  const { chat, id, open } = await request();
  const left = vi.fn();
  open.addEventListener('chat-left', (e) => left((e as CustomEvent<{ id: string }>).detail.id));
  press(open, 'Decline')?.click();
  await expect.poll(() => left.mock.calls).toEqual([[id]]);
  expect(open._open).toBeUndefined();
  expect(await chat.requests()).toEqual([]);
});
