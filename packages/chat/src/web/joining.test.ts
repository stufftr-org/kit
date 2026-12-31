// @vitest-environment happy-dom
import type { SignedEvent } from '@stufftr/signer';
import type { StrTickList } from '@stufftr/ui/web/tick-list';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Chat, createChat } from '../chat';
import { groupOfPage, joinRequestOf } from '../joinRequests';
import { textMessage, typedMessage } from '../messages';
import { memoryRelays, type TestAccount, testAccount } from '../testing';
import { nip17Transport } from '../transports/nip17';
import type { ChatTransport } from '../types';
import type { StrAskToJoin } from './askToJoinElement';
import './chatElement';
import './askToJoinElement';
import type { StrChatJoinRequest } from './joinRequestElement';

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
const addPersonToList = vi.hoisted(() => vi.fn());
vi.mock('@stufftr/plugin-profile', async (original) => ({
  ...(await original<object>()),
  addPersonToList,
}));

const [admin, asker] = [testAccount(), testAccount()];
const invited = vi.fn();
const created = vi.fn();

/** Groups of `account`, an admin of each; `ready`: whether it can be added to one */
function groups(account: TestAccount, titles: readonly string[], ready = true): ChatTransport {
  const of = (title: string, members = [account.pubkey], admins = [account.pubkey]) => ({
    id: `mls:${title}`,
    transport: 'mls',
    target: title,
    members,
    admins,
    ...(title === 'notes' ? {} : { title }),
  });
  return {
    id: 'mls',
    level: 'high',
    capabilities: { create: ['group'], invite: true, files: false, reactions: false },
    textKind: 9,
    tagsFor: () => [],
    connect: async (context) => {
      for (const title of titles) context.onConversation(of(title));
      return {
        create: async ({ members, title = '' }) => {
          created(title, members);
          context.onConversation(of(title));
          return { success: true, data: of(title) };
        },
        open: async () => ({ success: false, error: new Error('no') }),
        send: async () => ({ success: true, data: undefined }),
        invite: async ({ target }, pubkey) => {
          invited(target, pubkey);
          context.onConversation(of(target, [account.pubkey, pubkey]));
          return { success: true, data: undefined };
        },
        canBeAdded: async () => ready,
        files: { attachments: () => [] } as never,
        stop: () => {},
      };
    },
  };
}
const start = (account: TestAccount, titles: readonly string[] = [], ready = true) =>
  createChat({
    signer: account.signer,
    transports: [nip17Transport(), groups(account, titles, ready)],
  });

const LIST = `30000:${admin.pubkey}:friends`;
const show = <T extends HTMLElement>(tag: string, set: object): T => {
  const element = Object.assign(document.createElement(tag), set) as unknown as T;
  document.body.append(element);
  return element;
};
const askOn = (chat: Chat, set: object = {}) =>
  show<StrAskToJoin>('str-ask-to-join', {
    chat,
    admins: admin.pubkey,
    group: 'Book club',
    list: LIST,
    ...set,
  });
const textOf = (element: Element) => element.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';
const press = async (element: Element, label: string) => {
  const find = () =>
    [...(element.shadowRoot?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent?.trim() === label && !b.disabled
    );
  await expect.poll(find).toBeTruthy();
  find()?.click();
};
const has = (element: Element, text: string) => expect.poll(() => textOf(element)).toContain(text);

/** The admin's open chat with the asker, and the request in it */
const requestIn = async (chat: Chat): Promise<StrChatJoinRequest> => {
  await expect.poll(async () => (await chat.requests()).some((s) => s.unread > 0)).toBe(true);
  const id = (await chat.requests()).find((s) => s.unread > 0)?.conversation.id;
  const open = show('str-chat', { chat, conversation: id });
  const find = () => open.shadowRoot?.querySelector<StrChatJoinRequest>('str-chat-join-request');
  await expect.poll(find).toBeTruthy();
  return find() as StrChatJoinRequest;
};

beforeEach(() => {
  relays.current = memoryRelays();
  addPersonToList.mockResolvedValue({ success: true, data: undefined });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

const sentWraps = () => (relays.current as ReturnType<typeof memoryRelays>).events.length;

describe('<str-ask-to-join>', () => {
  it('shows what is missing while a manifest knows no admin yet, without an error (#1073)', async () => {
    const element = document.createElement('str-ask-to-join') as StrAskToJoin;
    Object.assign(element, { group: 'Prague gigs', admins: undefined });
    document.body.append(element);
    await expect(element.updateComplete).resolves.toBe(true);
    expect(element.shadowRoot?.textContent).toContain('admin');
  });

  it('sends only after the reader saw the message and pressed Send', async () => {
    const chat = await start(asker);
    const element = askOn(chat);
    await press(element, 'Ask to join Book club');
    await has(element, 'I’d like to join “Book club”.');
    expect(sentWraps()).toBe(0);
    expect(await chat.list()).toEqual([]);
    await press(element, 'Cancel');
    await has(element, 'Ask to join Book club');
    expect(sentWraps()).toBe(0);
    await press(element, 'Ask to join Book club');
    await press(element, 'Send');
    await has(element, 'You asked to join on');
    const [row] = await chat.list();
    const [message] = chat.messages(row?.conversation.id ?? '');
    expect(row?.conversation.transport).toBe('nip17');
    expect(message && joinRequestOf(message)).toMatchObject({
      group: 'Book club',
      list: LIST,
      ready: true,
    });
  });

  it('says in the message that the asker can’t be added yet', async () => {
    const element = askOn(await start(asker, [], false));
    await press(element, 'Ask to join Book club');
    await has(element, 'My app can’t be added to a group yet.');
  });

  it('leaves out what follows the page’s address, which may be the reader’s own', async () => {
    history.replaceState(null, '', '/zine?token=1#chat=nip17:x');
    const element = askOn(await start(asker));
    await press(element, 'Ask to join Book club');
    await has(element, '/zine');
    expect(textOf(element)).not.toMatch(/token|chat=/);
  });

  it('asks nobody to ask themselves, and says what is missing', async () => {
    await has(askOn(await start(admin)), 'their requests are in your chats');
    await has(askOn(await start(asker), { admins: 'nobody' }), 'needs an admin’s address');
  });
});

describe('a request to join, in the admin’s chat', () => {
  const ask = async (titles: readonly string[]) => {
    const [theirs, own] = [await start(asker), await start(admin, titles)];
    const page = askOn(theirs);
    await press(page, 'Ask to join Book club');
    await press(page, 'Send');
    return { page, own, request: await requestIn(own) };
  };

  it('adds the person to the group called so, then tells them', async () => {
    const { page, request } = await ask(['Family', 'Book club', 'notes']);
    // Notes to self are no group to add somebody to
    await expect.poll(() => request.shadowRoot?.querySelectorAll('option').length).toBe(2);
    expect(invited).not.toHaveBeenCalled();
    await press(request, 'Add to Book club');
    await has(request, 'You added');
    expect(invited).toHaveBeenCalledExactlyOnceWith('Book club', asker.pubkey);
    await has(page, 'You were added to Book club');
  });

  it('then offers to follow them and the public list, neither ticked', async () => {
    const { request } = await ask(['Book club']);
    await press(request, 'Add to Book club');
    const ticks = () => request.shadowRoot?.querySelector<StrTickList>('str-tick-list');
    await expect.poll(() => ticks()?.items.map((i) => i.checked)).toEqual([false, false]);
    expect(request.shadowRoot?.querySelector('button')).toBeNull();
    ticks()?.dispatchEvent(new CustomEvent('change', { detail: { id: 'list', checked: true } }));
    await press(request, 'Save');
    await has(request, 'Saved');
    expect(addPersonToList).toHaveBeenCalledExactlyOnceWith(asker.pubkey, {
      kind: 30000,
      d: 'friends',
    });
  });

  it('is declined without telling the person, and that can be undone', async () => {
    const { own, request } = await ask(['Book club']);
    const before = sentWraps();
    await press(request, 'Decline');
    await has(request, 'You declined');
    expect(sentWraps()).toBe(before);
    expect(invited).not.toHaveBeenCalled();
    const id = request.message?.conversation ?? '';
    expect((await own.settings(id)).declinedRequests).toEqual([request.message?.id]);
    await press(request, 'Undo');
    await has(request, 'Add to Book club');
  });

  it('offers no list of somebody else’s, and no answer to one’s own request', async () => {
    const [theirs, own] = [await start(asker), await start(admin, ['Book club'])];
    const page = askOn(theirs, { list: `30000:${asker.pubkey}:friends` });
    await press(page, 'Ask to join Book club');
    await press(page, 'Send');
    await has(page, 'You asked');
    const request = await requestIn(own);
    await press(request, 'Add to Book club');
    const ticks = () => request.shadowRoot?.querySelector<StrTickList>('str-tick-list');
    await expect.poll(() => ticks()?.items.map((i) => i.id)).toEqual(['follow']);
    const [row] = await theirs.list();
    const open = show('str-chat', { chat: theirs, conversation: row?.conversation.id });
    const mine = () => open.shadowRoot?.querySelector('str-chat-join-request');
    await expect.poll(mine).toBeTruthy();
    await new Promise((done) => setTimeout(done, 50));
    expect(mine()?.shadowRoot?.querySelector('button')).toBeNull();
  });
});

describe('the group of the page, for who is in it (#1058)', () => {
  const chatIn = (element: Element) => element.shadowRoot?.querySelector('str-chat');

  it('shows its chat to an admin who has it, and nothing to start or ask', async () => {
    const element = askOn(await start(admin, ['Family', 'Book club']));
    await expect.poll(() => chatIn(element)?.conversation).toBe('mls:Book club');
    expect(textOf(element)).not.toContain('Start');
  });

  it('is started by its admin, once, with the page’s name', async () => {
    const element = askOn(await start(admin, ['Family']), { group: ' Book club ' });
    await has(element, 'Start the group');
    expect(created).not.toHaveBeenCalled();
    element.shadowRoot?.querySelector('button')?.click();
    element.shadowRoot?.querySelector('button')?.click();
    await expect.poll(() => chatIn(element)?.conversation).toBe('mls:Book club');
    expect(created).toHaveBeenCalledExactlyOnceWith('Book club', []);
  });

  it('follows the page when it names another group', async () => {
    const element = askOn(await start(admin, ['Family', 'Book club']));
    await expect.poll(() => chatIn(element)?.conversation).toBe('mls:Book club');
    element.group = 'Family';
    await expect.poll(() => chatIn(element)?.conversation).toBe('mls:Family');
  });

  it('isn’t another group with its name, whose admin the page doesn’t name', async () => {
    // The asker's own group of that name
    const element = askOn(await start(asker, ['Book club']));
    await has(element, 'Ask to join Book club');
    expect(chatIn(element)).toBeNull();
  });

  it('needs the named admin in it, not only on its list of admins', async () => {
    const group = (members: string[]) => ({
      id: 'mls:x',
      transport: 'mls',
      target: 'x',
      title: 'Book club',
      members,
      admins: [admin.pubkey],
    });
    const chat = await start(asker);
    const list = (members: string[]) => ({
      ...chat,
      list: async () => [{ conversation: group(members) }] as never,
    });
    const find = (members: string[]) => groupOfPage(list(members), [admin.pubkey], 'Book club');
    expect(await find([asker.pubkey])).toBeUndefined();
    expect((await find([asker.pubkey, admin.pubkey]))?.id).toBe('mls:x');
  });
});

describe('what a stranger writes as a request', () => {
  it('is one only with a group’s name; a page only as a web address', () => {
    const of = (data: unknown) =>
      joinRequestOf({
        tags: typedMessage({ type: 'stufftr/join-request', data }, 'x').tags ?? [],
      });
    expect(of(null)).toBeUndefined();
    expect(of({ group: ' ' })).toBeUndefined();
    expect(of({ group: 'a'.repeat(300), page: 'javascript:alert(1)', ready: 'yes' })).toEqual({
      group: 'a'.repeat(100),
      ready: false,
    });
    expect(joinRequestOf({ tags: textMessage('Hi').tags ?? [] })).toBeUndefined();
  });
});
