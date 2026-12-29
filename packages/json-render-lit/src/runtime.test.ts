import type { Spec } from '@json-render/core';
import { describe, expect, it, vi } from 'vitest';
import { resolveElement } from './resolve';
import { ACTION_REFUSED, createRuntime, MAX_PROPAGATION, startState } from './runtime';

const spec = {
  root: 'list',
  state: { rows: [{ id: 'a', done: false }], host: { user: 'spec' } },
  elements: {
    list: {
      type: 'List',
      props: {},
      repeat: { statePath: '/rows', key: 'id' },
      visible: { $item: 'done', eq: false },
      children: ['row'],
    },
    row: { type: 'Row', props: { label: { $bindItem: 'id' } }, children: [] },
  },
} as unknown as Spec;

describe('createRuntime', () => {
  it('behaves as json-render does without the app’s limits: any path, any event', async () => {
    const save = vi.fn();
    const runtime = createRuntime(spec, { handlers: { save } });
    expect(runtime.state().host).toEqual({ user: 'spec' });
    expect(runtime.set('/host/user', 'x')).toBe(true);
    await runtime.execute({ action: 'save' }, undefined, 'change');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps hostPath for the app, however the path is written', async () => {
    const runtime = createRuntime(spec, { hostPath: '/host', host: { user: 'app' } });
    expect(runtime.state().host).toEqual({ user: 'app' });
    for (const path of ['/host', 'host/user', '/host/user', '', '/'])
      expect(runtime.set(path, 1), path).toBe(false);
    await runtime.execute({ action: 'setState', params: { statePath: '/host', value: 1 } });
    expect(runtime.state().host).toEqual({ user: 'app' });
    runtime.setHost({ user: 'other' });
    expect(runtime.state().host).toEqual({ user: 'other' });
    expect(runtime.isReadOnly('/host/user')).toBe(true);
    expect(runtime.isReadOnly('/hosts')).toBe(false);
  });

  it('runs the app’s actions only from its gestures, the built-in ones from any event', async () => {
    const save = vi.fn();
    const runtime = createRuntime(spec, { handlers: { save }, gestures: ['press'] });
    await expect(runtime.execute({ action: 'save' }, undefined, 'change')).rejects.toMatchObject({
      name: ACTION_REFUSED,
      message: '"save" runs only from a press',
    });
    await runtime.execute({ action: 'save' }, undefined, 'press');
    expect(save).toHaveBeenCalledTimes(1);
    const params = { statePath: '/rows', value: { id: '$id', done: false } };
    await runtime.execute({ action: 'pushState', params }, undefined, 'change');
    expect((runtime.state().rows as unknown[]).length).toBe(2);
  });

  it('runs onSuccess after an action, and nothing when the user says no', async () => {
    const confirm = vi.fn(async () => false);
    const save = vi.fn();
    const runtime = createRuntime(spec, { handlers: { save }, confirm });
    const binding = {
      action: 'save',
      confirm: { title: 'Save?', message: '' },
      onSuccess: { set: { '/saved': true } },
    };
    await runtime.execute(binding, undefined, 'press');
    expect(save).not.toHaveBeenCalled();
    confirm.mockResolvedValue(true);
    await runtime.execute(binding, undefined, 'press');
    expect(runtime.state().saved).toBe(true);
  });

  it('stops changes that answer each other without a pause', () => {
    const runtime = createRuntime(spec, { now: () => 0 });
    const written = Array.from({ length: MAX_PROPAGATION + 1 }, (_, i) => runtime.set('/n', i));
    expect(written.filter(Boolean)).toHaveLength(MAX_PROPAGATION);
  });

  it('prepares a field’s checks before they are registered', () => {
    const runtime = createRuntime(spec, {
      state: { code: 'x' },
      prepareChecks: (config) => ({ ...config, checks: [] }),
    });
    runtime.registerField('/code', { checks: [{ type: 'email', message: 'Not an address' }] });
    expect(runtime.validateAll().valid).toBe(true);
  });
});

describe('startState', () => {
  it('merges the app’s state over the spec’s', () => {
    expect(startState(spec, { state: { rows: [] } }).rows).toEqual([]);
  });
});

describe('resolveElement', () => {
  it('repeats the children for the items the condition lets through, each bound to its item', () => {
    const rows = [
      { id: 'a', done: false },
      { id: 'b', done: true },
      { id: 'c', done: false },
    ];
    const runtime = createRuntime(spec, { state: { rows } });
    const list = resolveElement(spec, 'list', runtime.context());
    expect(list?.children.map((child) => child.key)).toEqual(['a:row', 'c:row']);
    const scope = list?.children[1]?.scope;
    const row = resolveElement(spec, 'row', runtime.context(scope), scope);
    expect(row?.props.label).toBe('c');
    expect(row?.bindings).toEqual({ label: '/rows/2/id' });
  });

  it('binds a prop the app names, null while nothing is there', () => {
    const runtime = createRuntime(spec);
    const bound = resolveElement(spec, 'row', runtime.context(), undefined, { value: '/form/row' });
    expect(bound?.props.value).toBeNull();
    expect(bound?.bindings.value).toBe('/form/row');
  });
});
