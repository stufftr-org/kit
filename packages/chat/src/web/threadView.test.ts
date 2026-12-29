// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { detailsOf } from '../fixtures/details';
import { ann, ben, me, town } from '../fixtures/town';
import { timeline } from '../timeline';
import type { NostrChat } from './chatElement';
import './chatElement';

async function open() {
  const t = await town();
  const element = document.createElement('str-chat') as NostrChat;
  element.chat = t.chat;
  element.conversation = t.channels.general.id;
  document.body.append(element);
  await expect.poll(() => element._open?.id).toBe(t.channels.general.id);
  const root = element.shadowRoot as ShadowRoot;
  const texts = () =>
    [...root.querySelectorAll('.row')].map((row) => (row as HTMLElement).dataset.id);
  const click = (selector: string, label?: string) => {
    const found = [...root.querySelectorAll<HTMLElement>(selector)].find(
      (e) => !label || e.textContent?.trim() === label
    );
    if (!found) throw new Error(`No ${label ?? selector}`);
    found.click();
    return element.updateComplete;
  };
  return { ...t, element, root, ids: texts, click };
}

afterEach(() => document.body.replaceChildren());

describe('a thread in <str-chat>', () => {
  it('opens from its badge, takes replies, and leads back', async () => {
    const { element, root, says, replies, ids, click, sent, chat, channels } = await open();
    const lunch = says(ann, 'Lunch?');
    const hi = says(ben, 'Hi');
    const yes = replies(ben, lunch, 'Yes');
    await element.updateComplete;
    expect(ids()).toEqual([lunch.id, hi.id]);
    expect(root.querySelectorAll('.replies')).toHaveLength(1);
    const opened = vi.fn();
    element.addEventListener('chat-thread', (e) => opened((e as CustomEvent).detail));

    const bound = vi.fn();
    element.addEventListener('str-chat-open', (e) => bound((e as CustomEvent).detail));

    await click('.replies');
    const { id } = channels.general;
    expect(bound).toHaveBeenLastCalledWith({ conversation: `${id} ${lunch.id}` });
    expect(opened).toHaveBeenLastCalledWith(lunch.id);
    expect(ids()).toEqual([lunch.id, yes.id]);
    // One level only: no thread in a thread
    expect(root.querySelector('.replies')).toBeNull();
    expect(root.textContent).not.toContain('Reply in thread');

    const input = root.querySelector('str-chat-input') as HTMLElement;
    input.dispatchEvent(new CustomEvent('chat-send', { detail: { text: 'Where?' } }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ kind: 1111, content: 'Where?' });

    await click('.header .str-icon-button');
    expect(opened).toHaveBeenLastCalledWith('');
    expect(ids()).toEqual([lunch.id, hi.id]);
    expect(timeline(chat.messages(channels.general.id), me)[0]?.replies).toBe(2);
  });

  it('closes when its chat is left in a menu beside it', async () => {
    const { element, channels } = await open();
    const bound = vi.fn();
    element.addEventListener('str-chat-open', (e) => bound((e as CustomEvent).detail));
    const leave = (id: string) =>
      document.dispatchEvent(new CustomEvent('chat-left', { detail: { id } }));
    leave('nip17:other');
    expect(bound).not.toHaveBeenCalled();
    leave(channels.general.id);
    expect(bound).toHaveBeenLastCalledWith({ conversation: '' });
    expect(element._open).toBeUndefined();
  });

  it('starts from the message menu, and is joined and left with its own', async () => {
    const { element, root, says, click, chat, channels } = await open();
    const lunch = says(ann, 'Lunch?');
    await element.updateComplete;
    await click('.str-menu-item', 'Reply in thread');
    expect(element.thread).toBe(lunch.id);
    const choice = async () => (await chat.settings(channels.general.id)).threads?.[lunch.id];
    await click('.header .str-menu-item', 'Join thread');
    await expect.poll(async () => (await choice())?.joined).toBe(true);
    await expect.poll(() => root.textContent).toContain('Leave thread');
    await click('.header .str-menu-item', 'Mute');
    await expect.poll(async () => (await choice())?.muted).toBe(true);
    expect(root.querySelector('.header .about')?.textContent).toContain('🔕');
    const details = await detailsOf(element, () => click('.header .str-menu-item', 'Details'));
    expect(details.heading()).toBe('Message');
    await click('.header .str-menu-item', 'Leave thread');
    await expect.poll(async () => (await choice())?.joined).toBe(false);
  });

  it('keeps a draft of its own', async () => {
    const { element, says, chat, channels } = await open();
    const lunch = says(ann, 'Lunch?');
    element._setDraft('For all');
    element.thread = lunch.id;
    await element.updateComplete;
    expect(element._text).toBe('');
    element._setDraft('For the thread');
    element.thread = undefined;
    await element.updateComplete;
    await expect.poll(() => element._text).toBe('For all');
    const settings = await chat.settings(channels.general.id);
    expect(settings).toMatchObject({
      draft: 'For all',
      threads: { [lunch.id]: { draft: 'For the thread' } },
    });
  });

  it('shows the channel while its first message is not here', async () => {
    const { element, says, ids } = await open();
    const hi = says(ben, 'Hi');
    element.thread = 'f'.repeat(64);
    await element.updateComplete;
    expect(ids()).toEqual([hi.id]);
  });

  it('finds a reply from the search: in its thread', async () => {
    const { element, says, replies, ids } = await open();
    const lunch = says(ann, 'Lunch?');
    const yes = replies(ben, lunch, 'Yes');
    const view = document.createElement('div');
    element._showPanel('Search', view);
    view.dispatchEvent(new CustomEvent('chat-jump', { detail: yes.id }));
    await element.updateComplete;
    expect(element.thread).toBe(lunch.id);
    expect(ids()).toEqual([lunch.id, yes.id]);
  });
});

describe('in <str-chat>', () => {
  it('a message a moderator took away shows the reason, and itself after Show', async () => {
    const { element, root, says, replies, tell, channels, click } = await open();
    const rude = says(ben, 'Rude words');
    says(ann, 'What did you say?');
    replies(ann, rude, 'Stop');
    tell().onHidden(channels.general.id, 'moderator', (m) => m.id === rude.id);
    await element.updateComplete;
    expect(root.textContent).toContain('Removed by a moderator');
    expect(root.textContent).not.toContain('Rude words');
    await click('.gone button', 'Show');
    expect(root.textContent).toContain('Rude words');
    expect(root.querySelector('.gone')).toBeNull();
  });

  it('a community the user was removed from can be read and deleted, not written in', async () => {
    const { element, root, says, tell, channels, chat, click } = await open();
    says(ann, 'Hello');
    for (const c of Object.values(channels)) tell().onConversation({ ...c, closed: 'removed' });
    await element.updateComplete;
    expect(root.textContent).toContain('Hello');
    expect(root.textContent).toContain("You're no longer in this community");
    expect(root.querySelector('str-chat-input')).toBeNull();
    expect(root.textContent).not.toContain('Reply in thread');
    const details = await detailsOf(element, () => click('.header .str-menu-item', 'Details'));
    details.click('Delete from this device');
    expect(await chat.list()).toHaveLength(2);
    details.answer();
    await expect.poll(async () => (await chat.list()).length).toBe(0);
  });

  it('a deleted channel says so, and its deletion asks for this channel only', async () => {
    const { element, root, tell, channels, click } = await open();
    tell().onConversation({ ...channels.general, closed: 'deleted' });
    await element.updateComplete;
    expect(root.textContent).toContain('This channel was deleted');
    expect(root.querySelector('str-chat-input')).toBeNull();
    const details = await detailsOf(element, () => click('.header .str-menu-item', 'Details'));
    details.click('Delete from this device');
    expect(details.element._asking?.message).toContain('this channel');
  });

  it("shows a forum post's title above its text", async () => {
    const { element, root, arrives } = await open();
    const post = { kind: 9, content: 'Rye or wheat?', tags: [['subject', 'Which <b>flour</b>']] };
    arrives(ann, post);
    await element.updateComplete;
    expect(root.querySelector('.bubble .heading')?.textContent).toBe('Which <b>flour</b>');
    expect(root.querySelector('.bubble')?.textContent).toContain('Rye or wheat?');
  });
});
