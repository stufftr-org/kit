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
