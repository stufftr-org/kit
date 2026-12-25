// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './popoverPanel';
import type { StrPopoverPanel } from './popoverPanel';

afterEach(() => document.body.replaceChildren());

async function panel(lightDismiss: boolean) {
  document.body.innerHTML = `<button id="b">Open</button>
    <str-popover-panel anchor="b" ${lightDismiss ? 'light-dismiss' : ''}><input /></str-popover-panel>
    <p>elsewhere</p>`;
  const el = document.querySelector('str-popover-panel') as StrPopoverPanel;
  const closes: Event[] = [];
  el.addEventListener('str-popover-panel-close', (e) => closes.push(e));
  el.open = true;
  await el.updateComplete;
  return { el, closes };
}

describe('<str-popover-panel>', () => {
  it('shows its children while open', async () => {
    const { el } = await panel(false);
    expect(el.hasAttribute('open')).toBe(true);
    expect(el.shadowRoot?.querySelector('slot')).toBeTruthy();
    el.open = false;
    await el.updateComplete;
    expect(el.hasAttribute('open')).toBe(false);
  });

  it('with light-dismiss, asks to close on Escape and a click outside, not on its button', async () => {
    const { closes } = await panel(true);
    document.querySelector<HTMLButtonElement>('#b')?.click();
    document.querySelector('input')?.click();
    expect(closes).toHaveLength(0);
    document.querySelector('p')?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closes).toHaveLength(2);
  });

  it('without it, stays open', async () => {
    const { closes } = await panel(false);
    document.querySelector('p')?.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closes).toHaveLength(0);
  });

  it('follows light-dismiss turned on while open (review 6471350205)', async () => {
    const { el, closes } = await panel(false);
    el.lightDismiss = true;
    await el.updateComplete;
    document.querySelector('p')?.click();
    expect(closes).toHaveLength(1);
  });
});
