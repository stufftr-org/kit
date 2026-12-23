// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';

// happy-dom has no ElementInternals, which Ignite's tabs set their roles with
if (!('attachInternals' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
    value: () => ({ states: new Set(), setFormValue() {}, setValidity() {} }),
  });
}

import type { StrSection } from './section';
import './tabs';
import type { StrTabs } from './tabs';

afterEach(() => document.body.replaceChildren());

async function tabsWith(...ids: string[]) {
  const tabs = document.createElement('str-tabs') as StrTabs;
  for (const id of ids) {
    const tab = document.createElement('str-section') as StrSection;
    tab.id = id;
    tab.label = id.toUpperCase();
    tabs.append(tab);
  }
  document.body.append(tabs);
  await tabs.updateComplete;
  return { tabs, children: [...tabs.children] as StrSection[] };
}

describe('<str-tabs> with <str-section> children (#696, Q35)', () => {
  it('keeps the one chosen before its sections connect (review 6471350205)', async () => {
    const tabs = document.createElement('str-tabs') as StrTabs;
    tabs.selected = 'b';
    document.body.append(tabs);
    await tabs.updateComplete;
    expect(tabs.selected).toBe('b');
    for (const id of ['a', 'b']) {
      const tab = document.createElement('str-section') as StrSection;
      tab.id = id;
      tabs.append(tab);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    await tabs.updateComplete;
    expect(tabs.selected).toBe('b');
  });

  it('takes its tabs from them and shows the first', async () => {
    const { tabs, children } = await tabsWith('a', 'b');
    expect(tabs._items).toEqual([
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ]);
    expect(tabs.selected).toBe('a');
    expect(children.map((tab) => tab.active)).toEqual([true, false]);
  });

  it('shows the one selected, and follows tabs added and removed', async () => {
    const { tabs, children } = await tabsWith('a', 'b');
    tabs.selected = 'b';
    await tabs.updateComplete;
    expect(children.map((tab) => tab.active)).toEqual([false, true]);
    children[1]?.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await tabs.updateComplete;
    expect(tabs.selected).toBe('a');
    expect(children[0]?.active).toBe(true);
  });

  it('names a tab without an id by its place, and follows a label change', async () => {
    const { tabs, children } = await tabsWith('');
    const [tab] = children;
    if (!tab) throw new Error('no tab');
    expect(tabs._items[0]?.id).toBe('section-0');
    tab.label = 'Renamed';
    await tab.updateComplete;
    await tabs.updateComplete;
    expect(tabs._items[0]?.label).toBe('Renamed');
  });

  it('gives a hidden section no tab, and marks its sections as in a navigation', async () => {
    const { tabs, children } = await tabsWith('a', 'b');
    expect(children.every((section) => section.nav)).toBe(true);
    const [a] = children;
    if (!a) throw new Error('no section');
    a.hidden = true;
    await a.updateComplete;
    await tabs.updateComplete;
    expect(tabs._items.map((item) => item.id)).toEqual(['b']);
    expect(tabs.selected).toBe('b');
  });
});
