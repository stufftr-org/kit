// @vitest-environment happy-dom
import { fail, ok } from '@stufftr/core/helpers/result';
import { afterEach, describe, expect, it } from 'vitest';
import { ann, me, town } from '../fixtures/town';
import type { MuteList } from '../muteList';
import './personDetails';

afterEach(() => document.body.replaceChildren());

async function detailsOf(pubkey: string, muteList: MuteList) {
  const { chat } = await town({ muteList });
  const element = Object.assign(document.createElement('str-chat-person'), { chat, pubkey });
  document.body.append(element);
  await element.updateComplete;
  const button = (label: RegExp) =>
    [...(element.shadowRoot?.querySelectorAll('button') ?? [])].find((b) =>
      label.test(b.textContent?.trim() ?? '')
    );
  return { chat, button, text: () => element.shadowRoot?.textContent ?? '' };
}

describe('a person’s details', () => {
  it('blocks and unblocks them', async () => {
    const { chat, button, text } = await detailsOf(ann, {
      read: async () => undefined,
      change: async (person, isMuted, since) =>
        ok({ people: isMuted ? [person] : [], at: since + 1, isWhole: true }),
    });
    button(/^Block /)?.click();
    await expect.poll(() => button(/^Unblock$/)).toBeTruthy();
    expect(chat.isBlocked(ann)).toBe(true);
    expect(text()).toContain('You blocked them');
    await expect.poll(() => button(/^Unblock$/)?.disabled).toBe(false);
    button(/^Unblock$/)?.click();
    await expect.poll(() => button(/^Block /)).toBeTruthy();
    expect(chat.isBlocked(ann)).toBe(false);
  });

  it('have Follow, and none for the user', async () => {
    const muteList: MuteList = { read: async () => undefined, change: async () => fail('no') };
    const follow = () =>
      document.querySelector('str-chat-person')?.shadowRoot?.querySelector('str-follow');
    await detailsOf(ann, muteList);
    expect(follow()?.person).toBe(ann);
    document.body.replaceChildren();
    await detailsOf(me, muteList);
    expect(follow()).toBeNull();
  });

  it('say why it didn’t work, and have no Block for the user', async () => {
    const muteList: MuteList = {
      read: async () => undefined,
      change: async () => fail('Relays are away'),
    };
    const { button, text } = await detailsOf(ann, muteList);
    button(/^Block /)?.click();
    await expect.poll(text).toContain('Relays are away');
    expect(button(/^Block /)).toBeTruthy();
    expect((await detailsOf(me, muteList)).button(/Block/)).toBeUndefined();
  });
});
