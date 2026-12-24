// @vitest-environment happy-dom
import type { ChatMessage, PanelContext, PanelRow } from '@stufftr/chat';
import { sectionsOf } from '@stufftr/chat';
import { ok } from '@stufftr/core/helpers/result';
import { getAction } from '@stufftr/plugins/actions';
import type { StrPromptDialog } from '@stufftr/ui/web/prompt-dialog';
import type { StrTickList } from '@stufftr/ui/web/tick-list';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addManager,
  type CommunityInvite,
  type CommunityManager,
  type CommunityPerson,
} from './managers';
import { registerConcordSections } from './sections';
import type { StrConcordInvites } from './web/invites';
import type { StrConcordManage } from './web/manage';
import type { StrConcordPerson } from './web/person';
import './web/invites';
import './web/manage';
import './web/bans';
import './web/access';
import './web/channel';
import './web/person';

const ME = 'a'.repeat(64);
const URL = 'https://chat.example.com/invite/naddr1#secret';
const context = {
  chat: { pubkey: ME },
  conversation: {
    id: 'concord:bakers:general',
    transport: 'concord',
    target: 'bakers:general',
    community: { id: 'bakers', title: 'Bakers' },
  },
} as unknown as PanelContext & { message?: ChatMessage };

const ANN = 'b'.repeat(64);
const NOBODY: CommunityPerson = {
  isBanned: false,
  mayRemove: false,
  mayBan: false,
  endingBans: [],
  roles: [],
};

const stops: Array<() => void> = [];
afterEach(() => {
  document.body.replaceChildren();
  for (const stop of stops.splice(0)) stop();
});

/** A manager that keeps what it is told, for a user with these rights */
const manager = (rights = { invite: true, edit: true, channels: true }) => {
  const invites: CommunityInvite[] = [];
  const own = {
    rights: vi.fn(() => rights),
    about: () => ({ title: 'Bakers', about: 'Bread' }),
    invites: () => invites,
    invite: vi.fn(async (_: string, label?: string) => {
      const invite = { id: 'one', url: URL, createdAt: 0, ...(label ? { label } : {}) };
      invites.push(invite);
      return ok(invite);
    }),
    withdraw: vi.fn(async () => {
      invites.pop();
      return ok(undefined);
    }),
    edit: vi.fn<CommunityManager['edit']>(async () => ok(undefined)),
    setPicture: vi.fn<CommunityManager['setPicture']>(async () => ok(undefined)),
    editChannel: vi.fn<CommunityManager['editChannel']>(async () => ok(undefined)),
    hasNewRoles: vi.fn(() => true),
    access: vi.fn<CommunityManager['access']>(() => undefined),
    setAccess: vi.fn<CommunityManager['setAccess']>(async () => ok(undefined)),
    addChannel: vi.fn<CommunityManager['addChannel']>(async () => ok('concord:bakers:flour')),
    mayRemove: vi.fn(() => rights.channels),
    remove: vi.fn<CommunityManager['remove']>(async () => ok(undefined)),
    deleteChannel: vi.fn<CommunityManager['deleteChannel']>(async () => ok(undefined)),
    person: vi.fn<CommunityManager['person']>(() => NOBODY),
    banned: vi.fn<CommunityManager['banned']>(() => []),
    hasPublicLink: vi.fn(() => false),
    setRole: vi.fn<CommunityManager['setRole']>(async () => ok(undefined)),
    kick: vi.fn<CommunityManager['kick']>(async () => ok(undefined)),
    ban: vi.fn<CommunityManager['ban']>(async () => ok(undefined)),
    unban: vi.fn<CommunityManager['unban']>(async () => ok(undefined)),
  };
  stops.push(addManager(ME, own as unknown as CommunityManager));
  return own;
};

const show = async <T extends HTMLElement>(
  tag: string,
  at: Partial<PanelContext> = {}
): Promise<T & { root: ShadowRoot }> => {
  const element = Object.assign(document.createElement(tag), {
    context: { ...context, ...at },
  }) as unknown as T;
  document.body.append(element);
  await (element as unknown as { updateComplete: Promise<unknown> }).updateComplete;
  return Object.assign(element, { root: element.shadowRoot as ShadowRoot });
};
const press = (root: ShadowRoot, label: string) => {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  if (!found) throw new Error(`No ${label}`);
  found.click();
};
const find = async (root: ShadowRoot, selector: string): Promise<HTMLElement> => {
  await expect.poll(() => root.querySelector(selector)).toBeTruthy();
  return root.querySelector(selector) as HTMLElement;
};
const submit = (element: HTMLElement, value: string) =>
  element.dispatchEvent(new CustomEvent('str-submit', { detail: { value } }));

describe("Concord's sections in the details", () => {
  it('show what the user may do, only in its own communities', () => {
    registerConcordSections();
    const shown = (at = context) =>
      (['chat:community', 'chat:conversation'] as const).flatMap((p) =>
        sectionsOf(p, at).map((s) => s.id)
      );
    expect(shown()).toEqual([]);
    const rights = { invite: false, edit: false, channels: false };
    manager(rights);
    expect(shown()).toEqual([]);
    rights.invite = true;
    expect(shown()).toEqual(['concord-invites']);
    rights.channels = true;
    expect(shown()).toEqual([
      'concord-invites',
      'concord-manage',
      'concord-channel',
      'concord-delete-channel',
    ]);
    const { conversation } = context;
    const other = { ...context, conversation: { ...conversation, transport: 'town' } };
    expect(shown(other)).toEqual([]);
    const gone = { ...context, conversation: { ...conversation, closed: 'deleted' as const } };
    expect(shown(gone)).not.toContain('concord-delete-channel');
  });

  it('lets who may not invite anymore withdraw their links, but make none', async () => {
    registerConcordSections();
    const { invite, withdraw } = manager({ invite: false, edit: false, channels: false });
    const ids = () => sectionsOf('chat:community', context).map((s) => s.id);
    expect(ids()).toEqual([]);
    await invite('bakers');
    expect(ids()).toEqual(['concord-invites']);
    const { root } = await show<StrConcordInvites>('str-concord-invites');
    expect(() => press(root, 'New invite link')).toThrow('No New invite link');
    press(root, 'Withdraw');
    (await find(root, 'str-confirm-dialog')).dispatchEvent(new CustomEvent('str-confirm'));
    await expect.poll(() => withdraw.mock.calls).toEqual([['one']]);
  });

  it('deletes the channel, not the community', async () => {
    registerConcordSections();
    const { deleteChannel } = manager();
    const row = getAction('concord-delete-channel') as PanelRow;
    expect(row.confirm).toBeTruthy();
    await row.run(context);
    expect(deleteChannel).toHaveBeenCalledWith('bakers', 'general');
  });

  it('removes a message, if it is still there', async () => {
    registerConcordSections();
    const { remove, mayRemove } = manager();
    const message = { id: 'm', pubkey: 'b'.repeat(64) } as ChatMessage;
    const ids = (m: ChatMessage) =>
      sectionsOf('chat:message', { ...context, message: m }).map((s) => s.id);
    expect(ids(message)).toEqual(['concord-remove-message']);
    expect(mayRemove).toHaveBeenCalledWith('bakers', 'general', message.pubkey);
    expect(ids({ ...message, hidden: 'moderator' })).toEqual([]);
    await (getAction('concord-remove-message') as PanelRow).run({ ...context, message });
    expect(remove).toHaveBeenCalledWith('bakers', 'general', message);
  });

  it('makes a link, copies and withdraws it, and never writes it out', async () => {
    const { invite, withdraw } = manager();
    const { root } = await show<StrConcordInvites>('str-concord-invites');
    press(root, 'New invite link');
    submit(await find(root, 'str-prompt-dialog'), ' Friends ');
    const copy = (await find(root, 'str-copy')) as HTMLElement & { text: string };
    expect(invite).toHaveBeenCalledWith('bakers', 'Friends');
    expect(copy.text).toBe(URL);
    expect(root.innerHTML).not.toContain('secret');

    press(root, 'Withdraw');
    const asked = await find(root, 'str-confirm-dialog');
    expect(withdraw).not.toHaveBeenCalled();
    asked.dispatchEvent(new CustomEvent('str-confirm'));
    await expect.poll(() => root.querySelector('str-copy')).toBeNull();
    expect(withdraw).toHaveBeenCalledWith('one');
  });

  it("changes a channel's name, and takes its topic away", async () => {
    const { editChannel } = manager();
    const conversation = { ...context.conversation, title: 'general', about: 'Bread' };
    const { root } = await show('str-concord-channel', { conversation });
    press(root, 'Edit channel');
    const form = (await find(root, 'form')) as HTMLFormElement;
    (form.querySelector('[name=about]') as HTMLTextAreaElement).value = '';
    form.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await expect.poll(() => editChannel.mock.calls).toEqual([['bakers', 'general', { about: '' }]]);
  });

  it('takes the picture away', async () => {
    const { edit, setPicture } = manager();
    const community = { id: 'bakers', picture: 'data:image/webp;base64,AA' };
    const { root } = await show('str-concord-manage', {
      conversation: { ...context.conversation, community },
    });
    press(root, 'Edit community');
    await find(root, 'form img');
    press(root, 'Remove picture');
    await expect.poll(() => root.querySelector('form img')).toBeNull();
    const form = root.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await expect.poll(() => setPicture.mock.calls).toEqual([['bakers', undefined]]);
    expect(edit).not.toHaveBeenCalled();
  });

  it('changes only what the user changed', async () => {
    const { edit } = manager();
    const { root } = await show<StrConcordManage>('str-concord-manage');
    press(root, 'Edit community');
    const form = (await find(root, 'form')) as HTMLFormElement;
    (form.querySelector('[name=title]') as HTMLInputElement).value = 'Millers';
    form.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await expect.poll(() => edit.mock.calls).toEqual([['bakers', { title: 'Millers' }]]);
  });

  it('shows moderation only to who may do something about the person', () => {
    registerConcordSections();
    const { person, banned } = manager({ invite: false, edit: false, channels: false });
    const message = { id: 'm', pubkey: ANN } as ChatMessage;
    const shown = () => [
      ...sectionsOf('chat:community', context).map((s) => s.id),
      ...sectionsOf('chat:person', { ...context, person: ANN }).map((s) => s.id),
      ...sectionsOf('chat:message', { ...context, message }).map((s) => s.id),
    ];
    banned.mockReturnValue([ANN]);
    expect(shown()).toEqual([]);
    person.mockReturnValue({ ...NOBODY, isBanned: true, mayBan: true });
    expect(shown()).toEqual(['concord-bans', 'concord-person', 'concord-author']);
    expect(person).toHaveBeenLastCalledWith('bakers', ANN);
  });

  it('bans with new keys by default, unless a public link lets anyone in', async () => {
    const { ban, person, hasPublicLink } = manager();
    person.mockReturnValue({ ...NOBODY, mayBan: true });
    const { root } = await show<StrConcordPerson>('str-concord-person', { person: ANN });
    const keys = async () =>
      (await find(root, 'str-confirm-dialog str-tick-list')) as HTMLElement & {
        items: Array<{ checked: boolean }>;
      };
    press(root, 'Ban');
    expect((await keys()).items[0]?.checked).toBe(true);
    expect(ban).not.toHaveBeenCalled();
    (await find(root, 'str-confirm-dialog')).dispatchEvent(new CustomEvent('str-cancel'));
    await expect.poll(() => root.querySelector('str-confirm-dialog')).toBeNull();

    hasPublicLink.mockReturnValue(true);
    press(root, 'Ban');
    expect((await keys()).items[0]?.checked).toBe(false);
    (await keys()).dispatchEvent(
      new CustomEvent('change', { detail: { id: 'keys', checked: true } })
    );
    ban.mockResolvedValueOnce({ success: false, error: new Error('No relay') });
    const dialog = await find(root, 'str-confirm-dialog');
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    // It stays open to try again
    expect((await find(root, 'str-confirm-dialog [role=alert]')).textContent).toContain('No relay');
    dialog.dispatchEvent(new CustomEvent('str-confirm'));
    await expect.poll(() => root.querySelector('str-confirm-dialog')).toBeNull();
    expect(ban.mock.calls).toEqual([
      ['bakers', ANN, { newKeys: true }],
      ['bakers', ANN, { newKeys: true }],
    ]);
  });

  it("offers a message's author only the ban", async () => {
    const { person } = manager();
    person.mockReturnValue({
      isBanned: false,
      mayRemove: true,
      mayBan: true,
      endingBans: [],
      roles: [{ id: 'admin', ready: 'admin', has: false, canChange: true }],
    });
    const message = { id: 'm', pubkey: ANN } as ChatMessage;
    const { root } = await show<StrConcordPerson>('str-concord-person', { message });
    expect([...root.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Ban author',
    ]);
    expect(root.querySelector('str-tick-list')).toBeNull();
  });

  it('gives a role, and shows those of other apps without changing them', async () => {
    const { person, setRole } = manager();
    person.mockReturnValue({
      ...NOBODY,
      roles: [
        { id: 'moderator', ready: 'moderator', has: false, canChange: true },
        { id: 'r1', name: 'Bread judge', has: true, canChange: false },
      ],
    });
    const { root } = await show<StrConcordPerson>('str-concord-person', { person: ANN });
    const list = (await find(root, 'str-tick-list')) as HTMLElement & { items: unknown[] };
    expect(list.items).toMatchObject([
      { label: 'Moderator', checked: false, disabled: false },
      { label: 'Bread judge', checked: true, disabled: true },
    ]);
    list.dispatchEvent(new CustomEvent('change', { detail: { id: 'moderator', checked: true } }));
    await expect
      .poll(() => setRole.mock.calls)
      .toEqual([['bakers', ANN, 'moderator', true, 'Moderator']]);
  });

  it('lifts a ban', async () => {
    const { banned, person, unban } = manager();
    banned.mockReturnValue([ANN]);
    person.mockReturnValue({ ...NOBODY, isBanned: true, mayBan: true });
    const { root } = await show('str-concord-bans', {
      chat: { ...context.chat, nicknames: () => ({ [ANN]: 'Ann' }) },
    } as unknown as Partial<PanelContext>);
    expect(root.querySelector('li')?.textContent).toContain('Ann');
    press(root, 'Lift the ban');
    await expect.poll(() => unban.mock.calls).toEqual([['bakers', ANN]]);
  });

  it("asks before a role is taken that ends bans the user can't make", async () => {
    const { person, setRole } = manager();
    const roles = [{ id: 'admin', ready: 'admin' as const, has: true, canChange: true }];
    person.mockReturnValue({ ...NOBODY, roles, endingBans: ['c'.repeat(64)] });
    const { root } = await show<StrConcordPerson>('str-concord-person', {
      person: ANN,
      chat: { ...context.chat, nicknames: () => ({ ['c'.repeat(64)]: 'Cleo' }) },
    } as unknown as Partial<PanelContext>);
    const list = await find(root, 'str-tick-list');
    list.dispatchEvent(new CustomEvent('change', { detail: { id: 'admin', checked: false } }));
    const asked = (await find(root, 'str-confirm-dialog')) as HTMLElement & { message: string };
    expect(asked.getAttribute('message') ?? asked.message).toContain('Cleo');
    expect(setRole).not.toHaveBeenCalled();
    asked.dispatchEvent(new CustomEvent('str-confirm'));
    await expect.poll(() => setRole.mock.calls).toEqual([['bakers', ANN, 'admin', false, 'Admin']]);
  });

  it('lets the user choose who writes, and changes nothing before it is saved', async () => {
    const { access, setAccess } = manager();
    const ben = 'd'.repeat(64);
    const guest = { kind: 'member' as const, reads: false, writes: false };
    access.mockReturnValue({
      isPrivate: false,
      isRestricted: false,
      mayChange: true,
      guests: [
        { ...guest, id: ANN, canChange: true },
        { ...guest, id: ben, canChange: false },
      ],
    });
    const { root } = await show('str-concord-access', {
      chat: { ...context.chat, nicknames: () => ({ [ANN]: 'Ann', [ben]: 'Ben' }) },
    } as unknown as Partial<PanelContext>);
    press(root, 'Change');
    await find(root, 'str-choice-list');
    root
      .querySelectorAll('str-choice-list')[1]
      ?.dispatchEvent(new CustomEvent('change', { detail: 'some' }));
    await find(root, 'str-tick-list');
    const people = [...root.querySelectorAll('str-tick-list')].at(-1) as StrTickList;
    expect(people.items).toMatchObject([
      { label: 'Ann', checked: false, disabled: false },
      { label: 'Ben', checked: false, disabled: true },
    ]);
    people.dispatchEvent(
      new CustomEvent('change', { detail: { id: `member:${ANN}`, checked: true } })
    );
    expect(setAccess).not.toHaveBeenCalled();
    press(root, 'Save');
    await expect.poll(() => setAccess.mock.calls).toHaveLength(1);
    expect(setAccess.mock.calls[0]).toMatchObject([
      'bakers',
      'general',
      { isPrivate: false, isRestricted: true, guests: [{ id: ANN, writes: true }, { id: ben }] },
    ]);
  });

  it('keeps who writes while the user looks at who reads', async () => {
    const { access, setAccess } = manager();
    access.mockReturnValue({
      isPrivate: false,
      isRestricted: true,
      mayChange: true,
      guests: [
        { kind: 'role', id: 'r', name: 'Bakers', reads: false, writes: true, canChange: true },
      ],
    });
    const { root } = await show('str-concord-access');
    const reads = async (detail: 'all' | 'some') =>
      (await find(root, 'str-choice-list')).dispatchEvent(new CustomEvent('change', { detail }));
    press(root, 'Change');
    await reads('some');
    await reads('all');
    press(root, 'Save');
    await expect.poll(() => setAccess.mock.calls).toHaveLength(1);
    expect(setAccess.mock.calls[0]?.[2]).toMatchObject({ isPrivate: false, isRestricted: true });
    // Both at once can't be written in
    await expect.poll(() => root.querySelector('str-dialog')).toBeNull();
    press(root, 'Change');
    await reads('some');
    press(root, 'Save');
    await expect.poll(() => setAccess.mock.calls).toHaveLength(2);
    expect(setAccess.mock.calls[1]?.[2]).toMatchObject({ isPrivate: true, isRestricted: false });
  });

  it("says why there is no such choice on Concord's older roles", async () => {
    registerConcordSections();
    const { hasNewRoles } = manager();
    const ids = () => sectionsOf('chat:conversation', context).map((s) => s.id);
    expect(ids()).not.toContain('concord-access');
    hasNewRoles.mockReturnValue(false);
    expect(ids()).toContain('concord-access');
    const { root } = await show('str-concord-access');
    expect(root.textContent).toContain('older roles');
    expect(root.querySelector('button')).toBeNull();
  });

  it('makes a private channel', async () => {
    const { addChannel } = manager();
    const { root } = await show<StrConcordManage>('str-concord-manage');
    press(root, 'New channel');
    const dialog = (await find(root, 'str-prompt-dialog')) as StrPromptDialog;
    await dialog.updateComplete;
    const input = dialog.shadowRoot?.querySelector('input') as HTMLInputElement;
    input.value = 'mill';
    input.dispatchEvent(new Event('input'));
    (await find(root, 'str-prompt-dialog str-tick-list')).dispatchEvent(
      new CustomEvent('change', { detail: { id: 'private', checked: true } })
    );
    // The hint goes; what was typed stays
    await expect.poll(() => dialog.hint).toBe('');
    await dialog.updateComplete;
    expect(input.value).toBe('mill');
    submit(dialog, input.value);
    await expect
      .poll(() => addChannel.mock.calls)
      .toEqual([['bakers', 'mill', { isPrivate: true }]]);
  });

  it('says why it did not work', async () => {
    const { addChannel } = manager();
    addChannel.mockResolvedValue({ success: false, error: new Error('Your role is gone') });
    const { root } = await show<StrConcordManage>('str-concord-manage');
    press(root, 'New channel');
    submit(await find(root, 'str-prompt-dialog'), 'flour');
    const alert = await find(root, '[role=alert]');
    expect(alert.textContent).toContain('Your role is gone');
    // Also when it throws, and it can be tried again
    addChannel.mockRejectedValue(new Error('Failed to fetch'));
    press(root, 'New channel');
    submit(await find(root, 'str-prompt-dialog'), 'flour');
    await expect
      .poll(() => root.querySelector('[role=alert]')?.textContent)
      .toContain('Failed to fetch');
    expect(root.querySelector('button')?.disabled).toBe(false);
  });
});
