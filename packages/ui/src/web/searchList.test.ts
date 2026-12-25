// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './searchList';
import type { SearchListPick, StrSearchList } from './searchList';

afterEach(() => document.body.replaceChildren());

const items = [
  { id: 'a', label: 'Alice', detail: 'alice@example.com' },
  { id: 'b', label: 'Bob' },
  { id: 'c', label: 'Carol' },
];

async function list(noPreselect = false) {
  document.body.innerHTML = '<input id="q" />';
  const input = document.querySelector('input') as HTMLInputElement;
  const el = document.createElement('str-search-list') as StrSearchList;
  el.htmlFor = 'q';
  el.items = items;
  el.open = true;
  el.noPreselect = noPreselect;
  document.body.append(el);
  await el.updateComplete;
  const picked: string[] = [];
  el.addEventListener('str-search-list-pick', (e) =>
    picked.push((e as CustomEvent<SearchListPick>).detail.item.id)
  );
  const key = async (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    await el.updateComplete;
    return event;
  };
  const active = () => input.getAttribute('aria-activedescendant');
  return { el, input, picked, key, active };
}

describe('<str-search-list>', () => {
  it('is the listbox of the field, its items options', async () => {
    const { el, input, active } = await list();
    expect(el.getAttribute('role')).toBe('listbox');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe(el.id);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    const options = [...el.querySelectorAll('[role=option]')];
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      'Alicealice@example.com',
      'Bob',
      'Carol',
    ]);
    expect(active()).toBe(options[0]?.id);
  });

  it('moves with ↑/↓, wrapping, and picks with Enter', async () => {
    const { key, picked, el, active } = await list();
    await key('ArrowUp');
    expect(active()).toBe(el.querySelectorAll('[role=option]')[2]?.id);
    await key('ArrowDown');
    await key('ArrowDown');
    const enter = await key('Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(picked).toEqual(['b']);
  });

  it('with no-preselect leaves Enter to the field until an option is chosen', async () => {
    const { key, picked, active } = await list(true);
    expect(active()).toBeNull();
    expect((await key('Enter')).defaultPrevented).toBe(false);
    await key('ArrowDown');
    await key('Enter');
    expect(picked).toEqual(['a']);
  });

  it('asks to close on Escape, and picks on a click', async () => {
    const { el, key, picked } = await list();
    let closes = 0;
    el.addEventListener('str-search-list-close', () => closes++);
    expect((await key('Escape')).defaultPrevented).toBe(true);
    expect(closes).toBe(1);
    el.querySelectorAll<HTMLElement>('[role=option]')[2]?.click();
    expect(picked).toEqual(['c']);
  });

  it('hides while closed or empty, and then leaves the keys alone', async () => {
    const { el, input, key } = await list();
    el.open = false;
    await el.updateComplete;
    expect(el.hidden).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect((await key('ArrowDown')).defaultPrevented).toBe(false);
    el.open = true;
    el.items = [];
    el.below = 'Nobody found';
    await el.updateComplete;
    expect(el.hidden).toBe(false);
    expect(el.textContent).toContain('Nobody found');
  });
});
