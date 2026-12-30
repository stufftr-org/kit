// @vitest-environment happy-dom
import { fail, ok } from '@stufftr/core/helpers/result';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CHAT_MESSAGES as m } from '../chatMessages';
import { detailsOf } from '../fixtures/details';
import { ann, ben, me, town } from '../fixtures/town';
import type { Conversation } from '../types';
import type { NostrChat } from './chatElement';
import { showDetails } from './details';
import type { StrChatNew } from './newElement';
import type { StrChatPeople } from './peopleElement';
import './chatElement';
import './newElement';

const [carl, dora] = ['4', '5'].map((c) => c.repeat(64)) as [string, string];

afterEach(() => document.body.replaceChildren());

/** The dialog's part that picks people, in `host` */
async function peopleIn(host: ParentNode) {
  const people = () => host.querySelector<StrChatPeople>('str-chat-people');
  await expect.poll(() => people()?.shadowRoot?.querySelector('str-search-box')).toBeTruthy();
  const root = people()?.shadowRoot as ShadowRoot;
  const pick = (id: string) =>
    root
      .querySelector('str-search-box')
      ?.dispatchEvent(
        new CustomEvent('str-search-pick', { detail: { result: { id, label: id, profile: {} } } })
      );
  return { people, root, pick };
}

/** The details of a group of three with `admins`, in its chat */
async function group(admins: string[]) {
  const conversation: Conversation = {
    id: 'town:group',
    transport: 'town',
    target: 'group',
    members: [me, ann, ben],
    admins,
  };
  const remove = vi.fn(async () => ok(undefined));
  const invite = vi.fn(async (_c: Conversation, person: string) =>
    person === carl ? fail('No keys') : ok(undefined)
  );
  const t = await town({
    capabilities: { invite: true, remove: true },
    session: { remove, invite, reaches: async (all) => all.filter((p) => p !== dora) },
  });
  t.tell().onConversation(conversation);
  const element = Object.assign(document.createElement('str-chat') as NostrChat, {
    chat: t.chat,
    conversation: conversation.id,
  });
  document.body.append(element);
  await expect.poll(() => element._open?.id).toBe(conversation.id);
  const details = (person?: string) =>
    detailsOf(element, () =>
      showDetails(element, {
        panel: person ? 'chat:person' : 'chat:conversation',
        conversation: conversation.id,
        ...(person ? { person } : {}),
      })
    );
  return { ...t, conversation, element, details, remove, invite };
}

describe("a group's people", () => {
  it('an admin removes somebody, after a question that says what it does', async () => {
    const { chat, conversation, details, remove } = await group([me]);
    const person = await details(ann);
    person.click(m.removeFromGroup);
    expect(person.element._asking?.message).toContain("can't read new messages");
    expect(remove).not.toHaveBeenCalled();
    person.answer();
    await expect.poll(() => remove.mock.calls).toEqual([[chat.conversation(conversation.id), ann]]);
  });

  it('nobody else may, nor an admin another admin or themselves', async () => {
    const { chat, conversation, details, remove } = await group([me, ben]);
    for (const person of [ben, me]) {
      expect((await details(person)).labels()).not.toContain(m.removeFromGroup);
      expect((await chat.remove(conversation.id, person)).success).toBe(false);
    }
    const other = await group([ann]);
    expect((await other.details(ben)).labels()).not.toContain(m.removeFromGroup);
    expect((await other.chat.remove(conversation.id, ben)).success).toBe(false);
    expect(remove).not.toHaveBeenCalled();
    expect(other.remove).not.toHaveBeenCalled();
  });

  it('several are added at once; who has no app for it yet is marked and left out', async () => {
    const { details, invite } = await group([me]);
    const panel = await details();
    panel.click(m.addPerson);
    const { people, root, pick } = await peopleIn(panel.root);
    const button = panel.root.querySelector('.form button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    pick(dora);
    await expect.poll(() => root.querySelector('str-removable-chip')?.value).toBe(m.notYet);
    expect(root.textContent).toContain(m.notYetHint);
    expect(button.disabled).toBe(true);
    const erin = '6'.repeat(64);
    pick(carl);
    pick(erin);
    await expect.poll(() => button.disabled).toBe(false);
    panel.root.querySelector('.form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    // Carl's keys don't work: Erin is added all the same, and the panel says who wasn't
    await expect.poll(() => invite.mock.calls.map((c) => c[1])).toEqual([carl, erin]);
    await expect
      .poll(() => panel.root.querySelector('[role=alert]')?.textContent)
      .toContain('No keys');
    expect(people()).toBeNull();
  });

  it('are picked the same way in a new chat, nobody marked', async () => {
    const { chat } = await group([me]);
    const element = Object.assign(document.createElement('str-chat-new') as StrChatNew, { chat });
    document.body.append(element);
    await element.updateComplete;
    element.show({ id: ann, label: 'Ann' });
    const { root, pick } = await peopleIn(element.shadowRoot as ShadowRoot);
    pick(dora);
    await expect.poll(() => root.querySelectorAll('str-removable-chip').length).toBe(2);
    expect(element._members).toEqual([ann, dora]);
    // A message arrives meanwhile
    element.requestUpdate();
    await element.updateComplete;
    await new Promise((resolve) => setTimeout(resolve));
    expect(root.querySelectorAll('str-removable-chip')).toHaveLength(2);
    expect(root.textContent).not.toContain(m.notYetHint);
    root.querySelector('str-removable-chip')?.dispatchEvent(new Event('str-remove'));
    expect(element._members).toEqual([dora]);
  });

  it('says that the user is no longer in the chat, not in a community', async () => {
    const { conversation, element, tell } = await group([ann]);
    tell().onConversation({ id: conversation.id, closed: 'removed' });
    await expect
      .poll(() => element.shadowRoot?.querySelector('.notice[role=status]')?.textContent)
      .toContain(m.noLongerInChat);
  });
});
