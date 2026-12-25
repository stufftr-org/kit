// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import './removableChip';
import type { StrRemovableChip } from './removableChip';

afterEach(() => document.body.replaceChildren());

async function chip(props: Partial<StrRemovableChip>) {
  const el = Object.assign(document.createElement('str-removable-chip'), props);
  document.body.append(el);
  await el.updateComplete;
  return { el, button: el.shadowRoot?.querySelector('button') ?? undefined };
}

describe('<str-removable-chip>', () => {
  it('shows label and value, and names the × after them', async () => {
    const { el, button } = await chip({ label: 'Genre', value: 'punk' });
    expect(el.shadowRoot?.querySelector('.text')?.textContent).toBe('Genre: punk');
    expect(button?.getAttribute('aria-label')).toBe('Remove Genre: punk');
  });

  it("takes the caller's wording for the ×, and translations", async () => {
    expect(
      (await chip({ label: 'Alena', removeLabel: 'Drop Alena' })).button?.getAttribute('aria-label')
    ).toBe('Drop Alena');
    const { button } = await chip({ label: 'punk', messages: { remove: (t) => `Odebrat ${t}` } });
    expect(button?.getAttribute('aria-label')).toBe('Odebrat punk');
  });

  it('fires str-remove with its label and value', async () => {
    const { el, button } = await chip({ label: 'Genre', value: 'punk' });
    const seen: unknown[] = [];
    el.addEventListener('str-remove', (e) => seen.push((e as CustomEvent).detail));
    button?.click();
    expect(seen).toEqual([{ label: 'Genre', value: 'punk' }]);
  });

  it('has no × when locked', async () => {
    expect((await chip({ label: 'Kind', value: 'note', locked: true })).button).toBeUndefined();
  });
});
