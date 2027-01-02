// @vitest-environment happy-dom

import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ann, me, town } from '../fixtures/town';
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

describe('a link to a person an app was opened with (#1080)', () => {
  async function opened(hash: string) {
    const t = await town();
    history.replaceState(null, '', `/app?a=1#chat=${hash}`);
    const element = document.createElement('str-chat-new') as StrChatNew;
    Object.assign(element, { noButton: true, invites: true });
    const selected = vi.fn();
    element.addEventListener('chat-select', (e) => selected((e as CustomEvent).detail.id));
    document.body.append(element);
    const find = <T extends Element>(name: string) => element.shadowRoot?.querySelector<T>(name);
    return { ...t, element, selected, find };
  }

  it('shows who it is while signed out, then "New chat" with them picked', async () => {
    const { element, chat, selected, find } = await opened(encodeNpub(ann) ?? '');
    expect(location.href).toMatch(/\/app\?a=1$/);
    await expect
      .poll(() => find<Element & { pubkey: string }>('str-chat-person')?.pubkey)
      .toBe(ann);

    element.chat = chat;
    await expect
      .poll(() => find<Element & { picked: { id: string }[] }>('str-chat-people')?.picked[0]?.id)
      .toBe(ann);
    expect(find('str-chat-person')).toBeFalsy();
    expect(selected).not.toHaveBeenCalled();
  });

  it('opens the chat with them that is there already', async () => {
    const { element, chat, selected, find } = await opened(ann);
    const known = {
      conversation: { id: 'town:ann', transport: 'town', target: 'ann', members: [me, ann] },
      level: 'basic',
    };
    vi.spyOn(chat, 'list').mockResolvedValue([known] as never);
    element.chat = chat;
    await expect.poll(() => selected.mock.calls).toEqual([['town:ann']]);
    expect(find('str-dialog')).toBeFalsy();
  });

  it("leaves a chat's own id in the address, for the app", async () => {
    const { element, chat, find } = await opened('nip28%3Aabc');
    element.chat = chat;
    await element.updateComplete;
    expect(location.hash).toBe('#chat=nip28%3Aabc');
    expect(find('str-dialog')).toBeFalsy();
  });
});

it('says that it is starting a chat, while its dialog is hidden', async () => {
  const { element } = await menu();
  let done = (): void => undefined;
  const bar = () => element.shadowRoot?.querySelector('str-snackbar');
  const run = element._startWith(
    () =>
      new Promise((resolve) => {
        done = resolve;
      })
  );
  await element.updateComplete;
  expect(bar()?.open).toBe(true);
  expect(bar()?.message).toContain('Starting');
  done();
  await run;
  await element.updateComplete;
  expect(bar()?.open).toBe(false);
});
