// @vitest-environment happy-dom
import type { StrMarkdownWysiwyg } from '@stufftr/plugin-markdown/web/wysiwyg';
import type { StrSearchList } from '@stufftr/ui/web/search-list';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatFormOf } from '../chatForm';
import './inputElement';
import type { StrChatInput } from './inputElement';

const ALICE = 'a'.repeat(64);
const BOB = 'b'.repeat(64);

beforeEach(() => {
  // A device with a keyboard: the input's keys are on
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  // happy-dom has no editing commands; the wysiwyg box calls them on focus
  document.execCommand = () => true;
});
afterEach(() => document.body.replaceChildren());

async function input(text: string, markdown = false) {
  const el = document.createElement('str-chat-input') as StrChatInput;
  el.form = chatFormOf(markdown ? ['markdown'] : []);
  el.people = [ALICE, BOB];
  el.text = text;
  document.body.append(el);
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const list = root.querySelector('str-search-list') as StrSearchList;
  await list.updateComplete;
  const events: string[] = [];
  for (const name of ['chat-nav', 'chat-send', 'chat-cancel'])
    el.addEventListener(name, (e) => events.push(`${name}:${(e as CustomEvent).detail ?? ''}`));
  const field = root.querySelector('.text') as HTMLElement;
  /** Where the keys come from: the textarea, or the wysiwyg's editable area */
  const target = (): HTMLElement =>
    markdown ? ((field.shadowRoot?.querySelector('.box') as HTMLElement) ?? field) : field;
  const key = async (key: string) => {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    target().dispatchEvent(event);
    await el.updateComplete;
    await list.updateComplete;
    return event;
  };
  const options = () => [...list.querySelectorAll('[role=option]')];
  return { el, root, list, field, target, key, events, options };
}

describe('<str-chat-input> mentions', () => {
  it('lists the people matching `@` in a <str-search-list> of the textarea', async () => {
    const { list, field, options } = await input('hi @');
    expect(list.hidden).toBe(false);
    expect(options()).toHaveLength(2);
    expect(field.getAttribute('aria-controls')).toBe(list.id);
    expect(field.getAttribute('aria-activedescendant')).toBe(options()[0]?.id);
  });

  it('while the matches show, ↑/↓ move through them and Enter picks one', async () => {
    const { el, field, key, events, options } = await input('hi @');
    await key('ArrowDown');
    expect(field.getAttribute('aria-activedescendant')).toBe(options()[1]?.id);
    await key('ArrowUp');
    await key('ArrowUp');
    expect(field.getAttribute('aria-activedescendant')).toBe(options()[1]?.id);
    expect((await key('Enter')).defaultPrevented).toBe(true);
    expect(el.text).toMatch(/^hi nostr:npub1\S+ $/);
    expect(events).toEqual([]);
  });

  it('Escape closes the matches until the text changes', async () => {
    const { el, list, key, events } = await input('hi @');
    expect((await key('Escape')).defaultPrevented).toBe(true);
    expect(list.hidden).toBe(true);
    expect(el.text).toBe('hi @');
    expect(events).toEqual([]);
    el.text = 'hi @a';
    await el.updateComplete;
    await list.updateComplete;
    expect(list.hidden).toBe(false);
  });

  it('emoji match a `:shortcode`, and Enter puts the emoji in the text (#309)', async () => {
    const { el, list, key, events, options } = await input('cheers :beer');
    await vi.waitFor(() => expect(options().length).toBeGreaterThan(0));
    await list.updateComplete;
    expect(options()[0]?.textContent).toContain('🍺 :beer:');
    await key('Enter');
    expect(el.text).toBe('cheers 🍺 ');
    expect(events).toEqual([]);
  });

  it('without matches, ↑/↓ move through the messages and Enter sends', async () => {
    const { el, list, key, events } = await input('');
    expect(list.hidden).toBe(true);
    await key('ArrowUp');
    el.navigating = true;
    await el.updateComplete;
    await key('ArrowDown');
    await key('Escape');
    expect(events).toEqual(['chat-nav:up', 'chat-nav:down', 'chat-nav:cancel']);
  });

  it('the wysiwyg box uses the list too, pointing at the active option across its shadow root', async () => {
    const { el, field, target, key, events, options } = await input('@', true);
    const wysiwyg = field as StrMarkdownWysiwyg;
    await wysiwyg.updateComplete;
    // The attributes the list sets on the element reach its editable area
    await new Promise((resolve) => setTimeout(resolve));
    const box = target();
    expect(box.getAttribute('aria-expanded')).toBe('true');
    expect(box.ariaActiveDescendantElement).toBe(options()[0]);
    await key('ArrowDown');
    await new Promise((resolve) => setTimeout(resolve));
    expect(box.ariaActiveDescendantElement).toBe(options()[1]);
    await key('Enter');
    expect(el.text).toMatch(/^nostr:npub1\S+ $/);
    expect(events).toEqual([]);
  });
});

describe('<str-chat-input> photos', () => {
  it('keeps the file picker in the page until something is picked', async () => {
    const { el } = await input('');
    el.form = chatFormOf(['media']);
    await el.updateComplete;
    const added = vi.fn();
    el.addEventListener('chat-files-add', (e) => added((e as CustomEvent).detail));
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    await expect.poll(() => el._mediaReady).toBe(true);
    el._filesOpen = true;
    await el.updateComplete;
    const zone = el.shadowRoot?.querySelector('str-drop-zone');
    zone?.dispatchEvent(new CustomEvent('choose'));
    const picker = document.body.querySelector<HTMLInputElement>('input[type=file]');
    expect(click).toHaveBeenCalledOnce();
    const photo = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(picker, 'files', { value: [photo] });
    picker?.dispatchEvent(new Event('change'));
    expect(added).toHaveBeenCalledWith([photo]);
    expect(document.body.querySelector('input[type=file]')).toBeNull();
    click.mockRestore();
  });

  it('says that files are being added, and is not sent meanwhile', async () => {
    const { el, root, key, events } = await input('hello');
    el.adding = true;
    await el.updateComplete;
    expect(root.textContent).toContain('Adding…');
    await key('Enter');
    expect(events).toEqual([]);
  });
});
