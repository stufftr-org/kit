// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import type { StrSection } from './section';
import './sectionMenu';

afterEach(() => document.body.replaceChildren());

async function menu() {
  const el = document.createElement('str-section-menu');
  el.innerHTML = `<str-section id="scene" label="Scene"><str-section id="venues" label="Venues"></str-section></str-section>
    <str-section id="month" label="Month"></str-section>`;
  document.body.append(el);
  await el.updateComplete;
  const section = (id: string) => el.querySelector(`#${id}`) as StrSection;
  return { el, section };
}

describe('<str-section-menu> (#696, Q35)', () => {
  it('lists its sections and their sub-sections, showing the first', async () => {
    const { el, section } = await menu();
    const entries = [...(el.shadowRoot?.querySelectorAll('button') ?? [])].map((b) =>
      b.textContent?.trim()
    );
    expect(entries).toEqual(['Scene', 'Venues', 'Month']);
    expect(section('scene').active).toBe(true);
    expect(section('month').active).toBe(false);
    expect(section('scene').nav).toBe(true);
  });

  it('shows the section an entry picks, and fires str-select', async () => {
    const { el, section } = await menu();
    const picked: unknown[] = [];
    el.addEventListener('str-select', (e) =>
      picked.push((e as CustomEvent<{ selected: string }>).detail.selected)
    );
    const month = [...(el.shadowRoot?.querySelectorAll('button') ?? [])].find(
      (b) => b.textContent?.trim() === 'Month'
    );
    month?.click();
    await el.updateComplete;
    expect(picked).toEqual(['month']);
    expect(section('month').active).toBe(true);
    expect(section('scene').active).toBe(false);
  });

  it('shows only the section, without the menu, where an app lists them itself', async () => {
    const { el, section } = await menu();
    el.noNav = true;
    el.selected = 'month';
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('nav')).toBeNull();
    expect(section('month').active).toBe(true);
    expect(section('scene').active).toBe(false);
  });

  it('shows the section a sub-section is in when that is selected', async () => {
    const { el, section } = await menu();
    el.selected = 'venues';
    await el.updateComplete;
    expect(section('scene').active).toBe(true);
  });
});

describe('<str-section> on a long page', () => {
  it('shows its label as a heading, a level deeper inside another section', async () => {
    document.body.innerHTML = `<str-section id="a" label="A"><str-section id="b" label="B"></str-section></str-section>`;
    const [a, b] = [...document.querySelectorAll('str-section')] as StrSection[];
    await a?.updateComplete;
    await b?.updateComplete;
    expect(a?.shadowRoot?.querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('2');
    expect(b?.shadowRoot?.querySelector('[role="heading"]')?.getAttribute('aria-level')).toBe('3');
  });
});
