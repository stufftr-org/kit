// @vitest-environment happy-dom
import { registerComponent } from '@stufftr/plugins/components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './dashboard';
import type { StrDashboard } from './dashboard';

class Filter extends HTMLElement {
  value = 'start';
}
class Feed extends HTMLElement {
  topic?: string = 'own';
  secret = 'own';
}
customElements.define('test-filter', Filter);
customElements.define('test-feed', Feed);
const value = { type: 'object', properties: { value: { type: 'string' } } };
registerComponent({
  id: 'filter',
  tagName: 'test-filter',
  input: value,
  output: value,
  events: { value: 'picked' },
});
registerComponent({
  id: 'feed',
  tagName: 'test-feed',
  input: { type: 'object', properties: { topic: { type: 'string' } } },
});
registerComponent({ id: 'broken', load: () => Promise.reject(new Error('offline')) });

const board = {
  format: 2 as const,
  id: 'x',
  version: '1',
  state: { topic: { type: 'string' } },
  root: {
    component: 'filter',
    output: { value: 'topic' },
    children: [
      {
        component: 'feed',
        slot: 'end',
        input: { topic: { $bind: 'topic' }, secret: 'set', innerHTML: '<b>x</b>' },
      },
      { component: 'feed', visible: { '==': [{ var: 'state.topic' }, 'art'] } },
      { component: 'nope' },
      { component: 'broken' },
    ],
  },
};

async function show(dashboard: object) {
  const el = document.createElement('str-dashboard') as StrDashboard;
  el.dashboard = dashboard as StrDashboard['dashboard'];
  document.body.append(el);
  await el.updateComplete;
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector('.str-loading')).toBeNull());
  await el.updateComplete;
  const all = () => [...(el.shadowRoot?.querySelectorAll('test-feed') ?? [])] as Feed[];
  const pick = async (next: unknown) => {
    el.shadowRoot
      ?.querySelector('test-filter')
      ?.dispatchEvent(new CustomEvent('picked', { detail: { value: next } }));
    await el.updateComplete;
  };
  return { el, all, pick };
}

afterEach(() => document.body.replaceChildren());

describe('<str-dashboard>', () => {
  it('places components in slots and passes outputs to bound inputs', async () => {
    const { el, all, pick } = await show(board);
    const changes: unknown[] = [];
    el.addEventListener('str-dashboard-change', (e) => changes.push((e as CustomEvent).detail));
    const [feed] = all();
    expect(feed?.getAttribute('slot')).toBe('end');
    expect(feed?.topic).toBe('own');
    await pick('music');
    expect(feed?.topic).toBe('music');
    expect(changes).toEqual([{ state: { topic: 'music' } }]);
    await pick('');
    expect(feed?.topic).toBe('own');
  });

  it('shows and hides by rule, keeping the other elements', async () => {
    const { all, pick } = await show(board);
    const [first] = all();
    expect(all()).toHaveLength(1);
    await pick('art');
    expect(all()).toHaveLength(2);
    expect(all()[0]).toBe(first);
  });

  it('sets only inputs the component declares', async () => {
    const { all } = await show(board);
    expect(all()[0]?.secret).toBe('own');
    expect(all()[0]?.innerHTML).not.toContain('<b>');
  });

  it('says which components are unknown or fail to load', async () => {
    const { el } = await show(board);
    const notes = [...(el.shadowRoot?.querySelectorAll('[part=message]') ?? [])];
    expect(notes.map((n) => n.textContent)).toEqual([
      '“nope” isn’t available here',
      '“broken” could not be loaded',
    ]);
  });

  it('shows a component registered later', async () => {
    const { el } = await show({ ...board, root: { component: 'late' } });
    expect(el.shadowRoot?.textContent).toContain('isn’t available');
    registerComponent({ id: 'late', tagName: 'test-feed' });
    await vi.waitFor(() => expect(el.shadowRoot?.querySelector('test-feed')).toBeTruthy());
  });

  it('says when there is nothing to show', async () => {
    const { el } = await show({ format: 1 });
    expect(el.shadowRoot?.textContent).toContain('could not be loaded');
  });
});
