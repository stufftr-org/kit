// @vitest-environment happy-dom

import { fail, ok } from '@stufftr/core/helpers/result';
import {
  clearKeepChoices,
  type Keeper,
  type KeepQuestion,
  registerKeeper,
  setKeepPrompt,
} from '@stufftr/local';
import {
  addSpace,
  communityKeeper,
  type GenerationSecret,
  groupStore,
  memoryRows,
  type SpaceKeyProvider,
  spaceKeySigner,
} from '@stufftr/local/private';
import type { RenderComponent } from '@stufftr/render/components';
import { loadForRender } from '@stufftr/render/load';
import type { Spec } from '@stufftr/render/specTypes';
import type { SignedEvent } from '@stufftr/signer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './renderElement';
import type { StrRender } from './renderElement';

const box: RenderComponent = {
  type: 'StrBox',
  tagName: () => 'test-community-box',
  props: [],
  slots: ['default'],
  events: {},
};
customElements.define('test-community-box', class extends HTMLElement {});

const spec = {
  root: 'page',
  elements: { page: { type: 'StrBox', props: {} } },
  state: { genre: 'jazz' },
} as unknown as Spec;

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  clearKeepChoices();
  localStorage.clear();
  vi.useRealTimers();
});

/** A test group's keys: one generation every member has */
const keys: SpaceKeyProvider = {
  ring: () => [
    { generation: 1, secret: 'c'.repeat(64), createdAt: 1, id: 'c' } as GenerationSecret,
  ],
  canRotate: () => false,
  rotate: async () => fail('no'),
  request: async () => ok(undefined),
  subscribe: () => () => {},
};

/** Answers every question with `answer`, recording the values asked about */
function prompt(answer: 'target' | 'device') {
  const asked: unknown[] = [];
  stops.push(
    setKeepPrompt(async (question: KeepQuestion) => {
      if (question.kind === 'consent') {
        asked.push(...question.values.map((value) => ({ kind: 'consent', ...value })));
      } else asked.push(question);
      return answer;
    })
  );
  return asked;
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

describe('community (#713)', () => {
  it('keeps the value in the group space the host names, where another member reads it', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    // This page's member opened the group's space with its keys
    const store = groupStore({ name: 'group-1', keys, open: memoryRows(rows) });
    stops.push(addSpace({ id: 'group-1', name: 'Jazz club', store, keys }), store.stop);
    const asked = prompt('target');
    vi.useFakeTimers();
    const el = await render((el) => {
      el.host = { space: { id: 'group-1', name: 'Jazz club' } };
      el.persist = { '/genre': 'community' };
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    el.runtime?.set('/genre', 'bebop');
    await vi.advanceTimersByTimeAsync(500);
    vi.useRealTimers();
    expect(asked[0]).toMatchObject({
      kind: 'consent',
      target: 'community:group-1',
      reach: 'community',
      group: 'Jazz club',
    });

    // Another member, with their own copy of the rows' store
    const theirs = groupStore({ name: 'theirs', keys, open: memoryRows(rows) });
    stops.push(theirs.stop);
    const sign = spaceKeySigner(keys);
    const other = communityKeeper({ store: theirs, sign });
    await vi.waitFor(async () =>
      expect(await other.read('genres#/genre')).toEqual({ success: true, data: 'bebop' })
    );
    // What they keep comes back on this member's next visit
    expect((await other.write('genres#/genre', 'swing')).success).toBe(true);
    const again = await render((el) => {
      el.host = { space: { id: 'group-1', name: 'Jazz club' } };
      el.persist = { '/genre': 'community' };
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    await vi.waitFor(() => expect(again.runtime?.store.get('/genre')).toBe('swing'));
  });

  it('without a group, falls back to the private space, with the loader’s warning', async () => {
    const loaded = await loadForRender({
      id: 'genres',
      version: '0.1.0',
      persist: { '/genre': 'community' },
      body: [{ format: 'json-render@0.24', spec }],
    });
    expect(loaded.issues).toContainEqual(
      expect.objectContaining({ code: 'persist-fallback', severity: 'warning' })
    );
    const values = new Map<string, unknown>();
    const privateSpace: Keeper = {
      read: async (key) => ({ success: true, data: values.get(key) }),
      write: async (key, value) => {
        values.set(key, value);
        return { success: true, data: undefined };
      },
    };
    stops.push(registerKeeper('private', privateSpace));
    const asked = prompt('target');
    vi.useFakeTimers();
    const el = await render((el) => {
      el.persist = loaded.persist ?? {};
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    el.runtime?.set('/genre', 'bebop');
    await vi.advanceTimersByTimeAsync(500);
    expect(asked[0]).toMatchObject({ target: 'private', reach: 'devices' });
    expect(asked[0]).not.toHaveProperty('group');
    expect(values.get('genres#/genre')).toBe('bebop');
  });

  it('tells the reader when a value is too long for the group space (#705)', async () => {
    const rows = new Map<string, Map<string, SignedEvent>>();
    const store = groupStore({ name: 'group-long', keys, open: memoryRows(rows) });
    stops.push(addSpace({ id: 'group-long', name: 'Jazz club', store, keys }), store.stop);
    prompt('target');
    const el = await render((el) => {
      el.host = { space: { id: 'group-long', name: 'Jazz club' } };
      el.persist = { '/genre': 'community' };
      el.keepPage = { key: 'genres', name: 'Genres' };
    });
    // Over the 65,535 bytes an event in a group space may hold
    el.runtime?.set('/genre', 'x'.repeat(70_000));
    await vi.waitFor(
      () => {
        const warning = el.shadowRoot?.querySelector('.unsaved p')?.textContent ?? '';
        expect(warning).toContain(
          'Couldn’t save Genres: genre: it will be gone when you close the page'
        );
        expect(warning).toContain('too long for a private space');
      },
      { timeout: 3000 }
    );
  });
});
