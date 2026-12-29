// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import './disclosure';
import type { StrDisclosure } from './disclosure';

afterEach(() => document.body.replaceChildren());

describe('<str-disclosure>', () => {
  it('shows its label as the header and its children when open; tells when toggled', async () => {
    const el = document.createElement('str-disclosure') as StrDisclosure;
    el.label = 'Links';
    el.innerHTML = '<p>inside</p>';
    document.body.append(el);
    await el.updateComplete;
    const details = el.shadowRoot?.querySelector('details') as HTMLDetailsElement;
    expect(el.shadowRoot?.querySelector('summary')?.textContent).toBe('Links');
    expect(details.open).toBe(false);
    const toggles: boolean[] = [];
    el.addEventListener('str-toggle', (e) =>
      toggles.push((e as CustomEvent<{ open: boolean }>).detail.open)
    );
    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    expect(toggles).toEqual([true]);
    expect(el.open).toBe(true);
    await el.updateComplete;
    expect(el.hasAttribute('open')).toBe(true);
  });

  it('opens once its value is filled, and stays as the user leaves it (#746)', async () => {
    const el = document.createElement('str-disclosure') as StrDisclosure;
    el.openWith = '';
    document.body.append(el);
    await el.updateComplete;
    expect(el.open).toBe(false);
    el.openWith = 'https://example.com';
    await el.updateComplete;
    expect(el.open).toBe(true);
    el.open = false;
    el.openWith = 'https://example.com/2';
    await el.updateComplete;
    expect(el.open).toBe(false);
  });

  it('shows its content as it is in view mode, without the header', async () => {
    const el = document.createElement('str-disclosure') as StrDisclosure;
    el.label = 'Links';
    el.mode = 'view';
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('summary, igc-expansion-panel')).toBeNull();
    expect(el.shadowRoot?.querySelector('slot')).not.toBeNull();
  });

  it('with fold-in="view" folds in view mode and not in a form', async () => {
    const el = document.createElement('str-disclosure') as StrDisclosure;
    el.label = 'Reviews';
    el.foldIn = 'view';
    el.mode = 'view';
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('summary')?.textContent).toBe('Reviews');
    el.mode = 'compose';
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('summary')).toBeNull();
  });
});
