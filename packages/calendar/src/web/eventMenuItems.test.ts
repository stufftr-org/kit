// @vitest-environment happy-dom
import type { NostrTag } from '@stufftr/core/nostr/event';
import { getAction, type MenuAction, registerAction } from '@stufftr/plugins/actions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './eventMenuItems';

const { downloadEventIcs } = vi.hoisted(() => ({ downloadEventIcs: vi.fn(async () => true) }));
vi.mock('../browser/downloadIcs', () => ({ downloadEventIcs }));

const event = {
  kind: 31922,
  pubkey: 'a'.repeat(64),
  created_at: 1,
  content: '',
  tags: [['d', 'x']] as NostrTag[],
};
const address = `31922:${event.pubkey}:x`;
const enhance = getAction('event-enhance') as MenuAction;
const ics = getAction('event-ics') as MenuAction;

/** A menu on a card (or another element) */
const menuOn = (tag: string, card: object = {}): Element => {
  const host = Object.assign(document.createElement(tag), card);
  const menu = document.createElement('str-post-menu');
  host.attachShadow({ mode: 'open' }).append(menu);
  document.body.append(host);
  return menu;
};

afterEach(() => document.body.replaceChildren());

describe("a calendar event's menu items (#1006)", () => {
  it('opens AI fill in the editor of an editable card, in an app with AI fill (#509)', async () => {
    const openEditor = vi.fn(async () => true);
    const card = { editable: true, openEditor };
    const menu = menuOn('str-post-card', card);
    expect(enhance.offered?.({ event, menu })).toBe(false);
    const unregister = registerAction({ id: 'ai-fill', place: 'composer-menu' });
    const fixed = menuOn('str-post-card', { ...card, editable: false });
    expect(enhance.offered?.({ event, menu: fixed })).toBe(false);
    expect(enhance.offered?.({ event, menu: menuOn('str-other', card) })).toBe(false);
    expect(enhance.offered?.({ event: { ...event, kind: 1 }, menu })).toBe(false);
    expect(enhance.offered?.({ event, menu })).toBe(true);
    await enhance.run({ event, menu });
    expect(openEditor).toHaveBeenCalledWith('ai-fill', { improve: true });
    unregister();
  });

  it('saves the event as a file, and says when no relay has it', async () => {
    const menu = menuOn('str-post-card');
    expect(ics.offered?.({ event: { ...event, kind: 1 }, menu })).toBe(false);
    expect(ics.offered?.({ event, menu })).toBe(true);
    await ics.run({ event, menu });
    expect(downloadEventIcs).toHaveBeenCalledWith(address);
    downloadEventIcs.mockResolvedValueOnce(false);
    await expect(ics.run({ event, menu })).rejects.toThrow('not found');
  });
});
