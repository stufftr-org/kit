// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './segmented';
import type { StrSegmented } from './segmented';

afterEach(() => document.body.replaceChildren());

async function segmented(value = '') {
  const el = document.createElement('str-segmented') as StrSegmented;
  el.label = 'Theme';
  el.options = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  el.value = value;
  document.body.append(el);
  await el.updateComplete;
  const buttons = [...(el.shadowRoot?.querySelectorAll('button') ?? [])];
  return { el, buttons, pressed: () => buttons.map((b) => b.getAttribute('aria-pressed')) };
}

describe('<str-segmented>', () => {
  it('presses the chosen option, else the first', async () => {
    expect((await segmented()).pressed()).toEqual(['true', 'false']);
    expect((await segmented('dark')).pressed()).toEqual(['false', 'true']);
    const { el } = await segmented();
    expect(el.shadowRoot?.querySelector('[role=group]')?.getAttribute('aria-label')).toBe('Theme');
  });

  it('fires a change for another option only', async () => {
    const { el, buttons, pressed } = await segmented('light');
    const picked: string[] = [];
    el.addEventListener('str-segmented-change', (e) =>
      picked.push((e as CustomEvent<{ value: string }>).detail.value)
    );
    buttons[0]?.click();
    buttons[1]?.click();
    await el.updateComplete;
    expect(picked).toEqual(['dark']);
    expect(pressed()).toEqual(['false', 'true']);
  });
});

describe('<str-segmented> as a select (UI finding 4.2 on #691)', () => {
  it('is a select above four options, firing the same change', async () => {
    const el = document.createElement('str-segmented') as StrSegmented;
    el.options = ['a', 'b', 'c', 'd', 'e'].map((value) => ({ value, label: value.toUpperCase() }));
    el.value = 'b';
    document.body.append(el);
    await el.updateComplete;
    const select = el.shadowRoot?.querySelector('select') as HTMLSelectElement;
    expect(select.value).toBe('b');
    const picked: string[] = [];
    el.addEventListener('str-segmented-change', (e) =>
      picked.push((e as CustomEvent).detail.value)
    );
    select.value = 'd';
    select.dispatchEvent(new Event('change'));
    expect(picked).toEqual(['d']);
  });

  it('is a select while its buttons do not fit', async () => {
    const { el } = await segmented();
    el._fits = false;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('select')).not.toBeNull();
    expect(el.shadowRoot?.querySelector('[role=group]')).toBeNull();
  });
});
