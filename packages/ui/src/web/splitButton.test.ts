// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import './splitButton';
import type { StrSplitButton } from './splitButton';

afterEach(() => document.body.replaceChildren());

describe('<str-split-button> (#721)', () => {
  it('presses its action, and opens its options in ▾', async () => {
    const el = document.createElement('str-split-button') as StrSplitButton;
    el.label = 'Publish';
    el.innerHTML = '<button slot="menu" class="str-menu-item" role="menuitem">Save draft</button>';
    document.body.append(el);
    await el.updateComplete;
    let pressed = 0;
    el.addEventListener('str-press', () => pressed++);
    const action = el.shadowRoot?.querySelector<HTMLButtonElement>('[part~=primary]');
    expect(action?.textContent?.trim()).toBe('Publish');
    action?.click();
    expect(pressed).toBe(1);
    const menu = el.shadowRoot?.querySelector('str-menu-button');
    expect(menu?.getAttribute('label')).toBe('More options');
    const toggle = menu?.shadowRoot?.querySelector<HTMLButtonElement>('[part=button]');
    expect(toggle?.textContent?.trim()).toBe('▾');
    toggle?.click();
    await menu?.updateComplete;
    expect(menu?.shadowRoot?.querySelector('[role=menu]')).not.toBeNull();
  });

  it('disables both parts', async () => {
    const el = document.createElement('str-split-button') as StrSplitButton;
    el.disabled = true;
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector<HTMLButtonElement>('[part~=primary]')?.disabled).toBe(true);
    expect(el.shadowRoot?.querySelector('str-menu-button')?.hasAttribute('inert')).toBe(true);
  });
});
