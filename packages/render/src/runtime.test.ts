import type { Spec } from '@json-render/core';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { twoPostsSpec } from '@stufftr/test-fixtures/twoPosts';
import { describe, expect, it, vi } from 'vitest';
import type { RenderComponent } from './components';
import { fieldPath, resolveElement } from './resolve';
import { ACTION_REFUSED, createRuntime, MAX_PROPAGATION } from './runtime';
import { postFieldIds, postState } from './scopes';

const specOf = (manifest: { body: Array<{ spec: unknown }> }): Spec =>
  manifest.body[0]?.spec as Spec;

/** A list of rows, as a dashboard might have (not a field group) */
const listSpec = {
  root: 'list',
  elements: {
    list: { type: 'StrBox', props: {}, repeat: { statePath: '/rows' }, children: ['name'] },
    name: { type: 'StrText', props: { label: 'Name', value: { $bindItem: 'name' } } },
  },
  state: { rows: [] },
} as unknown as Spec;

describe('createRuntime', () => {
  it('starts from the spec state, the given state over it, and the host at /host', () => {
    const runtime = createRuntime(specOf(sceneManifest), {
      state: { genre: 'metal', host: { mode: 'edit' } },
      host: { mode: 'view', signedIn: true },
    });
    expect(runtime.state()).toEqual({ genre: 'metal', host: { mode: 'view', signedIn: true } });
  });

  it('keeps /host read-only for the spec: actions and bindings can’t write there', async () => {
    const runtime = createRuntime(specOf(sceneManifest), { host: { signedIn: false } });
    expect(runtime.set('/host/signedIn', true)).toBe(false);
    expect(runtime.set('/host', {})).toBe(false);
    expect(runtime.set('host/signedIn', true)).toBe(false);
    expect(runtime.set('host', {})).toBe(false);
    expect(runtime.set('/h~0st', 1)).toBe(true);
    await runtime.execute({
      action: 'setState',
      params: { statePath: 'host/space', value: { id: 'other' } },
    });
    await runtime.execute({
      action: 'setState',
      params: { statePath: '/host/mode', value: 'compose' },
    });
    expect(runtime.store.get('/host')).toEqual({ signedIn: false });
    runtime.setHost({ signedIn: true });
    expect(runtime.store.get('/host/signedIn')).toBe(true);
  });

  it('asks the guard before a handler runs: whether the app’s own control started it (review on #705)', async () => {
    const publish = vi.fn();
    const guard = vi.fn(async (_action: string, own: boolean) => own);
    const runtime = createRuntime(specOf(sceneManifest), { handlers: { publish }, guard });
    await runtime.execute({ action: 'publish' }, undefined, 'press');
    expect(guard).toHaveBeenLastCalledWith('publish', false);
    expect(publish).not.toHaveBeenCalled();
    await runtime.execute({ action: 'publish' }, undefined, 'submit', true);
    expect(publish).toHaveBeenCalledTimes(1);
    // The app's own call
    await runtime.execute({ action: 'publish' });
    expect(guard).toHaveBeenLastCalledWith('publish', true);
    expect(publish).toHaveBeenCalledTimes(2);
    // Built-in actions don't ask
    guard.mockClear();
    await runtime.execute(
      { action: 'setState', params: { statePath: '/x', value: 1 } },
      undefined,
      'press'
    );
    expect(guard).not.toHaveBeenCalled();
  });

  it('pushState adds a row, removeState removes it, setState sets a value', async () => {
    const runtime = createRuntime(listSpec);
    const changes = vi.fn();
    runtime.subscribe(changes);
    await runtime.execute({
      action: 'pushState',
      params: { statePath: '/rows', value: { name: 'a' } },
    });
    await runtime.execute({
      action: 'pushState',
      params: { statePath: '/rows', value: { name: 'b' } },
    });
    await runtime.execute({ action: 'removeState', params: { statePath: '/rows', index: 0 } });
    expect(runtime.store.get('/rows')).toEqual([{ name: 'b' }]);
    await runtime.execute({ action: 'setState', params: { statePath: '/count', value: 5 } });
    expect(runtime.store.get('/count')).toBe(5);
    expect(changes).toHaveBeenCalledTimes(4);
  });

  it('resolves action params in a repeat scope', async () => {
    const runtime = createRuntime(listSpec, { state: { rows: [{ name: 'a' }, { name: 'b' }] } });
    await runtime.execute(
      { action: 'removeState', params: { statePath: '/rows', index: { $index: true } } },
      { item: { name: 'a' }, index: 0, basePath: '/rows/0' },
      'press'
    );
    expect(runtime.store.get('/rows')).toEqual([{ name: 'b' }]);
  });

  it('runs publish and registered actions only from a press or a submit', async () => {
    const publish = vi.fn();
    const runtime = createRuntime(specOf(reviewManifest), { handlers: { publish } });
    const binding = { action: 'publish', params: { values: { $state: '/post' } } };
    await expect(runtime.execute(binding, undefined, 'change')).rejects.toMatchObject({
      name: ACTION_REFUSED,
    });
    expect(publish).not.toHaveBeenCalled();
    await runtime.execute(binding, undefined, 'submit');
    await runtime.execute(binding, undefined, 'press');
    expect(publish).toHaveBeenCalledTimes(2);
    // The built-in actions run from any event
    await runtime.execute(
      { action: 'setState', params: { statePath: '/x', value: 1 } },
      undefined,
      'change'
    );
    expect(runtime.store.get('/x')).toBe(1);
  });

  it('lets a press run a chain of actions', async () => {
    const publish = vi.fn();
    const runtime = createRuntime(specOf(reviewManifest), {
      handlers: { publish, save: async () => undefined },
    });
    await runtime.execute(
      { action: 'save', onSuccess: { action: 'publish' } } as never,
      undefined,
      'press'
    );
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('asks before an action with confirm, and doesn’t run it when declined', async () => {
    const publish = vi.fn();
    const confirm = vi.fn(async () => false);
    const runtime = createRuntime(specOf(reviewManifest), { handlers: { publish }, confirm });
    await runtime.execute(
      { action: 'publish', confirm: { title: 'Publish?', message: 'It goes to the relays' } },
      undefined,
      'press'
    );
    expect(confirm).toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it('refuses an action without a handler', async () => {
    const runtime = createRuntime(specOf(reviewManifest));
    await expect(runtime.execute({ action: 'nope' }, undefined, 'press')).rejects.toThrow('nope');
  });

  it('stops a run of changes without a pause: components answering each other', () => {
    let time = 0;
    const runtime = createRuntime(specOf(sceneManifest), { now: () => time });
    for (let i = 0; i < MAX_PROPAGATION; i++) expect(runtime.set('/n', i)).toBe(true);
    expect(runtime.set('/n', -1)).toBe(false);
    time += 100;
    expect(runtime.set('/n', 0)).toBe(true);
  });

  it('validateForm checks the registered fields, custom check functions included', async () => {
    const runtime = createRuntime(specOf(reviewManifest), {
      state: postState(['venue', 'rating', 'text']),
      checks: {
        rule: (_value, args) =>
          args?.name !== 'lowRatingNeedsText' || runtime.store.get('/post/text') !== null,
      },
    });
    runtime.registerField('/post/text', {
      checks: [{ type: 'rule', args: { name: 'lowRatingNeedsText' }, message: 'Say why' }],
    });
    runtime.registerField('/post/rating', { checks: [{ type: 'required', message: 'Rate it' }] });
    await runtime.execute({ action: 'validateForm' });
    expect(runtime.store.get('/formValidation')).toEqual({
      valid: false,
      errors: { '/post/text': ['Say why'], '/post/rating': ['Rate it'] },
    });
    runtime.set('/post/text', 'Loud');
    runtime.set('/post/rating', 2);
    expect(runtime.validateAll()).toEqual({ valid: true, errors: {} });
  });

  it('runs a spec’s pattern only when it may (Q24 on #698)', () => {
    const runtime = createRuntime(specOf(reviewManifest), {
      state: { post: { code: 'AB-12', name: `${'a'.repeat(40)}!` } },
    });
    runtime.registerField('/post/code', {
      checks: [{ type: 'pattern', args: { pattern: '^[A-Z]+-\\d+$' }, message: 'Code' }],
    });
    // Nested quantifiers: never run, so the field never passes
    runtime.registerField('/post/name', {
      checks: [{ type: 'pattern', args: { pattern: '^(a+)+$' }, message: 'Name' }],
    });
    expect(runtime.validateAll()).toEqual({ valid: false, errors: { '/post/name': ['Name'] } });
  });
});

const fieldTypes = new Set([
  'StrVenue',
  'StrStars',
  'StrMarkdown',
  'StrText',
  'StrNumber',
  'StrSelect',
  'StrGroup',
  'StrEntity',
]);
const lookup = (type: string): RenderComponent | undefined => ({
  type,
  tagName: () => 'div',
  props: [],
  slots: [],
  events: {},
  ...(fieldTypes.has(type) ? { field: true } : {}),
  ...(type === 'StrPost' ? { scope: 'post' as const } : {}),
});

describe('scopes', () => {
  it('finds a post’s fields, not a group’s columns', () => {
    expect(postFieldIds(specOf(gigManifest), 'post', lookup)).toEqual([
      'lineup',
      'price',
      'currency',
    ]);
    expect(postFieldIds(specOf(reviewManifest), 'post', lookup)).toEqual([
      'venue',
      'rating',
      'text',
    ]);
  });

  it('stops at another post', () => {
    const spec = twoPostsSpec as unknown as Spec;
    expect(postFieldIds(spec, 'page', lookup)).toEqual([]);
    expect(postFieldIds(spec, 'first', lookup)).toEqual(['title']);
  });

  it('escapes a field id in its state path', () => {
    expect(fieldPath('a/b~c')).toBe('/post/a~1b~0c');
  });
});

describe('resolveElement', () => {
  it('binds a field by its id to /post/<id>, null while unset', () => {
    const spec = specOf(reviewManifest);
    const runtime = createRuntime(spec, { state: postState(['venue', 'rating', 'text']) });
    const field = { field: true };
    const rating = resolveElement(spec, 'rating', runtime.context(), undefined, field);
    expect(rating?.props.value).toBeNull();
    expect(rating?.bindings).toEqual({ value: '/post/rating' });
    runtime.set('/post/rating', 4);
    expect(resolveElement(spec, 'rating', runtime.context(), undefined, field)?.props.value).toBe(
      4
    );
  });

  it('hides the review text in view mode while it is unset', () => {
    const spec = specOf(reviewManifest);
    const runtime = createRuntime(spec, { state: postState(['text']) });
    expect(resolveElement(spec, 'text', runtime.context())).toBeDefined();
    runtime.setHost({ mode: 'view' });
    expect(resolveElement(spec, 'text', runtime.context())).toBeUndefined();
    runtime.set('/post/text', 'Great');
    expect(resolveElement(spec, 'text', runtime.context())).toBeDefined();
  });

  it('shows the currency once a price is set, also a price of 0', () => {
    const spec = specOf(gigManifest);
    const runtime = createRuntime(spec, { state: postState(['price', 'currency']) });
    expect(resolveElement(spec, 'currency', runtime.context())).toBeUndefined();
    runtime.set('/post/price', 0);
    expect(resolveElement(spec, 'currency', runtime.context())).toBeDefined();
  });

  it('repeats children per row, binding each to its own item', () => {
    const runtime = createRuntime(listSpec, { state: { rows: [{ name: 'Sabot' }] } });
    const list = resolveElement(listSpec, 'list', runtime.context());
    expect(list?.children.map((c) => c.key)).toEqual(['0:name']);
    const row = list?.children[0];
    const name = resolveElement(listSpec, 'name', runtime.context(row?.scope), row?.scope);
    expect(name?.props.value).toBe('Sabot');
    expect(name?.bindings).toEqual({ value: '/rows/0/name' });
  });

  it('places named slots, binds list filters to state, and shows a tab by /host', () => {
    const spec = specOf(sceneManifest);
    const runtime = createRuntime(spec);
    const page = resolveElement(spec, 'page', runtime.context());
    expect(page?.slots.start?.map((p) => p.id)).toEqual(['filter', 'stats']);
    expect(resolveElement(spec, 'agenda', runtime.context())?.props.filters).toMatchObject([
      { '#t': 'punk' },
    ]);
    runtime.set('/genre', 'metal');
    expect(resolveElement(spec, 'agenda', runtime.context())?.props.filters).toMatchObject([
      { '#t': 'metal' },
    ]);
    expect(resolveElement(spec, 'addGigTab', runtime.context())).toBeUndefined();
    runtime.setHost({ signedIn: true });
    expect(resolveElement(spec, 'addGigTab', runtime.context())).toBeDefined();
  });
});
