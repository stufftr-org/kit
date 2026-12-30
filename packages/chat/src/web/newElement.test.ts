// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { town } from '../fixtures/town';
import type { StrChatNew } from './newElement';
import './newElement';

const LINK = 'https://app.example/invite/naddr1abc#secret';

async function menu() {
  const t = await town();
  const element = document.createElement('str-chat-new') as StrChatNew;
  Object.assign(element, { noButton: true, chat: t.chat });
  const selected = vi.fn();
  element.addEventListener('chat-select', (e) => selected((e as CustomEvent).detail));
  document.body.append(element);
  await element.updateComplete;
  const preview = () => element.shadowRoot?.querySelector('str-community-preview');
  return { ...t, element, selected, preview };
}

afterEach(() => document.body.replaceChildren());

describe('an invite link an app was opened with', () => {
  it('shows where it leads, and joins only on the press', async () => {
    const { element, preview, joined, selected } = await menu();
    element.openLink(LINK);
    await expect.poll(() => preview()?.community?.title).toBe('Village');
    expect(joined).toEqual([]);

    preview()?.dispatchEvent(new CustomEvent('str-join'));
    await expect.poll(() => selected.mock.calls.length).toBe(1);
    expect(joined).toEqual([LINK]);
    await expect.poll(preview).toBeFalsy();
  });

  it('opens the community when the user is in it', async () => {
    const { element, joined, selected } = await menu();
    element.openLink(`${LINK}known`);
    await expect.poll(() => selected.mock.calls.length).toBe(1);
    expect(joined).toEqual([]);
  });

  it('takes it from the address with `invites`, and says to sign in first', async () => {
    const t = await town();
    history.replaceState(null, '', '/app?a=1#invite=%2Finvite%2Fnaddr1abc%23secret');
    const element = document.createElement('str-chat-new') as StrChatNew;
    Object.assign(element, { noButton: true, invites: true });
    document.body.append(element);
    expect(location.href).not.toContain('secret');
    expect(location.search).toBe('?a=1');
    await expect.poll(() => element.shadowRoot?.textContent).toContain('Sign in');

    element.chat = t.chat;
    const preview = () => element.shadowRoot?.querySelector('str-community-preview');
    await expect.poll(() => preview()?.community?.title).toBe('Village');
    preview()?.dispatchEvent(new CustomEvent('str-join'));
    await expect.poll(() => t.joined).toEqual([`${location.origin}/invite/naddr1abc#secret`]);
  });
});
