import type { ActionBinding, Spec } from '@json-render/core';
import { describe, expect, it, vi } from 'vitest';
import { resolveElement } from './resolve';
import { createRuntime } from './runtime';

const SECRET = 'nip17:anna';

/** Every way a spec has to use what is at `/chat`, one element each */
const props: Record<string, unknown> = {
  read: { $state: '/chat' },
  bound: { $bindState: '/chat' },
  whole: { $state: '/' },
  parent: { $state: '/ui' },
  noSlash: { $state: 'chat' },
  template: { $template: 'topic-${/chat}' },
  bare: { $template: '${chat}' },
  cond: { $cond: { $state: '/chat', eq: SECRET }, $then: SECRET, $else: 'no' },
  branch: { $cond: { $state: '/chat' }, $then: { $state: '/chat' }, $else: '' },
  computed: { $computed: 'echo', args: { value: { $state: '/chat' } } },
  nested: { deep: [{ $state: '/chat' }] },
};
const spec = {
  root: 'list',
  state: { chat: '', ui: { chat: '' }, rows: [] },
  elements: Object.fromEntries(
    Object.entries(props).map(([id, value]) => [id, { type: 'X', props: { value }, children: [] }])
  ),
} as unknown as Spec;

const open = () => {
  const sent = vi.fn();
  const runtime = createRuntime(spec, {
    functions: { echo: (args) => args.value },
    handlers: { send: async (params) => sent(params) },
  });
  for (const path of ['/chat', '/ui/chat']) {
    runtime.keepPrivate(path);
    runtime.set(path, SECRET);
  }
  return { runtime, sent };
};
const says = (value: unknown): string => JSON.stringify(value) ?? '';

describe('a private value', () => {
  it('is in nothing a spec resolves', () => {
    const { runtime } = open();
    for (const id of Object.keys(props)) {
      const resolved = resolveElement(spec, id, runtime.context());
      if (id !== 'cond') expect(says(resolved?.props), id).not.toContain('anna');
    }
    // Guessing it: the condition is not met
    expect(resolveElement(spec, 'cond', runtime.context())?.props.value).toBe('no');
    expect(says(runtime.state())).not.toContain('anna');
  });

  it('shows that something is there, and nothing when it is empty', () => {
    const { runtime } = open();
    expect(runtime.state().chat).toBe(true);
    runtime.set('/chat', '');
    expect(runtime.state().chat).toBe('');
  });

  it('hides names inside it too, how many there are, and a path under it', () => {
    const { runtime } = open();
    runtime.keepPrivate('/folded');
    runtime.set('/folded', { [SECRET]: true, 'nip17:ota': false });
    expect(runtime.state().folded).toBe(true);
    for (const value of [
      { $state: '/folded' },
      { $state: `/folded/${SECRET}` },
      { $cond: { $state: `/folded/${SECRET}` }, $then: SECRET, $else: '' },
    ]) {
      const asks = { root: 'a', elements: { a: { type: 'X', props: { value }, children: [] } } };
      const { props } = resolveElement(asks as unknown as Spec, 'a', runtime.context()) ?? {};
      expect(says(props)).not.toContain('anna');
    }
    // A list of them repeats nothing
    runtime.set('/folded', [SECRET, 'nip17:ota']);
    const list = {
      root: 'l',
      elements: {
        l: { type: 'X', props: {}, repeat: { statePath: '/folded' }, children: ['i'] },
        i: { type: 'X', props: { value: { $item: '' } }, children: [] },
      },
    };
    const drawn = resolveElement(list as unknown as Spec, 'l', runtime.context());
    expect(drawn?.children).toEqual([]);
  });

  it('is given to who takes it', () => {
    const { runtime } = open();
    const taken = resolveElement(spec, 'read', runtime.context(undefined, true));
    expect(taken?.props.value).toBe(SECRET);
  });

  it('can’t be copied or handed to an action', async () => {
    const { runtime, sent } = open();
    const run = (binding: unknown) => runtime.execute(binding as ActionBinding);
    for (const value of [{ $state: '/chat' }, { $state: '/ui' }, { $template: '${/chat}' }]) {
      await run({ action: 'setState', params: { statePath: '/copy', value } });
      await run({ action: 'pushState', params: { statePath: '/rows', value: { it: value } } });
      await run({ action: 'send', params: { value } });
      await run({ action: 'send', confirm: { title: '${/chat}', message: '' }, params: {} });
    }
    const { chat: _, ui: __, ...rest } = runtime.store.getSnapshot();
    expect(says(rest)).not.toContain('anna');
    expect(sent).toHaveBeenCalled();
    expect(says(sent.mock.calls)).not.toContain('anna');
  });

  it('stays private when a list around it changes', async () => {
    const { runtime } = open();
    runtime.set('/rows', [{ chat: '' }, { chat: '' }]);
    runtime.keepPrivate('/rows/1/chat');
    runtime.set('/rows/1/chat', SECRET);
    // Its row moves to a place that isn't private
    await runtime.execute({ action: 'removeState', params: { statePath: '/rows', index: 0 } });
    expect(says(runtime.store.get('/rows'))).not.toContain('anna');
  });

  it('isn’t told by a check', () => {
    const { runtime } = open();
    runtime.registerField('/guess', {
      checks: [{ type: 'matches', args: { other: { $state: '/chat' } }, message: 'no' }],
    } as never);
    runtime.set('/guess', SECRET);
    expect(runtime.validate('/guess')?.valid).toBe(false);
  });

  it('is private inside its path and around it', () => {
    const { runtime } = open();
    expect(['/ui', '/ui/chat', '/ui/chat/x'].every(runtime.isPrivate)).toBe(true);
    expect(['/uix', '/other'].some(runtime.isPrivate)).toBe(false);
    // Written in another way
    expect(['chat', '', '/'].every(runtime.isPrivate)).toBe(true);
    const other = createRuntime(spec);
    other.keepPrivate('chat');
    expect(other.isPrivate('/chat')).toBe(true);
    other.keepPrivate('/rows/1/chat');
    expect(other.isPrivate('/rows/1x/chat')).toBe(true);
    expect(other.isPrivate('/rows/2/chat')).toBe(false);
  });
});
