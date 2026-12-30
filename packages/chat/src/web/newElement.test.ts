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
});
