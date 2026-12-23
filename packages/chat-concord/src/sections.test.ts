// @vitest-environment happy-dom
import type { ChatMessage, PanelContext, PanelRow } from '@stufftr/chat';
import { sectionsOf } from '@stufftr/chat';
import { ok } from '@stufftr/core/helpers/result';
import { getAction } from '@stufftr/plugins/actions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addManager, type CommunityInvite, type CommunityManager } from './managers';
import { registerConcordSections } from './sections';
import type { StrConcordInvites } from './web/invites';
import type { StrConcordManage } from './web/manage';
import './web/invites';
import './web/manage';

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
    addChannel: vi.fn<CommunityManager['addChannel']>(async () => ok('concord:bakers:flour')),
    mayRemove: vi.fn(() => rights.channels),
    remove: vi.fn<CommunityManager['remove']>(async () => ok(undefined)),
    deleteChannel: vi.fn<CommunityManager['deleteChannel']>(async () => ok(undefined)),
  };
  stops.push(addManager(ME, own as unknown as CommunityManager));
  return own;
};

const show = async <T extends HTMLElement>(tag: string): Promise<T & { root: ShadowRoot }> => {
  const element = Object.assign(document.createElement(tag), { context }) as unknown as T;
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
    expect(shown()).toEqual(['concord-invites', 'concord-manage', 'concord-delete-channel']);
    const { conversation } = context;
    const other = { ...context, conversation: { ...conversation, transport: 'town' } };
    expect(shown(other)).toEqual([]);
    const gone = { ...context, conversation: { ...conversation, closed: 'deleted' as const } };
    expect(shown(gone)).not.toContain('concord-delete-channel');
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

  it('changes only what the user changed', async () => {
    const { edit } = manager();
    const { root } = await show<StrConcordManage>('str-concord-manage');
    press(root, 'Edit name and description');
    const form = (await find(root, 'form')) as HTMLFormElement;
    (form.querySelector('[name=title]') as HTMLInputElement).value = 'Millers';
    form.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await expect.poll(() => edit.mock.calls).toEqual([['bakers', { title: 'Millers' }]]);
  });

  it('says why it did not work', async () => {
    const { addChannel } = manager();
    addChannel.mockResolvedValue({ success: false, error: new Error('Your role is gone') });
    const { root } = await show<StrConcordManage>('str-concord-manage');
    press(root, 'New channel');
    submit(await find(root, 'str-prompt-dialog'), 'flour');
    const alert = await find(root, '[role=alert]');
    expect(alert.textContent).toContain('Your role is gone');
  });
});
