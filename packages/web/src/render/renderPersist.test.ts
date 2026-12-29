// @vitest-environment happy-dom

import {
  clearKeepChoices,
  type Keeper,
  readKept,
  registerKeeper,
  setKeepPrompt,
} from '@stufftr/local';
import type { RenderComponent } from '@stufftr/render/components';
import type { Spec } from '@stufftr/render/specTypes';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './dashboardElement';
import './renderElement';
import type { StrRender } from './renderElement';

const box: RenderComponent = {
  type: 'StrBox',
  tagName: () => 'test-persist-box',
  props: [],
  slots: ['default'],
  events: {},
};
customElements.define('test-persist-box', class extends HTMLElement {});

const spec = {
  root: 'page',
  elements: { page: { type: 'StrBox', props: {} } },
  state: { genre: 'jazz', other: 1 },
} as unknown as Spec;

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  clearKeepChoices();
  localStorage.clear();
  vi.useRealTimers();
});

function memoryKeeper() {
  const values = new Map<string, unknown>();
  const keeper: Keeper = {
    read: async (key) => ({ success: true, data: values.get(key) }),
    write: async (key, value) => {
      values.set(key, value);
      return { success: true, data: undefined };
    },
  };
  return { keeper, values };
}

async function render(setup: (el: StrRender) => void) {
  const el = document.createElement('str-render');
  el.components = (type) => (type === 'StrBox' ? box : undefined);
  el.spec = spec;
  setup(el);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

describe('<str-render> persist', () => {
  it('reads the kept state back and keeps changes on this device', async () => {
    localStorage.setItem('stufftr:kept:genres#/genre', JSON.stringify('blues'));
    vi.useFakeTimers();
    const el = await render((el) => {
      el.persist = { '/genre': 'device' };
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(el.runtime?.store.get('/genre')).toBe('blues');
    el.runtime?.set('/genre', 'ska');
    await vi.advanceTimersByTimeAsync(500);
    expect(await readKept('device', 'genres#/genre')).toEqual({ success: true, data: 'ska' });
  });

  it('asks before it leaves the user’s devices, naming the page', async () => {
    const { keeper, values } = memoryKeeper();
    stops.push(registerKeeper('my-app', { ...keeper, reach: 'app' }));
    const asked: unknown[] = [];
    stops.push(
      setKeepPrompt(async (question) => {
        asked.push(question);
        return 'target';
      })
    );
    vi.useFakeTimers();
    const el = await render((el) => {
      el.persist = { '/genre': 'my-app' };
      el.keepPage = { key: '30078:pk:genres', name: 'Genres' };
    });
    el.runtime?.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(500);
    expect(asked).toEqual([
      {
        kind: 'consent',
        label: 'Genres',
        values: [
          {
            key: '30078:pk:genres#/genre',
            target: 'my-app',
            reach: 'app',
            label: 'Genres: genre',
          },
        ],
      },
    ]);
    expect(values.get('30078:pk:genres#/genre')).toBe('punk');
  });
});

describe('<str-dashboard> persist', () => {
  it('takes the manifest’s persist with the app’s over it, for the page’s id', async () => {
    const el = document.createElement('str-dashboard');
    el.persist = { '/other': 'device', '/theme': null };
    el.manifest = {
      id: 'genres',
      version: '0.1.0',
      metadata: { name: 'Genres' },
      persist: { '/genre': 'private', '/theme': 'nostr' },
      body: [{ format: 'json-render@0.24', spec }],
    };
    document.body.append(el);
    await vi.waitFor(() => expect(el.shadowRoot?.querySelector('str-render')).toBeTruthy());
    const drawn = el.shadowRoot?.querySelector('str-render') as StrRender;
    expect(drawn.persist).toEqual({ '/genre': 'private', '/other': 'device' });
    expect(drawn.keepPage).toEqual({ key: 'genres', name: 'Genres' });
  });

  it('tells the reader when this device’s storage is full, until it is kept again (#705)', async () => {
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    });
    vi.useFakeTimers();
    const el = await render((el) => {
      el.persist = { '/genre': 'device' };
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    el.runtime?.set('/genre', 'ska');
    await vi.advanceTimersByTimeAsync(500);
    await el.updateComplete;
    const warnings = () =>
      [...(el.shadowRoot?.querySelectorAll('.unsaved p') ?? [])].map((p) => p.textContent);
    expect(warnings()).toEqual([
      'Couldn’t save Genres: genre: it will be gone when you close the page (This device’s storage for the page is full)',
    ]);
    // Told once: a second change that fails says nothing new
    el.runtime?.set('/genre', 'punk');
    await vi.advanceTimersByTimeAsync(500);
    await el.updateComplete;
    expect(warnings()).toHaveLength(1);
    setItem.mockRestore();
    el.runtime?.set('/genre', 'blues');
    await vi.advanceTimersByTimeAsync(500);
    await el.updateComplete;
    expect(warnings()).toEqual([]);
    expect(await readKept('device', 'genres#/genre')).toEqual({ success: true, data: 'blues' });
  });
});
