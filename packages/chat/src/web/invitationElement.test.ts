// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setChatAddress } from '../browser/address';
import { type Chat, createChat } from '../chat';
import { memoryRelays, testAccount } from '../testing';
import { nip17Transport } from '../transports/nip17';
import type { ChatTransport } from '../types';
import type { NostrChat } from './chatElement';
import './chatElement';

const relays = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../relays', () => {
  const now = () => relays.current as ReturnType<typeof memoryRelays>;
  return {
    INBOX_RELAYS_KIND: 10050,
    followRelays: (...args: Parameters<ReturnType<typeof memoryRelays>['followRelays']>) =>
      now().followRelays(...args),
    sendTo: (event: SignedEvent) => now().sendTo(event),
    inboxRelays: () => now().inboxRelays(),
    announceInbox: async () => {},
    accountLogin: () => undefined,
  };
});

const [ann, bob] = [testAccount(), testAccount()];
/** Who can use the secure chat, and whose keys for it are too old */
const secure = { reached: [] as string[], outdated: [] as string[] };
const mls: ChatTransport = {
  id: 'mls',
  level: 'high',
  capabilities: { create: ['dm'], invite: true, files: false, reactions: false },
  textKind: 9,
  tagsFor: () => [],
  connect: async () => ({
    create: async () => ({ success: false, error: new Error('no') }),
    open: async () => ({ success: false, error: new Error('no') }),
    send: async () => ({ success: true, data: undefined }),
    reaches: async () => secure.reached,
    outdated: async () => secure.outdated,
    files: { attachments: () => [] } as never,
    stop: () => {},
  }),
};

let chat: Chat;
beforeEach(async () => {
  relays.current = memoryRelays();
  Object.assign(secure, { reached: [], outdated: [] });
  setChatAddress('https://app.example/');
  chat = await createChat({ signer: ann.signer, transports: [mls, nip17Transport()] });
});
afterEach(() => {
  chat.stop();
  document.body.replaceChildren();
});

async function open(change: Partial<NostrChat> = {}): Promise<NostrChat> {
  const element = Object.assign(document.createElement('str-chat'), {
    chat,
    target: bob.pubkey,
    ...change,
  }) as NostrChat;
  document.body.append(element);
  await vi.waitFor(() => expect(invitation(element)).toBeTruthy());
  await invitation(element)?.updateComplete;
  return element;
}
const invitation = (element: NostrChat) => element.shadowRoot?.querySelector('str-chat-invitation');
const within = <T extends Element>(element: NostrChat, selector: string) =>
  invitation(element)?.shadowRoot?.querySelector<T>(selector);

it('sends the invitation as the user changed it, once they press Send (#1039)', async () => {
  const element = await open();
  const box = within<HTMLTextAreaElement>(element, 'textarea');
  expect(box?.value).toContain('open a Nostr chat app that supports Marmot');
  expect(box?.value).toContain('https://app.example/#chat=npub1');
  expect(await chat.list()).toHaveLength(0);
  if (box) box.value = 'Hi Bob, get Marmot';
  box?.dispatchEvent(new Event('input'));
  within(element, 'form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  // The chat with it opens
  await vi.waitFor(() => expect(element._open?.transport).toBe('nip17'));
  expect(chat.messages(element._open?.id ?? '').map((m) => m.content)).toEqual([
    'Hi Bob, get Marmot',
  ]);
});

it('offers the secure chat there once they can use it', async () => {
  const element = await open();
  within(element, 'form')?.dispatchEvent(new Event('submit', { cancelable: true }));
  await vi.waitFor(() => expect(element._open?.transport).toBe('nip17'));
  expect(element._upgrade).toBeUndefined();
  secure.reached = [bob.pubkey];
  const again = Object.assign(document.createElement('str-chat'), {
    chat,
    conversation: element._open?.id,
  }) as NostrChat;
  document.body.append(again);
  await vi.waitFor(() => expect(again._upgrade).toBe('mls'));
});

it('asks who has old keys to open their app only', async () => {
  secure.outdated = [bob.pubkey];
  const element = await open();
  expect(within<HTMLTextAreaElement>(element, 'textarea')?.value).toContain('renews your keys');
  const shown = invitation(element)?.shadowRoot?.textContent;
  expect(shown).toContain('too old');
  expect(shown).not.toContain("doesn't support it");
});

it('only copies where the app allows no less secure chat', async () => {
  const element = await open({ allowDowngrade: false });
  expect(within(element, 'button[part~="primary"]')).toBeNull();
  expect(within(element, 'str-copy')).toBeTruthy();
});
