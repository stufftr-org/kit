// @vitest-environment happy-dom
import { registerField } from '@stufftr/plugins/fields';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => import('../testRelay.testHelpers').then((m) => m.signerMock));

import { relay } from '../testRelay.testHelpers';

await import('./listView');

const ME = 'e'.repeat(64);
const EVA = 'a'.repeat(64);

/** Stands for the profile field's input: picks Eva */
class PickEva extends HTMLElement {
  pick() {
    const detail = { value: [{ pubkey: EVA }] };
    this.dispatchEvent(new CustomEvent('str-value-changed', { detail, bubbles: true }));
  }
}
customElements.define('test-people', PickEva);
registerField({ id: 'profile', supportedTypes: ['profile'], inputTagName: 'test-people' } as never);

beforeEach(() => relay.reset());
afterEach(() => document.body.replaceChildren());

async function view(props: object) {
  const el = document.createElement('str-list-view');
  Object.assign(el, props);
  document.body.append(el);
  await vi.waitFor(() => expect(el._lists).not.toBeNull());
  await el.updateComplete;
  const root = el.shadowRoot as ShadowRoot;
  const press = async (text: string) => {
    const button = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
    button?.click();
    await el.updateComplete;
  };
  const type = async (label: string, text: string) => {
    const input = root.querySelector<HTMLInputElement>(`input[aria-label^="${label}"]`);
    if (!input?.form) throw new Error(`no ${label}`);
    input.value = text;
    input.form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(el._busy).toBe(false));
    await el.updateComplete;
  };
  const newest = () => relay.events.at(-1);
  return { el, root, press, type, newest };
}

describe('<str-list-view> editing one’s lists (#1038)', () => {
  it('makes a list of people, adds by name and by address, renames and removes', async () => {
    const { el, root, press, type, newest } = await view({ create: 'all', types: ['people'] });
    await type('New list', 'Prague scene');
    expect(newest()).toMatchObject({
      kind: 30000,
      tags: [
        ['d', 'stufftr:prague-scene'],
        ['title', 'Prague scene'],
      ],
    });
    // Open for adding at once, with the people search
    await vi.waitFor(() => expect(root.querySelector('test-people')).not.toBeNull());
    root.querySelector<PickEva>('test-people')?.pick();
    await vi.waitFor(() => expect(newest()?.tags).toContainEqual(['p', EVA]));
    await vi.waitFor(() => expect(el._busy).toBe(false));
    await el.updateComplete;
    const other = `30000:${EVA}:venues`;
    await type('Or paste', other);
    expect(newest()?.tags).toContainEqual(['a', other]);
    const published = relay.events.length;
    await type('Or paste', 'hello');
    expect(relay.events).toHaveLength(published);
    expect(root.querySelector('.str-error')?.textContent).toContain("This isn't an address");
    await type('Or paste', '#punk');
    expect(newest()?.tags).toContainEqual(['t', 'punk']);
    expect(root.textContent).toContain('#punk');
    await press('Rename');
    await type('Rename', 'Scene');
    expect(newest()?.tags.filter(([tag]) => tag === 'title')).toEqual([['title', 'Scene']]);
    expect(newest()?.tags).toContainEqual(['d', 'stufftr:prague-scene']);
    expect(newest()?.tags).toContainEqual(['p', EVA]);
    await press('Remove');
    await vi.waitFor(() => expect(newest()?.tags).not.toContainEqual(['p', EVA]));
  });

  it('offers only standard lists, and says in the d-tag what the others hold', async () => {
    const standard = await view({ create: 'standard' });
    const options = [...standard.root.querySelectorAll('option')].map((o) => o.value);
    expect(options).toEqual(['people', 'events', 'bookmarks']);
    const venues = await view({ create: 'all', types: ['venues'] });
    await venues.type('New list', 'Pubs');
    expect(venues.newest()).toMatchObject({ kind: 30003 });
    expect(venues.newest()?.tags[0]).toEqual(['d', 'stufftr:venue:pubs']);
    await venues.type('Or paste', 'osm:node:1');
    expect(venues.newest()?.tags).toContainEqual(['i', 'osm:node:1']);
  });

  it('puts one of the user’s lists on another, and opens it there (#36)', async () => {
    const { el, root, press, type, newest } = await view({ create: 'all', types: ['people'] });
    await type('New list', 'Bands');
    await type('New list', 'Scene');
    const choice = await vi.waitFor(() => {
      const select = root.querySelector<HTMLSelectElement>(
        'select[aria-label="Or one of your lists"]'
      );
      if (!select) throw new Error('no choice');
      return select;
    });
    const bands = `30000:${ME}:stufftr:bands`;
    // Not the list itself
    expect([...choice.options].map((o) => o.textContent)).toEqual([
      'Or one of your lists',
      'Bands',
    ]);
    choice.value = bands;
    choice.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(newest()?.tags).toContainEqual(['a', bands]));
    await vi.waitFor(() => expect(el._busy).toBe(false));
    await el.updateComplete;
    await press('Open');
    const nested = root.querySelector('str-list-view');
    expect(nested?.address).toBe(bands);
    await vi.waitFor(() =>
      expect(nested?.shadowRoot?.querySelector('h3')?.textContent).toBe('Bands')
    );
    await press('Close');
    expect(root.querySelector('str-list-view')).toBeNull();
  });

  it('lets only the owner change a list', async () => {
    relay.events.push({
      id: '1',
      sig: '',
      kind: 30000,
      pubkey: EVA,
      created_at: 1,
      content: '',
      tags: [
        ['d', 'x'],
        ['p', ME],
      ],
    });
    const { root } = await view({ address: `30000:${EVA}:x`, create: 'all' });
    expect(root.querySelectorAll('li')).toHaveLength(1);
    expect(root.querySelectorAll('form, .str-button')).toHaveLength(0);
  });
});
