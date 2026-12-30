// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { ann, town } from '../fixtures/town';
import type { RemovedFrom } from '../types';
import './panelElement';
import type { NostrChat } from './chatElement';
import type { StrChatNotices } from './noticesElement';
import './noticesElement';

const textOf = (element: Element | null | undefined) =>
  element?.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const notices = async (removed: RemovedFrom) => {
  const t = await town();
  t.remove(removed);
  const element = document.createElement('str-chat-notices') as StrChatNotices;
  element.chat = t.chat;
  document.body.append(element);
  await expect.poll(() => textOf(element)).toContain('A moderator');
  return element;
};

afterEach(() => document.body.replaceChildren());

describe('when a moderator removed the user from a community', () => {
  it('says so until the user closes it, and whether an invite link lets them in again', async () => {
    const element = await notices({ community: 'town', title: 'Town', isBanned: false });
    expect(textOf(element)).toContain('removed you from Town. It is gone from this device');
    expect(textOf(element)).toContain('A new invite link can let you in again. ');
    element.shadowRoot?.querySelector<HTMLButtonElement>('.top button')?.click();
    await expect.poll(() => textOf(element)).not.toContain('A moderator');
  });

  it('says that a link doesn’t help who was banned, or may not', async () => {
    const banned = await notices({ community: 'town', title: 'Town', isBanned: true });
    expect(textOf(banned)).toContain('banned you from Town');
    expect(textOf(banned)).toContain('An invite link doesn’t let you in again');
    expect(textOf(await notices({ community: 'town' }))).toContain(
      'removed you from a community. It is gone from this device, with its messages. A new invite link can let you in again, unless they banned you.'
    );
  });

  it('takes the open chat away and says why there', async () => {
    const t = await town();
    t.says(ann, 'Bread is ready');
    const element = document.createElement('str-chat') as NostrChat;
    Object.assign(element, { chat: t.chat, conversation: 'town:general' });
    document.body.append(element);
    await expect.poll(() => element._open?.id).toBe('town:general');
    t.remove({ community: 'town', title: 'Town', isBanned: false });
    await expect.poll(() => textOf(element)).toContain('A moderator removed you from Town');
    expect(t.chat.messages('town:general')).toEqual([]);
  });
});
